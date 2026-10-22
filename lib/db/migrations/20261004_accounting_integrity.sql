BEGIN;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS creation_key uuid;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS creation_hash varchar(64);
CREATE UNIQUE INDEX IF NOT EXISTS expenses_org_creation_key_idx ON expenses(organization_id,creation_key);
CREATE TABLE IF NOT EXISTS accounting_payment_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
 branch_id uuid REFERENCES organization_branches(id) ON DELETE RESTRICT,
 idempotency_key uuid NOT NULL, fingerprint varchar(64) NOT NULL,
 document_kind varchar(10) NOT NULL CHECK(document_kind IN ('INVOICE','BILL')),
 document_id uuid NOT NULL, journal_id uuid NOT NULL REFERENCES journal_entries(id) ON DELETE RESTRICT,
 amount numeric(18,2) NOT NULL CHECK(amount>0), actor_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT accounting_payments_org_key_unique UNIQUE(organization_id,idempotency_key),
 CONSTRAINT accounting_payments_journal_unique UNIQUE(journal_id)
);
CREATE INDEX IF NOT EXISTS accounting_payments_document_idx ON accounting_payment_requests(organization_id,document_kind,document_id,created_at);
CREATE OR REPLACE FUNCTION accounting_immutable_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE j journal_entries;
BEGIN
 IF TG_TABLE_NAME='accounting_payment_requests' THEN
  RAISE EXCEPTION 'Payment evidence is immutable' USING ERRCODE='23514';
 ELSIF TG_TABLE_NAME='journal_entries' THEN
  IF OLD.status='POSTED' AND (TG_OP='DELETE' OR (to_jsonb(OLD)-'updated_at') IS DISTINCT FROM (to_jsonb(NEW)-'updated_at')) THEN
   RAISE EXCEPTION 'Posted journals are immutable; use a linked opposite journal' USING ERRCODE='23514';
  END IF;
 ELSIF TG_TABLE_NAME='journal_entry_lines' THEN
  SELECT * INTO j FROM journal_entries WHERE id=CASE WHEN TG_OP='INSERT' THEN NEW.journal_entry_id ELSE OLD.journal_entry_id END FOR UPDATE;
  IF j.status='POSTED' THEN
   IF TG_OP='INSERT' AND EXISTS(SELECT 1 FROM journal_entries WHERE id=j.id AND xmin::text=txid_current()::text) THEN RETURN NEW; END IF;
   IF TG_OP='UPDATE' AND (to_jsonb(OLD)-'reconciled_at'-'reconciled_by_user_id'-'reconciliation_note')=(to_jsonb(NEW)-'reconciled_at'-'reconciled_by_user_id'-'reconciliation_note') THEN RETURN NEW; END IF;
   RAISE EXCEPTION 'Posted journal lines are immutable' USING ERRCODE='23514';
  END IF;
 ELSIF TG_TABLE_NAME='expenses' THEN
  IF EXISTS(SELECT 1 FROM journal_entries WHERE source_document_type='EXPENSE' AND source_document_id=OLD.id AND status='POSTED') THEN
   IF TG_OP='UPDATE' AND (to_jsonb(OLD)-'notes'-'updated_at')=(to_jsonb(NEW)-'notes'-'updated_at') THEN RETURN NEW; END IF;
   RAISE EXCEPTION 'Posted expenses are immutable; use a reviewed reversal' USING ERRCODE='23514';
  END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
DROP TRIGGER IF EXISTS accounting_payment_history ON accounting_payment_requests;
CREATE TRIGGER accounting_payment_history BEFORE UPDATE OR DELETE ON accounting_payment_requests FOR EACH ROW EXECUTE FUNCTION accounting_immutable_guard();
DROP TRIGGER IF EXISTS accounting_journal_history ON journal_entries;
CREATE TRIGGER accounting_journal_history BEFORE UPDATE OR DELETE ON journal_entries FOR EACH ROW EXECUTE FUNCTION accounting_immutable_guard();
DROP TRIGGER IF EXISTS accounting_line_history ON journal_entry_lines;
CREATE TRIGGER accounting_line_history BEFORE INSERT OR UPDATE OR DELETE ON journal_entry_lines FOR EACH ROW EXECUTE FUNCTION accounting_immutable_guard();
DROP TRIGGER IF EXISTS accounting_expense_history ON expenses;
CREATE TRIGGER accounting_expense_history BEFORE UPDATE OR DELETE ON expenses FOR EACH ROW EXECUTE FUNCTION accounting_immutable_guard();
CREATE OR REPLACE FUNCTION accounting_balance_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE j journal_entries; d numeric; c numeric; n integer; invalid integer; entry_id uuid;
BEGIN
 IF TG_TABLE_NAME='journal_entries' THEN entry_id:=NEW.id; ELSE entry_id:=NEW.journal_entry_id; END IF;
 SELECT * INTO j FROM journal_entries WHERE id=entry_id;
 IF j.status<>'POSTED' OR j.id IS NULL THEN RETURN NULL; END IF;
 SELECT coalesce(sum(l.debit),0),coalesce(sum(l.credit),0),count(*),
 count(*) FILTER(WHERE l.debit<0 OR l.credit<0 OR (l.debit>0)=(l.credit>0) OR a.id IS NULL OR a.organization_id<>j.organization_id)
 INTO d,c,n,invalid FROM journal_entry_lines l LEFT JOIN accounts a ON a.id=l.account_id WHERE l.journal_entry_id=j.id;
 IF n<2 OR invalid>0 OR d<>c OR d<>j.total_debit OR c<>j.total_credit THEN
  RAISE EXCEPTION 'Posted journal totals and owned lines must balance exactly' USING ERRCODE='23514';
 END IF;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS accounting_balanced_entry ON journal_entries;
