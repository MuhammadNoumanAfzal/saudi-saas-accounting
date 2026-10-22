BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
ALTER TABLE bank_accounts ADD COLUMN IF NOT EXISTS currency varchar(3) NOT NULL DEFAULT 'SAR';
CREATE TABLE IF NOT EXISTS bank_matching_groups (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
 bank_account_id uuid NOT NULL REFERENCES bank_accounts(id) ON DELETE RESTRICT, branch_id uuid REFERENCES organization_branches(id) ON DELETE RESTRICT,
 request_key uuid NOT NULL, request_hash varchar(64) NOT NULL, reason text NOT NULL CHECK(length(reason) BETWEEN 5 AND 1000),
 actor_id varchar(100) NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 fee_journal_id uuid REFERENCES journal_entries(id) ON DELETE RESTRICT, fee_details jsonb,
 reversed_at timestamptz, reversed_by varchar(100), reversal_reason text, reversal_date date,
 reversal_journal_id uuid REFERENCES journal_entries(id) ON DELETE RESTRICT,
 UNIQUE(organization_id,request_key),
 CHECK((reversed_at IS NULL AND reversed_by IS NULL AND reversal_reason IS NULL) OR
 (reversed_at IS NOT NULL AND reversed_by IS NOT NULL AND length(reversal_reason) BETWEEN 5 AND 1000))
);
CREATE INDEX IF NOT EXISTS bank_matching_groups_scope_idx ON bank_matching_groups(organization_id,bank_account_id,branch_id,created_at,id);
CREATE TABLE IF NOT EXISTS bank_matching_allocations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_id uuid NOT NULL REFERENCES bank_matching_groups(id) ON DELETE RESTRICT,
 transaction_id uuid REFERENCES bank_statement_transactions(id) ON DELETE RESTRICT,
 line_id uuid REFERENCES journal_entry_lines(id) ON DELETE RESTRICT,
 amount numeric(18,2) NOT NULL CHECK(amount<>0), active boolean NOT NULL DEFAULT true,
 CHECK((transaction_id IS NULL)<>(line_id IS NULL)), UNIQUE(group_id,transaction_id), UNIQUE(group_id,line_id)
);
CREATE INDEX IF NOT EXISTS bank_matching_allocations_transaction_idx ON bank_matching_allocations(transaction_id,group_id) WHERE active;
CREATE INDEX IF NOT EXISTS bank_matching_allocations_line_idx ON bank_matching_allocations(line_id,group_id) WHERE active;
CREATE OR REPLACE FUNCTION bank_matching_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Matching history cannot be deleted' USING ERRCODE='23514'; END IF;
 IF TG_TABLE_NAME='bank_matching_allocations' THEN
  IF OLD.active=false OR NEW.active=true OR (to_jsonb(NEW)-'active') IS DISTINCT FROM (to_jsonb(OLD)-'active') THEN
   RAISE EXCEPTION 'Allocation history is immutable' USING ERRCODE='23514'; END IF;
 ELSE
  IF OLD.reversed_at IS NOT NULL OR NEW.reversed_at IS NULL OR
   (to_jsonb(NEW)-ARRAY['reversed_at','reversed_by','reversal_reason','reversal_date','reversal_journal_id']) IS DISTINCT FROM
   (to_jsonb(OLD)-ARRAY['reversed_at','reversed_by','reversal_reason','reversal_date','reversal_journal_id']) THEN
   RAISE EXCEPTION 'Matching group history is immutable' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS bank_matching_group_immutable ON bank_matching_groups;
