BEGIN;
CREATE TABLE IF NOT EXISTS accounting_period_mutex (
 organization_id uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE RESTRICT, revision bigint NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS accounting_periods (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
 branch_id uuid REFERENCES organization_branches(id) ON DELETE RESTRICT, name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100),
 start_date date NOT NULL, end_date date NOT NULL, status text NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','REVIEWED','CLOSED')),
 version integer NOT NULL DEFAULT 1, last_reason text NOT NULL CHECK(length(trim(last_reason)) BETWEEN 5 AND 1000),
 created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT, reviewed_by uuid REFERENCES users(id) ON DELETE RESTRICT,
 reviewed_at timestamptz, closed_by uuid REFERENCES users(id) ON DELETE RESTRICT, closed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), CHECK(start_date<=end_date)
);
CREATE INDEX IF NOT EXISTS accounting_period_scope_dates_idx ON accounting_periods(organization_id,branch_id,status,start_date,end_date);
CREATE TABLE IF NOT EXISTS accounting_period_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
 branch_id uuid REFERENCES organization_branches(id) ON DELETE RESTRICT, period_id uuid NOT NULL REFERENCES accounting_periods(id) ON DELETE RESTRICT,
 action text NOT NULL CHECK(action IN ('CREATE','REVIEW','CLOSE','REOPEN')), actor_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 actor_role text NOT NULL, reason text NOT NULL, from_status text, to_status text NOT NULL, version integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(period_id,version)
);
CREATE INDEX IF NOT EXISTS accounting_period_events_scope_idx ON accounting_period_events(organization_id,period_id,created_at,id);
CREATE TABLE IF NOT EXISTS accounting_period_requests (
 organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT, request_key uuid NOT NULL,
 fingerprint text NOT NULL, result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(organization_id,request_key)
);
CREATE TABLE IF NOT EXISTS accounting_date_origins (
 source_kind text NOT NULL CHECK(source_kind IN ('JOURNAL','INVOICE','BILL','EXPENSE')), source_id uuid NOT NULL,
 organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT, branch_id uuid,
 entry_date date NOT NULL, posting_date date NOT NULL, captured_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(source_kind,source_id)
);
CREATE OR REPLACE FUNCTION accounting_period_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Accounting period history is immutable' USING ERRCODE='23514'; END $$;
DROP TRIGGER IF EXISTS accounting_period_event_history ON accounting_period_events;
CREATE TRIGGER accounting_period_event_history BEFORE UPDATE OR DELETE ON accounting_period_events FOR EACH ROW EXECUTE FUNCTION accounting_period_immutable();
DROP TRIGGER IF EXISTS accounting_date_origin_history ON accounting_date_origins;
CREATE TRIGGER accounting_date_origin_history BEFORE UPDATE OR DELETE ON accounting_date_origins FOR EACH ROW EXECUTE FUNCTION accounting_period_immutable();
DROP TRIGGER IF EXISTS accounting_period_request_history ON accounting_period_requests;
CREATE TRIGGER accounting_period_request_history BEFORE UPDATE OR DELETE ON accounting_period_requests FOR EACH ROW EXECUTE FUNCTION accounting_period_immutable();

-- Every posting and period transition writes the same mutex. RR/serializable stale snapshots must retry.
CREATE OR REPLACE FUNCTION accounting_period_lock(org uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext(org::text),1);
 INSERT INTO accounting_period_mutex(organization_id,revision) VALUES(org,1)
 ON CONFLICT(organization_id) DO UPDATE SET revision=accounting_period_mutex.revision+1;
