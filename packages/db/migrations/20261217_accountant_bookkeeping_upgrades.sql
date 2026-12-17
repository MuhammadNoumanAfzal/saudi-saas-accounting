-- Accountant Bookkeeping Upgrades (Additive-Only, Production-Safe)
-- 1. GL Account on each Purchase Bill line
ALTER TABLE purchase_bill_items ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES accounts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_purchase_bill_items_account ON purchase_bill_items(account_id);
