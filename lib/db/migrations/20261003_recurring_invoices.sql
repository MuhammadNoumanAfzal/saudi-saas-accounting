BEGIN;
CREATE TABLE IF NOT EXISTS recurring_invoice_schedules (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES organizations(id),
 branch_id uuid REFERENCES organization_branches(id),customer_id uuid NOT NULL REFERENCES business_parties(id) ON DELETE RESTRICT,
 created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,title varchar(150) NOT NULL,
 frequency varchar(12) NOT NULL CHECK(frequency IN ('DAILY','WEEKLY','MONTHLY','QUARTERLY','YEARLY')),
 start_date date NOT NULL,end_date date,CHECK(end_date IS NULL OR end_date>=start_date),
 timezone varchar(32) NOT NULL DEFAULT 'Asia/Riyadh' CHECK(timezone='Asia/Riyadh'),
 next_run date,occurrence_index integer NOT NULL DEFAULT 0 CHECK(occurrence_index>=0),
 status varchar(12) NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','PAUSED','CANCELLED','COMPLETED')),
 template jsonb NOT NULL,retry_at timestamptz,creation_key uuid NOT NULL,creation_hash varchar(64) NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,creation_key),UNIQUE(id,organization_id)
);
CREATE INDEX IF NOT EXISTS recurring_schedule_scope_idx ON recurring_invoice_schedules(organization_id,branch_id,status,created_at,id);
CREATE INDEX IF NOT EXISTS recurring_schedule_due_idx ON recurring_invoice_schedules(next_run,retry_at,id) WHERE status='ACTIVE';
CREATE INDEX IF NOT EXISTS recurring_schedule_fair_claim_idx ON recurring_invoice_schedules(updated_at,id,next_run,retry_at) WHERE status='ACTIVE';
CREATE INDEX IF NOT EXISTS recurring_invoice_template_scope_idx ON invoices(organization_id,branch_id,created_at DESC,id)
 WHERE invoice_type IN ('STANDARD','SIMPLIFIED') AND status<>'CANCELLED';
CREATE UNIQUE INDEX IF NOT EXISTS invoices_org_id_unique ON invoices(id,organization_id);
CREATE TABLE IF NOT EXISTS recurring_invoice_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),schedule_id uuid NOT NULL,organization_id uuid NOT NULL,
 scheduled_date date NOT NULL,status varchar(12) NOT NULL CHECK(status IN ('SUCCEEDED','FAILED')),
 invoice_id uuid,attempts integer NOT NULL DEFAULT 1 CHECK(attempts>0),error_message varchar(500),
 executed_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(schedule_id,scheduled_date),UNIQUE(invoice_id),
 FOREIGN KEY(schedule_id,organization_id) REFERENCES recurring_invoice_schedules(id,organization_id) ON DELETE RESTRICT,
 FOREIGN KEY(invoice_id,organization_id) REFERENCES invoices(id,organization_id) ON DELETE RESTRICT,
 CHECK((status='SUCCEEDED' AND invoice_id IS NOT NULL) OR (status='FAILED' AND invoice_id IS NULL))
);
CREATE INDEX IF NOT EXISTS recurring_runs_scope_idx ON recurring_invoice_runs(organization_id,schedule_id,scheduled_date DESC,id);
CREATE TABLE IF NOT EXISTS recurring_invoice_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),schedule_id uuid NOT NULL,organization_id uuid NOT NULL,
 action varchar(20) NOT NULL,actor_id uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(schedule_id,organization_id) REFERENCES recurring_invoice_schedules(id,organization_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS recurring_events_scope_idx ON recurring_invoice_events(organization_id,schedule_id,created_at DESC,id);
CREATE OR REPLACE FUNCTION validate_recurring_ownership() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM business_parties p WHERE p.id=NEW.customer_id AND p.organization_id=NEW.organization_id AND p.branch_id IS NOT DISTINCT FROM NEW.branch_id)
 OR (NEW.branch_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM organization_branches b WHERE b.id=NEW.branch_id AND b.organization_id=NEW.organization_id)) THEN
 RAISE EXCEPTION 'Recurring customer/branch ownership mismatch' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS recurring_schedule_ownership ON recurring_invoice_schedules;
CREATE TRIGGER recurring_schedule_ownership BEFORE INSERT OR UPDATE OF organization_id,branch_id,customer_id ON recurring_invoice_schedules FOR EACH ROW EXECUTE FUNCTION validate_recurring_ownership();
COMMIT;
