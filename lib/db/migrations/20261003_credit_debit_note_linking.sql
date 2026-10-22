BEGIN;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS original_invoice_id uuid REFERENCES invoices(id) ON DELETE RESTRICT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS billing_reference varchar(100);
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS adjustment_reason text;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS creation_key uuid;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS creation_hash varchar(64);
CREATE INDEX IF NOT EXISTS invoices_org_original_idx ON invoices(organization_id, original_invoice_id);
CREATE UNIQUE INDEX IF NOT EXISTS invoices_org_creation_key_idx ON invoices(organization_id, creation_key);
COMMIT;