END $$;
CREATE OR REPLACE FUNCTION accounting_period_change_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE actor uuid; member organization_memberships; role_name text;
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Period definitions cannot be deleted' USING ERRCODE='23514'; END IF;
 actor:=nullif(current_setting('app.period_actor_id',true),'')::uuid;
 IF actor IS NULL THEN RAISE EXCEPTION 'A verified period actor is required' USING ERRCODE='42501'; END IF;
 SELECT * INTO member FROM organization_memberships WHERE organization_id=NEW.organization_id AND user_id=actor AND status='ACTIVE';
 role_name:=member.role::text;
 IF role_name IS NULL OR role_name NOT IN ('owner','accountant') THEN RAISE EXCEPTION 'Period actions require an owner or accountant' USING ERRCODE='42501'; END IF;
 IF member.branch_id IS NOT NULL AND role_name<>'owner' AND member.branch_id::text IS DISTINCT FROM NEW.branch_id::text THEN
  RAISE EXCEPTION 'Period branch is outside actor scope' USING ERRCODE='42501';
 END IF;
 IF NEW.branch_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM organization_branches WHERE id=NEW.branch_id AND organization_id=NEW.organization_id AND status='ACTIVE') THEN
  RAISE EXCEPTION 'Period branch does not belong to this organization' USING ERRCODE='23514';
 END IF;
 PERFORM accounting_period_lock(NEW.organization_id);
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'OPEN' OR NEW.version<>1 THEN RAISE EXCEPTION 'New periods must be open' USING ERRCODE='23514'; END IF;
  IF EXISTS(SELECT 1 FROM accounting_periods p WHERE p.organization_id=NEW.organization_id AND p.branch_id IS NOT DISTINCT FROM NEW.branch_id
   AND p.start_date<=NEW.end_date AND p.end_date>=NEW.start_date) THEN
   RAISE EXCEPTION 'Period definitions cannot overlap in the same scope' USING ERRCODE='23514';
  END IF;
  NEW.created_by:=actor;NEW.reviewed_by:=NULL;NEW.reviewed_at:=NULL;NEW.closed_by:=NULL;NEW.closed_at:=NULL;
 ELSE
  IF NEW.organization_id<>OLD.organization_id OR NEW.branch_id IS DISTINCT FROM OLD.branch_id OR NEW.name<>OLD.name OR NEW.start_date<>OLD.start_date
   OR NEW.end_date<>OLD.end_date OR NEW.created_by<>OLD.created_by OR NEW.created_at<>OLD.created_at THEN
   RAISE EXCEPTION 'Period definitions are immutable; do not shift dates or scope' USING ERRCODE='23514';
  END IF;
  IF OLD.status='OPEN' AND NEW.status='REVIEWED' THEN
   IF role_name<>'accountant' THEN RAISE EXCEPTION 'An accountant must review the period definition' USING ERRCODE='42501'; END IF;
   NEW.reviewed_by:=actor;NEW.reviewed_at:=now();NEW.closed_by:=NULL;NEW.closed_at:=NULL;
  ELSIF OLD.status='REVIEWED' AND NEW.status='CLOSED' THEN
   IF role_name<>'owner' OR OLD.reviewed_by IS NULL THEN RAISE EXCEPTION 'Only an owner can close an accountant-reviewed period' USING ERRCODE='42501'; END IF;
   NEW.reviewed_by:=OLD.reviewed_by;NEW.reviewed_at:=OLD.reviewed_at;NEW.closed_by:=actor;NEW.closed_at:=now();
  ELSIF OLD.status='CLOSED' AND NEW.status='OPEN' THEN
   IF role_name<>'owner' THEN RAISE EXCEPTION 'Only an owner can reopen a period' USING ERRCODE='42501'; END IF;
   NEW.reviewed_by:=NULL;NEW.reviewed_at:=NULL;NEW.closed_by:=NULL;NEW.closed_at:=NULL;
  ELSE RAISE EXCEPTION 'Invalid accounting period transition' USING ERRCODE='23514'; END IF;
  NEW.version:=OLD.version+1;NEW.updated_at:=now();
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS accounting_period_transition ON accounting_periods;
CREATE TRIGGER accounting_period_transition BEFORE INSERT OR UPDATE OR DELETE ON accounting_periods FOR EACH ROW EXECUTE FUNCTION accounting_period_change_guard();
CREATE OR REPLACE FUNCTION accounting_period_event_append() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE actor uuid; role_name text; action_name text;
BEGIN
 actor:=nullif(current_setting('app.period_actor_id',true),'')::uuid;
 SELECT role::text INTO role_name FROM organization_memberships WHERE organization_id=NEW.organization_id AND user_id=actor;
 action_name:=CASE WHEN TG_OP='INSERT' THEN 'CREATE' WHEN NEW.status='REVIEWED' THEN 'REVIEW' WHEN NEW.status='CLOSED' THEN 'CLOSE' ELSE 'REOPEN' END;
 INSERT INTO accounting_period_events(organization_id,branch_id,period_id,action,actor_id,actor_role,reason,from_status,to_status,version)
 VALUES(NEW.organization_id,NEW.branch_id,NEW.id,action_name,actor,role_name,NEW.last_reason,CASE WHEN TG_OP='UPDATE' THEN OLD.status ELSE NULL END,NEW.status,NEW.version);
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS accounting_period_event ON accounting_periods;
CREATE TRIGGER accounting_period_event AFTER INSERT OR UPDATE ON accounting_periods FOR EACH ROW EXECUTE FUNCTION accounting_period_event_append();