CREATE TRIGGER bank_matching_group_immutable BEFORE UPDATE OR DELETE ON bank_matching_groups FOR EACH ROW EXECUTE FUNCTION bank_matching_immutable();
DROP TRIGGER IF EXISTS bank_matching_allocation_immutable ON bank_matching_allocations;
CREATE TRIGGER bank_matching_allocation_immutable BEFORE UPDATE OR DELETE ON bank_matching_allocations FOR EACH ROW EXECUTE FUNCTION bank_matching_immutable();
CREATE OR REPLACE FUNCTION bank_matching_validate() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE g bank_matching_groups; b bank_accounts; t bank_statement_transactions; movement record; used numeric; amount numeric;
BEGIN
 SELECT * INTO g FROM bank_matching_groups WHERE id=NEW.group_id;
 PERFORM pg_advisory_xact_lock(hashtext(g.organization_id::text),1);
 SELECT * INTO b FROM bank_accounts WHERE id=g.bank_account_id;
 IF b.organization_id<>g.organization_id OR b.currency<>'SAR' OR (b.branch_id IS NOT NULL AND b.branch_id IS DISTINCT FROM g.branch_id) THEN
  RAISE EXCEPTION 'Matching bank scope/currency mismatch' USING ERRCODE='23514'; END IF;
 IF NEW.active AND g.reversed_at IS NOT NULL OR NOT NEW.active AND g.reversed_at IS NULL THEN
  RAISE EXCEPTION 'Allocation state does not match group' USING ERRCODE='23514'; END IF;
 IF NEW.active THEN
  IF NEW.transaction_id IS NOT NULL THEN
   SELECT * INTO t FROM bank_statement_transactions WHERE id=NEW.transaction_id FOR UPDATE;
   IF t.id IS NULL OR t.organization_id<>g.organization_id OR t.bank_account_id<>g.bank_account_id OR t.branch_id IS DISTINCT FROM g.branch_id OR t.status<>'UNMATCHED' THEN
    RAISE EXCEPTION 'Statement ownership or match conflict' USING ERRCODE='23514'; END IF;
   amount:=t.amount;
   SELECT coalesce(sum(a.amount),0) INTO used FROM bank_matching_allocations a WHERE a.transaction_id=t.id AND a.active;
  ELSE
   SELECT j.organization_id,j.branch_id,j.status,l.debit-l.credit AS amount,l.statement_currency INTO movement
    FROM journal_entry_lines l JOIN journal_entries j ON j.id=l.journal_entry_id WHERE l.id=NEW.line_id AND l.account_id=b.account_id;
   IF NOT FOUND OR movement.organization_id<>g.organization_id OR movement.branch_id IS DISTINCT FROM g.branch_id OR movement.status<>'POSTED' OR movement.statement_currency<>'SAR' OR
    EXISTS(SELECT 1 FROM bank_statement_transactions WHERE matched_line_id=NEW.line_id) THEN
    RAISE EXCEPTION 'Journal ownership, currency or match conflict' USING ERRCODE='23514'; END IF;
   amount:=movement.amount;
   SELECT coalesce(sum(a.amount),0) INTO used FROM bank_matching_allocations a WHERE a.line_id=NEW.line_id AND a.active;
  END IF;
  IF sign(NEW.amount)<>sign(amount) OR abs(used)>abs(amount) THEN RAISE EXCEPTION 'Matching allocation exceeds remaining amount' USING ERRCODE='23514'; END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM bank_matching_allocations a WHERE a.group_id=g.id AND a.active<> (g.reversed_at IS NULL)) OR
  (g.reversed_at IS NULL AND (SELECT coalesce(sum(CASE WHEN a.transaction_id IS NOT NULL THEN a.amount ELSE -a.amount END),0) FROM bank_matching_allocations a WHERE a.group_id=g.id)<>0) THEN
  RAISE EXCEPTION 'Matching group allocation totals must balance exactly' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS bank_matching_validate ON bank_matching_allocations;