CREATE CONSTRAINT TRIGGER accounting_balanced_entry AFTER INSERT OR UPDATE ON journal_entries DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_balance_guard();
DROP TRIGGER IF EXISTS accounting_balanced_line ON journal_entry_lines;
CREATE CONSTRAINT TRIGGER accounting_balanced_line AFTER INSERT OR UPDATE ON journal_entry_lines DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION accounting_balance_guard();
CREATE OR REPLACE FUNCTION accounting_invoice_history_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE d invoices;
BEGIN
 IF TG_TABLE_NAME='invoices' THEN
  d:=OLD;
  IF EXISTS(SELECT 1 FROM journal_entries WHERE organization_id=d.organization_id AND source_document_type='INVOICE' AND source_document_id=d.id AND status='POSTED') THEN
   IF TG_OP='UPDATE' AND (to_jsonb(OLD)-'status'-'zatca_qr_code'-'notes'-'terms'-'updated_at')=(to_jsonb(NEW)-'status'-'zatca_qr_code'-'notes'-'terms'-'updated_at') AND NEW.status NOT IN ('DRAFT','CANCELLED') THEN RETURN NEW; END IF;
   RAISE EXCEPTION 'Posted invoices are immutable; create a linked note' USING ERRCODE='23514';
  END IF;
  IF TG_OP='UPDATE' AND OLD.status='DRAFT' AND NEW.status NOT IN ('DRAFT','CANCELLED') THEN
   RAISE EXCEPTION 'Issue and post the draft in one transaction first' USING ERRCODE='23514';
  END IF;
 ELSE
  SELECT * INTO d FROM invoices WHERE id=CASE WHEN TG_OP='INSERT' THEN NEW.invoice_id ELSE OLD.invoice_id END FOR UPDATE;
  IF TG_OP='UPDATE' AND NEW.invoice_id<>OLD.invoice_id THEN RAISE EXCEPTION 'Invoice lines cannot move between invoices' USING ERRCODE='23514'; END IF;
  IF EXISTS(SELECT 1 FROM journal_entries WHERE organization_id=d.organization_id AND source_document_type='INVOICE' AND source_document_id=d.id AND status='POSTED') THEN
   RAISE EXCEPTION 'Posted invoice lines are immutable' USING ERRCODE='23514';
  END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
DROP TRIGGER IF EXISTS accounting_invoice_history ON invoices;
CREATE TRIGGER accounting_invoice_history BEFORE UPDATE OR DELETE ON invoices FOR EACH ROW EXECUTE FUNCTION accounting_invoice_history_guard();
DROP TRIGGER IF EXISTS accounting_invoice_line_history ON invoice_items;
CREATE TRIGGER accounting_invoice_line_history BEFORE INSERT OR UPDATE OR DELETE ON invoice_items FOR EACH ROW EXECUTE FUNCTION accounting_invoice_history_guard();
CREATE OR REPLACE FUNCTION accounting_source_post_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='POSTED' AND NEW.source_document_type IN ('INVOICE','EXPENSE') THEN
  PERFORM pg_advisory_xact_lock(hashtext(NEW.organization_id::text),1);
  IF EXISTS(SELECT 1 FROM journal_entries WHERE organization_id=NEW.organization_id AND source_document_type=NEW.source_document_type AND source_document_id=NEW.source_document_id AND status='POSTED' AND id<>NEW.id) THEN
   RAISE EXCEPTION 'Source document is already posted' USING ERRCODE='23505';
  END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS accounting_source_post ON journal_entries;
CREATE TRIGGER accounting_source_post BEFORE INSERT OR UPDATE ON journal_entries FOR EACH ROW EXECUTE FUNCTION accounting_source_post_guard();
COMMIT;