CREATE OR REPLACE FUNCTION accounting_capture_origin() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE kind text; date_one date; date_two date;
BEGIN
 kind:=CASE TG_TABLE_NAME WHEN 'journal_entries' THEN 'JOURNAL' WHEN 'invoices' THEN 'INVOICE' WHEN 'purchase_bills' THEN 'BILL' ELSE 'EXPENSE' END;
 IF kind='JOURNAL' THEN date_one:=(NEW.entry_date AT TIME ZONE 'Asia/Riyadh')::date;date_two:=(NEW.posting_date AT TIME ZONE 'Asia/Riyadh')::date;
 ELSIF kind='INVOICE' THEN date_one:=(NEW.issue_date AT TIME ZONE 'Asia/Riyadh')::date;date_two:=date_one;
 ELSIF kind='BILL' THEN date_one:=(NEW.bill_date AT TIME ZONE 'Asia/Riyadh')::date;date_two:=date_one;
 ELSE date_one:=(NEW.expense_date AT TIME ZONE 'Asia/Riyadh')::date;date_two:=date_one;END IF;
 INSERT INTO accounting_date_origins(source_kind,source_id,organization_id,branch_id,entry_date,posting_date)
 VALUES(kind,NEW.id,NEW.organization_id,NEW.branch_id,date_one,date_two) ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS accounting_origin_capture ON journal_entries;
CREATE TRIGGER accounting_origin_capture AFTER INSERT ON journal_entries FOR EACH ROW EXECUTE FUNCTION accounting_capture_origin();
DROP TRIGGER IF EXISTS accounting_origin_capture ON invoices;
CREATE TRIGGER accounting_origin_capture AFTER INSERT ON invoices FOR EACH ROW EXECUTE FUNCTION accounting_capture_origin();
DROP TRIGGER IF EXISTS accounting_origin_capture ON purchase_bills;
CREATE TRIGGER accounting_origin_capture AFTER INSERT ON purchase_bills FOR EACH ROW EXECUTE FUNCTION accounting_capture_origin();
DROP TRIGGER IF EXISTS accounting_origin_capture ON expenses;
CREATE TRIGGER accounting_origin_capture AFTER INSERT ON expenses FOR EACH ROW EXECUTE FUNCTION accounting_capture_origin();
-- Existing dates are captured as migration-time evidence, never as reconstructed historical edit history.
INSERT INTO accounting_date_origins(source_kind,source_id,organization_id,branch_id,entry_date,posting_date)
 SELECT 'JOURNAL',id,organization_id,branch_id,(entry_date AT TIME ZONE 'Asia/Riyadh')::date,(posting_date AT TIME ZONE 'Asia/Riyadh')::date FROM journal_entries ON CONFLICT DO NOTHING;
INSERT INTO accounting_date_origins(source_kind,source_id,organization_id,branch_id,entry_date,posting_date)
 SELECT 'INVOICE',id,organization_id,branch_id,(issue_date AT TIME ZONE 'Asia/Riyadh')::date,(issue_date AT TIME ZONE 'Asia/Riyadh')::date FROM invoices ON CONFLICT DO NOTHING;
INSERT INTO accounting_date_origins(source_kind,source_id,organization_id,branch_id,entry_date,posting_date)
 SELECT 'BILL',id,organization_id,branch_id,(bill_date AT TIME ZONE 'Asia/Riyadh')::date,(bill_date AT TIME ZONE 'Asia/Riyadh')::date FROM purchase_bills ON CONFLICT DO NOTHING;
INSERT INTO accounting_date_origins(source_kind,source_id,organization_id,branch_id,entry_date,posting_date)
 SELECT 'EXPENSE',id,organization_id,branch_id,(expense_date AT TIME ZONE 'Asia/Riyadh')::date,(expense_date AT TIME ZONE 'Asia/Riyadh')::date FROM expenses ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION accounting_assert_date_open(org uuid,branch uuid,day date) RETURNS void LANGUAGE plpgsql AS $$
