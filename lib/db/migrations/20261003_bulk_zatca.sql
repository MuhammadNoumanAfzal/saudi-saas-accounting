BEGIN;
CREATE TABLE IF NOT EXISTS zatca_submission_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES organizations(id),branch_id uuid REFERENCES organization_branches(id),
 environment text NOT NULL CHECK(environment IN ('sandbox','simulation','production')),mode text NOT NULL CHECK(mode IN ('SINGLE','BULK')),
 created_by uuid NOT NULL REFERENCES users(id),creation_key uuid NOT NULL,creation_hash text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,creation_key),UNIQUE(id,organization_id)
);
CREATE INDEX IF NOT EXISTS zatca_jobs_scope_idx ON zatca_submission_jobs(organization_id,branch_id,environment,created_at DESC,id);
CREATE TABLE IF NOT EXISTS zatca_submission_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),job_id uuid NOT NULL,organization_id uuid NOT NULL,branch_id uuid REFERENCES organization_branches(id),
 invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,environment text NOT NULL,
 state text NOT NULL DEFAULT 'QUEUED' CHECK(state IN ('QUEUED','PREPARING','READY','SENDING','RETRY','RECEIVED','ACCEPTED','REJECTED','BLOCKED','UNCERTAIN')),
 submission_type text,credential_id uuid REFERENCES zatca_credentials(id),certificate_fingerprint text,seller_vat text,
 signed_payload jsonb,qr_code text,cleared_xml text,response_payload jsonb,http_status integer,log_id uuid REFERENCES zatca_submission_logs(id),
 attempts integer NOT NULL DEFAULT 0,first_sent_at timestamptz,lease_until timestamptz,retry_at timestamptz,last_error text,
 recovery_reason text,recovery_actor uuid REFERENCES users(id),updated_at timestamptz NOT NULL DEFAULT now(),
 lease_token uuid,
 UNIQUE(organization_id,invoice_id,environment),FOREIGN KEY(job_id,organization_id) REFERENCES zatca_submission_jobs(id,organization_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS zatca_items_claim_idx ON zatca_submission_items(state,retry_at,updated_at,id);
ALTER TABLE zatca_submission_items ADD COLUMN IF NOT EXISTS lease_token uuid;
ALTER TABLE zatca_submission_items ADD COLUMN IF NOT EXISTS uncertain_outcome boolean NOT NULL DEFAULT false;
UPDATE zatca_submission_items SET uncertain_outcome=true WHERE state='UNCERTAIN' AND NOT uncertain_outcome;
CREATE INDEX IF NOT EXISTS zatca_items_job_idx ON zatca_submission_items(organization_id,job_id,id);
CREATE INDEX IF NOT EXISTS zatca_items_invoice_guard_idx ON zatca_submission_items(invoice_id,state);
CREATE INDEX IF NOT EXISTS zatca_items_expired_lease_idx ON zatca_submission_items(lease_until,id) WHERE state IN ('SENDING','PREPARING');
CREATE TABLE IF NOT EXISTS zatca_rate_gates (
 organization_id uuid NOT NULL REFERENCES organizations(id),environment text NOT NULL,next_allowed_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(organization_id,environment)
);
ALTER TABLE zatca_submission_logs ADD COLUMN IF NOT EXISTS queue_item_id uuid REFERENCES zatca_submission_items(id);
CREATE INDEX IF NOT EXISTS zatca_logs_queue_idx ON zatca_submission_logs(queue_item_id,submitted_at DESC,id);
CREATE INDEX IF NOT EXISTS zatca_logs_identity_idx ON zatca_submission_logs(organization_id,invoice_id,environment,submitted_at DESC);
CREATE OR REPLACE FUNCTION protect_zatca_acceptance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.state='ACCEPTED' THEN RAISE EXCEPTION 'Accepted ZATCA evidence is immutable' USING ERRCODE='23514'; END IF;
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Submission history cannot be deleted' USING ERRCODE='23514'; END IF;
 IF NEW.organization_id<>OLD.organization_id OR NEW.invoice_id<>OLD.invoice_id OR NEW.environment<>OLD.environment OR NEW.job_id<>OLD.job_id THEN
 RAISE EXCEPTION 'Submission identity is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS zatca_item_history ON zatca_submission_items;
CREATE TRIGGER zatca_item_history BEFORE UPDATE OR DELETE ON zatca_submission_items FOR EACH ROW EXECUTE FUNCTION protect_zatca_acceptance();
CREATE OR REPLACE FUNCTION validate_zatca_item_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM invoices i JOIN zatca_submission_jobs j ON j.id=NEW.job_id WHERE i.id=NEW.invoice_id AND i.organization_id=NEW.organization_id
  AND i.branch_id IS NOT DISTINCT FROM NEW.branch_id AND j.organization_id=NEW.organization_id AND j.branch_id IS NOT DISTINCT FROM NEW.branch_id AND j.environment=NEW.environment) THEN
 RAISE EXCEPTION 'Submission invoice/job ownership mismatch' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS zatca_item_scope ON zatca_submission_items;
