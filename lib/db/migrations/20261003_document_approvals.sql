BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='purchase_bills' AND column_name='created_by_user_id') THEN ALTER TABLE purchase_bills ADD COLUMN created_by_user_id uuid; END IF;
 IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='journal_entries' AND column_name='created_by_user_id') THEN ALTER TABLE journal_entries ADD COLUMN created_by_user_id uuid; END IF;
END $$;
CREATE TABLE IF NOT EXISTS approval_policies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 branch_id uuid REFERENCES organization_branches(id), kind text NOT NULL CHECK(kind IN ('BILL','JOURNAL')),
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'), threshold numeric(18,2) NOT NULL CHECK(threshold>=0),
 approver_ids uuid[] NOT NULL CHECK(cardinality(approver_ids) BETWEEN 1 AND 20),
 prevent_self boolean NOT NULL DEFAULT true, enabled boolean NOT NULL DEFAULT true,
 version integer NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS approval_policy_scope ON approval_policies(organization_id,coalesce(branch_id,'00000000-0000-0000-0000-000000000000'::uuid),kind,currency);
CREATE TABLE IF NOT EXISTS approval_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id), branch_id uuid,
 kind text NOT NULL CHECK(kind IN ('BILL','JOURNAL')), document_id uuid NOT NULL,
 policy_id uuid NOT NULL REFERENCES approval_policies(id), policy_version integer NOT NULL,
 fingerprint text NOT NULL, requester_id uuid NOT NULL, creator_id uuid, approver_ids uuid[] NOT NULL,
 prevent_self boolean NOT NULL, status text NOT NULL CHECK(status IN ('PENDING','APPROVED','REJECTED','INVALIDATED')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS approval_one_live_request ON approval_requests(organization_id,kind,document_id) WHERE status IN ('PENDING','APPROVED');
CREATE INDEX IF NOT EXISTS approval_inbox_scope ON approval_requests(organization_id,branch_id,status,created_at DESC,id);
CREATE INDEX IF NOT EXISTS approval_document_history ON approval_requests(organization_id,kind,document_id,created_at DESC);
CREATE TABLE IF NOT EXISTS approval_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, organization_id uuid NOT NULL REFERENCES organizations(id), branch_id uuid,
 kind text NOT NULL, document_id uuid, request_id uuid REFERENCES approval_requests(id),
 action text NOT NULL, actor_id uuid, reason text, details jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS approval_events_document ON approval_events(organization_id,branch_id,kind,document_id,id DESC);
CREATE UNIQUE INDEX IF NOT EXISTS approval_once_decision ON approval_events(request_id,actor_id) WHERE action IN ('APPROVE','REJECT');
CREATE OR REPLACE FUNCTION approval_event_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Approval audit events are immutable' USING ERRCODE='23514'; END $$;
DROP TRIGGER IF EXISTS approval_event_immutable ON approval_events;
CREATE TRIGGER approval_event_immutable BEFORE UPDATE OR DELETE ON approval_events FOR EACH ROW EXECUTE FUNCTION approval_event_immutable();

CREATE OR REPLACE FUNCTION approval_fingerprint(k text,d uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT encode(sha256(convert_to(CASE WHEN k='BILL' THEN
  (SELECT jsonb_build_array(b.organization_id,b.branch_id,b.supplier_id,b.bill_date,b.due_date,b.currency,b.subtotal,b.discount_amount,b.tax_amount,b.total_amount,
   coalesce((SELECT jsonb_agg(jsonb_build_array(i.catalog_item_id,i.description,i.quantity,i.unit_price,i.discount_amount,i.tax_category,i.tax_rate,i.tax_amount,i.line_total) ORDER BY i.sort_order,i.id) FROM purchase_bill_items i WHERE i.bill_id=b.id),'[]'))::text FROM purchase_bills b WHERE b.id=d)
 ELSE (SELECT jsonb_build_array(j.organization_id,j.branch_id,j.entry_date,j.posting_date,j.total_debit,j.total_credit,
   coalesce((SELECT jsonb_agg(jsonb_build_array(l.account_id,l.party_id,l.statement_currency,l.debit,l.credit) ORDER BY l.sort_order,l.id) FROM journal_entry_lines l WHERE l.journal_entry_id=j.id),'[]'))::text FROM journal_entries j WHERE j.id=d) END,'UTF8')),'hex')
$$;
CREATE OR REPLACE FUNCTION approval_required_policy(o uuid,b uuid,k text,c text,a numeric) RETURNS uuid LANGUAGE plpgsql STABLE AS $$
DECLARE result uuid;
BEGIN
 IF EXISTS(SELECT 1 FROM approval_policies WHERE organization_id=o AND branch_id IS NOT DISTINCT FROM b AND kind=k AND enabled)
 AND NOT EXISTS(SELECT 1 FROM approval_policies WHERE organization_id=o AND branch_id IS NOT DISTINCT FROM b AND kind=k AND currency=c AND enabled) THEN
  RAISE EXCEPTION 'Configure an enabled approval rule for this document currency first' USING ERRCODE='23514';
 END IF;
 SELECT id INTO result FROM approval_policies WHERE organization_id=o AND branch_id IS NOT DISTINCT FROM b AND kind=k AND currency=c AND enabled AND a>=threshold LIMIT 1;
 RETURN result;
END
$$;
CREATE OR REPLACE FUNCTION approval_assert(k text,d uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE o uuid; b uuid; c text; a numeric; p approval_policies; r approval_requests;
BEGIN
 IF k='BILL' THEN SELECT organization_id,branch_id,currency,total_amount INTO o,b,c,a FROM purchase_bills WHERE id=d FOR UPDATE;
 ELSE SELECT j.organization_id,j.branch_id,min(l.statement_currency),j.total_debit INTO o,b,c,a FROM journal_entries j LEFT JOIN journal_entry_lines l ON l.journal_entry_id=j.id WHERE j.id=d GROUP BY j.id;
 END IF;
 SELECT * INTO p FROM approval_policies WHERE id=approval_required_policy(o,b,k,c,a) FOR SHARE;
 IF p.id IS NULL THEN RETURN; END IF;
 IF NOT EXISTS(SELECT 1 FROM organization_subscriptions s JOIN subscription_plans sp ON sp.key=s.plan_key WHERE s.organization_id=o AND s.status='ACTIVE' AND s.suspended_at IS NULL AND sp.is_active AND s.plan_key IN ('premium','enterprise'))
 AND NOT EXISTS(SELECT 1 FROM organization_feature_grants WHERE organization_id=o AND feature_key='approval_workflows' AND enabled) THEN
  RAISE EXCEPTION 'An active approval workflows entitlement is required for governed posting' USING ERRCODE='23514';
 END IF;
 SELECT * INTO r FROM approval_requests WHERE organization_id=o AND kind=k AND document_id=d AND status='APPROVED';
 IF r.id IS NULL OR r.policy_id<>p.id OR r.policy_version<>p.version OR r.fingerprint IS DISTINCT FROM approval_fingerprint(k,d) THEN
  RAISE EXCEPTION 'Approval is required before posting. Submit the current document for approval.' USING ERRCODE='23514';
 END IF;
 IF (SELECT count(*) FROM approval_events WHERE request_id=r.id AND action='APPROVE' AND actor_id=ANY(r.approver_ids))<>cardinality(r.approver_ids)
 OR EXISTS(SELECT 1 FROM approval_events WHERE request_id=r.id AND action='REJECT')
 OR (r.prevent_self AND EXISTS(SELECT 1 FROM approval_events WHERE request_id=r.id AND action='APPROVE' AND actor_id IN (r.requester_id,r.creator_id))) THEN
  RAISE EXCEPTION 'All configured approvers must approve this document' USING ERRCODE='23514';
 END IF;
 IF EXISTS(SELECT 1 FROM unnest(r.approver_ids) u WHERE NOT EXISTS(SELECT 1 FROM organization_memberships m WHERE m.organization_id=o AND m.user_id=u AND m.status='ACTIVE' AND m.role IN ('owner','admin','accountant') AND (m.branch_id IS NULL OR m.branch_id=b::text))) THEN
  RAISE EXCEPTION 'An approver is no longer authorized. Resubmit under an updated rule.' USING ERRCODE='23514';
 END IF;
END $$;
CREATE OR REPLACE FUNCTION approval_post_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='POSTED' AND (TG_OP='INSERT' OR OLD.status<>'POSTED') THEN
  IF NEW.source_document_type='MANUAL_JOURNAL' THEN
   IF TG_OP='INSERT' AND EXISTS(SELECT 1 FROM approval_policies WHERE organization_id=NEW.organization_id AND branch_id IS NOT DISTINCT FROM NEW.branch_id AND kind='JOURNAL' AND enabled) THEN
    RAISE EXCEPTION 'Create a draft journal before approval/posting' USING ERRCODE='23514';
   END IF;
   PERFORM approval_assert('JOURNAL',NEW.id);
  ELSIF NEW.source_document_type='PURCHASE_BILL' THEN
   PERFORM approval_assert('BILL',NEW.source_document_id);
   IF EXISTS(SELECT 1 FROM journal_entries WHERE organization_id=NEW.organization_id AND source_document_type='PURCHASE_BILL' AND source_document_id=NEW.source_document_id AND status='POSTED' AND id<>NEW.id) THEN
    RAISE EXCEPTION 'Purchase bill is already posted' USING ERRCODE='23505';
   END IF;
  END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS approval_post_guard ON journal_entries;
CREATE TRIGGER approval_post_guard AFTER INSERT OR UPDATE ON journal_entries FOR EACH ROW EXECUTE FUNCTION approval_post_guard();

CREATE OR REPLACE FUNCTION approval_invalidate(k text,d uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE r approval_requests;
BEGIN
 FOR r IN UPDATE approval_requests SET status='INVALIDATED',updated_at=now() WHERE kind=k AND document_id=d AND status IN ('PENDING','APPROVED') AND fingerprint IS DISTINCT FROM approval_fingerprint(k,d) RETURNING * LOOP
  INSERT INTO approval_events(organization_id,branch_id,kind,document_id,request_id,action,actor_id,reason) VALUES(r.organization_id,r.branch_id,k,d,r.id,'INVALIDATE',nullif(current_setting('app.approval_actor',true),'')::uuid,'Material financial fields changed');
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION approval_document_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE k text; d uuid; posted boolean;
BEGIN
 k:=CASE WHEN TG_TABLE_NAME IN ('purchase_bills','purchase_bill_items') THEN 'BILL' ELSE 'JOURNAL' END;
 IF TG_TABLE_NAME='purchase_bill_items' THEN d:=CASE WHEN TG_OP='DELETE' THEN OLD.bill_id ELSE NEW.bill_id END;
 ELSIF TG_TABLE_NAME='journal_entry_lines' THEN d:=CASE WHEN TG_OP='DELETE' THEN OLD.journal_entry_id ELSE NEW.journal_entry_id END;
 ELSE d:=CASE WHEN TG_OP='DELETE' THEN OLD.id ELSE NEW.id END; END IF;
 IF k='BILL' THEN PERFORM 1 FROM purchase_bills WHERE id=d FOR UPDATE;
 ELSE PERFORM 1 FROM journal_entries WHERE id=d FOR UPDATE; END IF;
 PERFORM approval_invalidate(k,d);
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS approval_bill_change ON purchase_bills;
CREATE TRIGGER approval_bill_change AFTER UPDATE ON purchase_bills FOR EACH ROW EXECUTE FUNCTION approval_document_change();
DROP TRIGGER IF EXISTS approval_bill_line_change ON purchase_bill_items;
CREATE TRIGGER approval_bill_line_change AFTER INSERT OR UPDATE OR DELETE ON purchase_bill_items FOR EACH ROW EXECUTE FUNCTION approval_document_change();
DROP TRIGGER IF EXISTS approval_journal_change ON journal_entries;
CREATE TRIGGER approval_journal_change AFTER UPDATE ON journal_entries FOR EACH ROW WHEN (NEW.source_document_type='MANUAL_JOURNAL') EXECUTE FUNCTION approval_document_change();
DROP TRIGGER IF EXISTS approval_journal_line_change ON journal_entry_lines;
CREATE TRIGGER approval_journal_line_change AFTER INSERT OR UPDATE OR DELETE ON journal_entry_lines FOR EACH ROW EXECUTE FUNCTION approval_document_change();

CREATE OR REPLACE FUNCTION approval_bill_status_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status='DRAFT' AND NEW.status NOT IN ('DRAFT','CANCELLED') THEN
  PERFORM approval_assert('BILL',NEW.id);
  IF NOT EXISTS(SELECT 1 FROM journal_entries WHERE organization_id=NEW.organization_id AND source_document_type='PURCHASE_BILL' AND source_document_id=NEW.id AND status='POSTED') THEN
   RAISE EXCEPTION 'Receive the bill through the posting endpoint first' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS approval_bill_status_guard ON purchase_bills;
CREATE TRIGGER approval_bill_status_guard BEFORE UPDATE ON purchase_bills FOR EACH ROW EXECUTE FUNCTION approval_bill_status_guard();

CREATE OR REPLACE FUNCTION approval_history_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE j journal_entries; b purchase_bills; d uuid;
BEGIN
 IF TG_TABLE_NAME='journal_entries' THEN
  IF TG_OP='DELETE' AND EXISTS(SELECT 1 FROM approval_requests WHERE kind='JOURNAL' AND document_id=OLD.id) THEN RAISE EXCEPTION 'Documents with approval history cannot be deleted' USING ERRCODE='23514'; END IF;
  IF OLD.source_document_type NOT IN ('MANUAL_JOURNAL','PURCHASE_BILL') OR OLD.status='DRAFT' THEN
   IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;
  IF TG_OP='DELETE' OR (to_jsonb(OLD)-'updated_at'-'status') IS DISTINCT FROM (to_jsonb(NEW)-'updated_at'-'status') OR NEW.status<>OLD.status THEN
   RAISE EXCEPTION 'Posted journals are immutable; create a separate reversal' USING ERRCODE='23514';
  END IF;
 ELSIF TG_TABLE_NAME='journal_entry_lines' THEN
  d:=CASE WHEN TG_OP='INSERT' THEN NEW.journal_entry_id ELSE OLD.journal_entry_id END;
  SELECT * INTO j FROM journal_entries WHERE id=d FOR UPDATE;
  IF j.source_document_type IN ('MANUAL_JOURNAL','PURCHASE_BILL') AND j.status<>'DRAFT' THEN
   IF TG_OP='INSERT' AND EXISTS(SELECT 1 FROM journal_entries WHERE id=d AND xmin::text=txid_current()::text) THEN RETURN NEW; END IF;
   IF TG_OP='UPDATE' AND (to_jsonb(OLD)-'reconciled_at'-'reconciled_by_user_id'-'reconciliation_note')=(to_jsonb(NEW)-'reconciled_at'-'reconciled_by_user_id'-'reconciliation_note') THEN RETURN NEW; END IF;
   RAISE EXCEPTION 'Posted journal lines cannot be changed' USING ERRCODE='23514';
  END IF;
  IF TG_OP='UPDATE' AND NEW.journal_entry_id<>OLD.journal_entry_id THEN RAISE EXCEPTION 'Journal lines cannot move between documents' USING ERRCODE='23514'; END IF;
 ELSE
  IF TG_TABLE_NAME='purchase_bills' THEN d:=OLD.id;
  ELSIF TG_OP='INSERT' THEN d:=NEW.bill_id;
  ELSE d:=OLD.bill_id; END IF;
  SELECT * INTO b FROM purchase_bills WHERE id=d FOR UPDATE;
  IF TG_TABLE_NAME='purchase_bills' AND TG_OP='DELETE' AND EXISTS(SELECT 1 FROM approval_requests WHERE kind='BILL' AND document_id=d) THEN RAISE EXCEPTION 'Documents with approval history cannot be deleted' USING ERRCODE='23514'; END IF;
  IF b.status<>'DRAFT' OR EXISTS(SELECT 1 FROM journal_entries WHERE source_document_type='PURCHASE_BILL' AND source_document_id=d AND status='POSTED') THEN
   IF TG_TABLE_NAME='purchase_bills' THEN
    IF TG_OP='UPDATE' AND (to_jsonb(OLD)-'status'-'notes'-'terms'-'updated_at')=(to_jsonb(NEW)-'status'-'notes'-'terms'-'updated_at') AND NEW.status IN ('RECEIVED','PARTIALLY_PAID','PAID','OVERDUE') THEN RETURN NEW; END IF;
   END IF;
   RAISE EXCEPTION 'Posted purchase bills and their financial lines are immutable' USING ERRCODE='23514';
  END IF;
  IF TG_TABLE_NAME='purchase_bill_items' THEN
   IF TG_OP='UPDATE' AND NEW.bill_id<>OLD.bill_id THEN RAISE EXCEPTION 'Bill lines cannot move between documents' USING ERRCODE='23514'; END IF;
  END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
DROP TRIGGER IF EXISTS approval_journal_history ON journal_entries;
CREATE TRIGGER approval_journal_history BEFORE UPDATE OR DELETE ON journal_entries FOR EACH ROW EXECUTE FUNCTION approval_history_guard();
DROP TRIGGER IF EXISTS approval_journal_lines_history ON journal_entry_lines;
CREATE TRIGGER approval_journal_lines_history BEFORE INSERT OR UPDATE OR DELETE ON journal_entry_lines FOR EACH ROW EXECUTE FUNCTION approval_history_guard();
DROP TRIGGER IF EXISTS approval_bill_history ON purchase_bills;
CREATE TRIGGER approval_bill_history BEFORE UPDATE OR DELETE ON purchase_bills FOR EACH ROW EXECUTE FUNCTION approval_history_guard();
DROP TRIGGER IF EXISTS approval_bill_lines_history ON purchase_bill_items;
CREATE TRIGGER approval_bill_lines_history BEFORE INSERT OR UPDATE OR DELETE ON purchase_bill_items FOR EACH ROW EXECUTE FUNCTION approval_history_guard();
COMMIT;