CREATE CONSTRAINT TRIGGER bank_matching_validate AFTER INSERT OR UPDATE ON bank_matching_allocations DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION bank_matching_validate();
CREATE OR REPLACE FUNCTION bank_matching_group_validate() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE g bank_matching_groups; statement_count integer; line_count integer; difference numeric;
BEGIN
 SELECT * INTO g FROM bank_matching_groups WHERE id=NEW.id;
 SELECT count(*) FILTER(WHERE transaction_id IS NOT NULL),count(*) FILTER(WHERE line_id IS NOT NULL),
  coalesce(sum(CASE WHEN transaction_id IS NOT NULL THEN amount ELSE -amount END),0)
 INTO statement_count,line_count,difference FROM bank_matching_allocations WHERE group_id=g.id;
 IF statement_count NOT BETWEEN 1 AND 50 OR line_count NOT BETWEEN 1 AND 51 OR difference<>0 OR
  EXISTS(SELECT 1 FROM bank_matching_allocations WHERE group_id=g.id AND active<>(g.reversed_at IS NULL)) THEN
  RAISE EXCEPTION 'Matching groups require balanced bounded allocations and consistent reversal state' USING ERRCODE='23514'; END IF;
 IF g.fee_journal_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM journal_entries j WHERE j.id=g.fee_journal_id AND j.organization_id=g.organization_id
  AND j.branch_id IS NOT DISTINCT FROM g.branch_id AND j.status='POSTED' AND j.source_document_type='BANK_MATCH_FEE' AND j.source_document_id=g.id) THEN
  RAISE EXCEPTION 'Matching fee journal ownership mismatch' USING ERRCODE='23514'; END IF;
 IF g.reversed_at IS NOT NULL AND g.fee_journal_id IS NOT NULL AND (g.reversal_journal_id IS NULL OR NOT EXISTS(SELECT 1 FROM journal_entries j
  WHERE j.id=g.reversal_journal_id AND j.organization_id=g.organization_id AND j.branch_id IS NOT DISTINCT FROM g.branch_id AND j.status='POSTED'
  AND j.source_document_type='BANK_MATCH_FEE_REVERSAL' AND j.source_document_id=g.id)) THEN
  RAISE EXCEPTION 'Fee groups require a linked posted reversal journal' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS bank_matching_group_validate ON bank_matching_groups;
CREATE CONSTRAINT TRIGGER bank_matching_group_validate AFTER INSERT OR UPDATE ON bank_matching_groups DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION bank_matching_group_validate();
CREATE OR REPLACE FUNCTION bank_currency_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.currency !~ '^[A-Z]{3}$' THEN RAISE EXCEPTION 'Invalid bank currency' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' AND NEW.currency IS DISTINCT FROM OLD.currency AND
  (EXISTS(SELECT 1 FROM bank_import_batches WHERE bank_account_id=OLD.id) OR
   EXISTS(SELECT 1 FROM journal_entry_lines l JOIN journal_entries j ON j.id=l.journal_entry_id WHERE l.account_id=OLD.account_id AND j.status='POSTED')) THEN
  RAISE EXCEPTION 'Bank currency cannot change after financial activity' USING ERRCODE='23514'; END IF;
 IF EXISTS(SELECT 1 FROM bank_accounts WHERE account_id=NEW.account_id AND id<>NEW.id AND currency<>NEW.currency) THEN
  RAISE EXCEPTION 'Mapped bank currencies must agree' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS bank_currency_guard ON bank_accounts;
CREATE TRIGGER bank_currency_guard BEFORE INSERT OR UPDATE ON bank_accounts FOR EACH ROW EXECUTE FUNCTION bank_currency_guard();
CREATE UNIQUE INDEX IF NOT EXISTS bank_matching_fee_source_unique ON journal_entries(organization_id,source_document_type,source_document_id)
 WHERE source_document_type IN ('BANK_MATCH_FEE','BANK_MATCH_FEE_REVERSAL');
