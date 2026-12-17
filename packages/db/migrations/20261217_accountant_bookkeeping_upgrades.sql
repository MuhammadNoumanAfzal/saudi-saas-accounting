-- Accountant Bookkeeping Upgrades (Additive-Only, Production-Safe)
-- 1. GL Account on each Purchase Bill line
ALTER TABLE purchase_bill_items ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES accounts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_purchase_bill_items_account ON purchase_bill_items(account_id);

-- 2. Expense GL Account + Paid-From Bank / Petty Cash Account
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS expense_account_id UUID REFERENCES accounts(id) ON DELETE SET NULL;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS payment_account_id UUID REFERENCES accounts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_expenses_expense_account ON expenses(expense_account_id);
CREATE INDEX IF NOT EXISTS idx_expenses_payment_account ON expenses(payment_account_id);