DECLARE p accounting_periods;
BEGIN
 SELECT * INTO p FROM accounting_periods WHERE organization_id=org AND status='CLOSED'
  AND (branch_id IS NULL OR branch_id=branch OR branch IS NULL) AND day BETWEEN start_date AND end_date ORDER BY start_date,id LIMIT 1;
 IF p.id IS NOT NULL THEN RAISE EXCEPTION 'ACCOUNTING_PERIOD_CLOSED: % (%) is closed for %; reopen the affected period before posting',p.name,p.id,day USING ERRCODE='P0001'; END IF;
END $$;
CREATE OR REPLACE FUNCTION accounting_posting_period_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE origin accounting_date_origins; linked journal_entries; v_kind text;
BEGIN
 IF NEW.status<>'POSTED' OR (TG_OP='UPDATE' AND OLD.status='POSTED') THEN RETURN NEW; END IF;
 PERFORM accounting_period_lock(NEW.organization_id);
 PERFORM accounting_assert_date_open(NEW.organization_id,NEW.branch_id,(NEW.entry_date AT TIME ZONE 'Asia/Riyadh')::date);
 PERFORM accounting_assert_date_open(NEW.organization_id,NEW.branch_id,(NEW.posting_date AT TIME ZONE 'Asia/Riyadh')::date);
 SELECT * INTO origin FROM accounting_date_origins o WHERE o.source_kind='JOURNAL' AND o.source_id=NEW.id;
 IF origin.source_id IS NOT NULL THEN
  IF origin.organization_id<>NEW.organization_id THEN RAISE EXCEPTION 'Journal organization cannot change from its captured origin' USING ERRCODE='23514'; END IF;
  PERFORM accounting_assert_date_open(origin.organization_id,origin.branch_id,origin.entry_date);
  PERFORM accounting_assert_date_open(origin.organization_id,origin.branch_id,origin.posting_date);
 END IF;
 v_kind:=CASE NEW.source_document_type WHEN 'INVOICE' THEN 'INVOICE' WHEN 'PURCHASE_BILL' THEN 'BILL' WHEN 'EXPENSE' THEN 'EXPENSE' ELSE NULL END;
 IF v_kind IS NOT NULL THEN
  SELECT * INTO origin FROM accounting_date_origins o WHERE o.source_kind=v_kind AND o.source_id=NEW.source_document_id AND o.organization_id=NEW.organization_id;
  IF origin.source_id IS NOT NULL THEN
   PERFORM accounting_assert_date_open(origin.organization_id,origin.branch_id,origin.entry_date);
   PERFORM accounting_assert_date_open(origin.organization_id,origin.branch_id,origin.posting_date);
  END IF;
 END IF;
 IF NEW.source_document_type LIKE '%REVERSAL' THEN
  IF NEW.source_document_type='BANK_MATCH_FEE_REVERSAL' THEN
   SELECT * INTO linked FROM journal_entries WHERE organization_id=NEW.organization_id AND source_document_type='BANK_MATCH_FEE' AND source_document_id=NEW.source_document_id AND status='POSTED' ORDER BY id LIMIT 1;
  ELSE SELECT * INTO linked FROM journal_entries WHERE organization_id=NEW.organization_id AND id=NEW.source_document_id AND status='POSTED'; END IF;
  IF linked.id IS NULL THEN RAISE EXCEPTION 'Reversal requires a linked owned posted original journal' USING ERRCODE='23514'; END IF;
  IF linked.branch_id IS DISTINCT FROM NEW.branch_id THEN RAISE EXCEPTION 'Reversal branch must match original journal' USING ERRCODE='23514'; END IF;
  IF NEW.entry_date<linked.entry_date OR NEW.posting_date<linked.posting_date THEN RAISE EXCEPTION 'Reversal dates cannot precede original dates' USING ERRCODE='23514'; END IF;
  PERFORM accounting_assert_date_open(linked.organization_id,linked.branch_id,(linked.entry_date AT TIME ZONE 'Asia/Riyadh')::date);
  PERFORM accounting_assert_date_open(linked.organization_id,linked.branch_id,(linked.posting_date AT TIME ZONE 'Asia/Riyadh')::date);
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS accounting_period_posting ON journal_entries;
CREATE TRIGGER accounting_period_posting BEFORE INSERT OR UPDATE ON journal_entries FOR EACH ROW EXECUTE FUNCTION accounting_posting_period_guard();
COMMIT;