CREATE OR REPLACE FUNCTION bank_matching_history_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE j journal_entries;
BEGIN
 IF TG_TABLE_NAME='bank_statement_transactions' THEN
  IF EXISTS(SELECT 1 FROM bank_matching_allocations WHERE transaction_id=OLD.id AND active) AND
   (TG_OP='DELETE' OR (to_jsonb(NEW)-ARRAY['status','matched_line_id','matched_at','matched_by']) IS DISTINCT FROM
    (to_jsonb(OLD)-ARRAY['status','matched_line_id','matched_at','matched_by'])) THEN
   RAISE EXCEPTION 'Allocated statement financial data is immutable' USING ERRCODE='23514'; END IF;
  IF NEW.status<>'UNMATCHED' AND EXISTS(SELECT 1 FROM bank_matching_allocations WHERE transaction_id=NEW.id AND active) THEN
   RAISE EXCEPTION 'Statement has active matching allocations' USING ERRCODE='23514'; END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
 END IF;
 IF TG_TABLE_NAME='journal_entries' THEN
  IF OLD.status='POSTED' AND OLD.source_document_type IN ('BANK_MATCH_FEE','BANK_MATCH_FEE_REVERSAL') THEN
   RAISE EXCEPTION 'Posted matching fee journals are immutable' USING ERRCODE='23514'; END IF;
 ELSE
  IF TG_OP<>'INSERT' AND EXISTS(SELECT 1 FROM bank_matching_allocations WHERE line_id=OLD.id AND active) AND
   (TG_OP<>'UPDATE' OR (to_jsonb(NEW)-ARRAY['reconciled_at','reconciled_by_user_id','reconciliation_note']) IS DISTINCT FROM
    (to_jsonb(OLD)-ARRAY['reconciled_at','reconciled_by_user_id','reconciliation_note'])) THEN
   RAISE EXCEPTION 'Allocated journal financial data is immutable' USING ERRCODE='23514'; END IF;
  IF TG_OP='INSERT' THEN SELECT * INTO j FROM journal_entries WHERE id=NEW.journal_entry_id;
  ELSE SELECT * INTO j FROM journal_entries WHERE id=OLD.journal_entry_id; END IF;
  IF j.status='POSTED' AND j.source_document_type IN ('BANK_MATCH_FEE','BANK_MATCH_FEE_REVERSAL') AND
   (TG_OP<>'UPDATE' OR (to_jsonb(NEW)-ARRAY['reconciled_at','reconciled_by_user_id','reconciliation_note']) IS DISTINCT FROM
    (to_jsonb(OLD)-ARRAY['reconciled_at','reconciled_by_user_id','reconciliation_note'])) THEN
   RAISE EXCEPTION 'Posted matching fee lines are immutable' USING ERRCODE='23514'; END IF;
  IF TG_OP='UPDATE' AND NEW.journal_entry_id<>OLD.journal_entry_id AND EXISTS(SELECT 1 FROM journal_entries WHERE id=NEW.journal_entry_id AND status='POSTED' AND source_document_type IN ('BANK_MATCH_FEE','BANK_MATCH_FEE_REVERSAL')) THEN
   RAISE EXCEPTION 'Cannot move lines into posted fee journals' USING ERRCODE='23514'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS bank_matching_legacy_guard ON bank_statement_transactions;
CREATE TRIGGER bank_matching_legacy_guard BEFORE UPDATE OR DELETE ON bank_statement_transactions FOR EACH ROW EXECUTE FUNCTION bank_matching_history_guard();
DROP TRIGGER IF EXISTS bank_matching_fee_header_guard ON journal_entries;
CREATE TRIGGER bank_matching_fee_header_guard BEFORE UPDATE OR DELETE ON journal_entries FOR EACH ROW EXECUTE FUNCTION bank_matching_history_guard();
DROP TRIGGER IF EXISTS bank_matching_fee_line_guard ON journal_entry_lines;
CREATE TRIGGER bank_matching_fee_line_guard BEFORE INSERT OR UPDATE OR DELETE ON journal_entry_lines FOR EACH ROW EXECUTE FUNCTION bank_matching_history_guard();
CREATE OR REPLACE FUNCTION bank_native_currency_posting_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM bank_accounts WHERE account_id=NEW.account_id AND currency<>'SAR') THEN
  RAISE EXCEPTION 'Foreign-currency bank posting is disabled until exchange-rate accounting is supported' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS bank_native_currency_posting_guard ON journal_entry_lines;
CREATE TRIGGER bank_native_currency_posting_guard BEFORE INSERT OR UPDATE OF account_id,debit,credit ON journal_entry_lines FOR EACH ROW EXECUTE FUNCTION bank_native_currency_posting_guard();
COMMIT;
