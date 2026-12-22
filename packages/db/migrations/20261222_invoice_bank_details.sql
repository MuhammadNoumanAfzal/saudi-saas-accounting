-- Additive migration: Organization Bank / IBAN details & Invoice show_bank_details toggle
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS bank_name TEXT;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS bank_account_name TEXT;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS bank_iban TEXT;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS bank_swift TEXT;

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS show_bank_details BOOLEAN NOT NULL DEFAULT false;
