BEGIN;
CREATE TABLE IF NOT EXISTS bank_adjustment_period_locks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 branch_id uuid REFERENCES organization_branches(id), start_date date NOT NULL,end_date date NOT NULL,
 reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 5 AND 1000),actor_id varchar(100) NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),CHECK(start_date<=end_date)
);
CREATE INDEX IF NOT EXISTS bank_period_locks_scope_date_idx ON bank_adjustment_period_locks(organization_id,branch_id,start_date,end_date);
CREATE TABLE IF NOT EXISTS bank_adjustment_reversals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES organizations(id),
 branch_id uuid REFERENCES organization_branches(id),transaction_id uuid NOT NULL REFERENCES bank_statement_transactions(id) ON DELETE RESTRICT,
 original_journal_id uuid NOT NULL UNIQUE REFERENCES journal_entries(id) ON DELETE RESTRICT,
 reversal_journal_id uuid NOT NULL UNIQUE REFERENCES journal_entries(id) ON DELETE RESTRICT,
 original_bank_line_id uuid NOT NULL REFERENCES journal_entry_lines(id) ON DELETE RESTRICT,
 reversal_date date NOT NULL,reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 5 AND 1000),
 actor_id varchar(100) NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),CHECK(original_journal_id<>reversal_journal_id)
);
CREATE INDEX IF NOT EXISTS bank_reversals_transaction_idx ON bank_adjustment_reversals(organization_id,transaction_id,created_at,id);
CREATE UNIQUE INDEX IF NOT EXISTS bank_journal_source_unique ON journal_entries(organization_id,source_document_type,source_document_id)
 WHERE source_document_type IN ('BANK_ADJUSTMENT','BANK_ADJUSTMENT_REVERSAL');
ALTER TABLE bank_statement_events ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE OR REPLACE FUNCTION validate_bank_reversal_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (
   SELECT 1 FROM bank_statement_transactions t
   JOIN journal_entries original ON original.id=NEW.original_journal_id
   JOIN journal_entries opposite ON opposite.id=NEW.reversal_journal_id
   JOIN journal_entry_lines line ON line.id=NEW.original_bank_line_id AND line.journal_entry_id=original.id
   WHERE t.id=NEW.transaction_id AND t.organization_id=NEW.organization_id
     AND t.branch_id IS NOT DISTINCT FROM NEW.branch_id
     AND original.organization_id=NEW.organization_id AND opposite.organization_id=NEW.organization_id
     AND original.branch_id IS NOT DISTINCT FROM NEW.branch_id AND opposite.branch_id IS NOT DISTINCT FROM NEW.branch_id
     AND original.status='POSTED' AND opposite.status='POSTED'
     AND original.source_document_type='BANK_ADJUSTMENT' AND opposite.source_document_type='BANK_ADJUSTMENT_REVERSAL'
     AND opposite.source_document_id=original.id
     AND original.total_debit=opposite.total_credit AND original.total_credit=opposite.total_debit
 ) THEN RAISE EXCEPTION 'Invalid bank reversal ownership or journal link' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS bank_reversal_scope ON bank_adjustment_reversals;
CREATE TRIGGER bank_reversal_scope BEFORE INSERT ON bank_adjustment_reversals FOR EACH ROW EXECUTE FUNCTION validate_bank_reversal_scope();
CREATE OR REPLACE FUNCTION protect_bank_financial_history() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE kind text;
BEGIN
 IF TG_TABLE_NAME IN ('bank_adjustment_reversals','bank_adjustment_period_locks') THEN
   RAISE EXCEPTION 'Bank reversal/period-lock history is immutable' USING ERRCODE='23514';
 ELSIF TG_TABLE_NAME='journal_entries' THEN
   IF OLD.status='POSTED' AND OLD.source_document_type IN ('BANK_ADJUSTMENT','BANK_ADJUSTMENT_REVERSAL') THEN
     RAISE EXCEPTION 'Posted bank journals are immutable' USING ERRCODE='23514';
   END IF;
 ELSE
   IF TG_OP='INSERT' THEN
     SELECT source_document_type INTO kind FROM journal_entries WHERE id=NEW.journal_entry_id AND status='POSTED';
     IF kind IN ('BANK_ADJUSTMENT','BANK_ADJUSTMENT_REVERSAL') THEN RAISE EXCEPTION 'Cannot append lines to posted bank journals' USING ERRCODE='23514'; END IF;
     RETURN NEW;
   END IF;
   SELECT source_document_type INTO kind FROM journal_entries WHERE id=OLD.journal_entry_id AND status='POSTED';
   IF kind IN ('BANK_ADJUSTMENT','BANK_ADJUSTMENT_REVERSAL') AND
      (TG_OP='DELETE' OR (to_jsonb(NEW)-ARRAY['reconciled_at','reconciled_by_user_id','reconciliation_note']) IS DISTINCT FROM
                        (to_jsonb(OLD)-ARRAY['reconciled_at','reconciled_by_user_id','reconciliation_note'])) THEN
     RAISE EXCEPTION 'Posted bank journal amounts are immutable' USING ERRCODE='23514';
   END IF;
   IF TG_OP='UPDATE' AND NEW.journal_entry_id IS DISTINCT FROM OLD.journal_entry_id THEN
     SELECT source_document_type INTO kind FROM journal_entries WHERE id=NEW.journal_entry_id AND status='POSTED';
     IF kind IN ('BANK_ADJUSTMENT','BANK_ADJUSTMENT_REVERSAL') THEN RAISE EXCEPTION 'Cannot move lines into posted bank journals' USING ERRCODE='23514'; END IF;
   END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS bank_journal_immutable ON journal_entries;
CREATE TRIGGER bank_journal_immutable BEFORE UPDATE OR DELETE ON journal_entries FOR EACH ROW EXECUTE FUNCTION protect_bank_financial_history();
DROP TRIGGER IF EXISTS bank_line_immutable ON journal_entry_lines;
CREATE TRIGGER bank_line_immutable BEFORE INSERT OR UPDATE OR DELETE ON journal_entry_lines FOR EACH ROW EXECUTE FUNCTION protect_bank_financial_history();
DROP TRIGGER IF EXISTS bank_reversal_immutable ON bank_adjustment_reversals;
CREATE TRIGGER bank_reversal_immutable BEFORE UPDATE OR DELETE ON bank_adjustment_reversals FOR EACH ROW EXECUTE FUNCTION protect_bank_financial_history();
DROP TRIGGER IF EXISTS bank_period_immutable ON bank_adjustment_period_locks;
CREATE TRIGGER bank_period_immutable BEFORE UPDATE OR DELETE ON bank_adjustment_period_locks FOR EACH ROW EXECUTE FUNCTION protect_bank_financial_history();
COMMIT;