CREATE TRIGGER zatca_item_scope BEFORE INSERT ON zatca_submission_items FOR EACH ROW EXECUTE FUNCTION validate_zatca_item_scope();
CREATE OR REPLACE FUNCTION protect_zatca_attempt() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.queue_item_id IS NOT NULL AND (TG_OP='DELETE' OR OLD.status<>'PENDING') THEN RAISE EXCEPTION 'Completed submission attempts are immutable' USING ERRCODE='23514'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS zatca_attempt_history ON zatca_submission_logs;
CREATE TRIGGER zatca_attempt_history BEFORE UPDATE OR DELETE ON zatca_submission_logs FOR EACH ROW EXECUTE FUNCTION protect_zatca_attempt();
CREATE OR REPLACE FUNCTION protect_queued_invoice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM zatca_submission_items WHERE invoice_id=OLD.id AND state IN ('PREPARING','READY','SENDING','RETRY','RECEIVED','UNCERTAIN','ACCEPTED')) THEN
  IF TG_OP='DELETE' OR NEW.status='CANCELLED' OR
   (to_jsonb(NEW)-ARRAY['status','zatca_qr_code','updated_at','notes','terms']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','zatca_qr_code','updated_at','notes','terms']) THEN
   RAISE EXCEPTION 'Invoice is protected by ZATCA submission evidence; use linked notes for adjustments' USING ERRCODE='23514'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS zatca_invoice_guard ON invoices;
CREATE TRIGGER zatca_invoice_guard BEFORE UPDATE OR DELETE ON invoices FOR EACH ROW EXECUTE FUNCTION protect_queued_invoice();
CREATE OR REPLACE FUNCTION protect_queued_invoice_line() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target uuid;
BEGIN
 FOR target IN SELECT DISTINCT value FROM unnest(ARRAY[CASE WHEN TG_OP<>'INSERT' THEN OLD.invoice_id ELSE NULL END,CASE WHEN TG_OP<>'DELETE' THEN NEW.invoice_id ELSE NULL END]) value WHERE value IS NOT NULL ORDER BY value LOOP
  PERFORM 1 FROM invoices WHERE id=target FOR UPDATE;
  IF EXISTS(SELECT 1 FROM zatca_submission_items WHERE invoice_id=target AND state IN ('PREPARING','READY','SENDING','RETRY','RECEIVED','UNCERTAIN','ACCEPTED')) THEN
   RAISE EXCEPTION 'Invoice lines are protected by ZATCA submission evidence' USING ERRCODE='23514';
  END IF;
 END LOOP;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS zatca_invoice_line_guard ON invoice_items;
CREATE TRIGGER zatca_invoice_line_guard BEFORE INSERT OR UPDATE OR DELETE ON invoice_items FOR EACH ROW EXECUTE FUNCTION protect_queued_invoice_line();
COMMIT;
