-- Additive and rerunnable. No financial amounts or existing postings are changed.
BEGIN;
ALTER TABLE journal_entry_lines ADD COLUMN IF NOT EXISTS party_id uuid REFERENCES business_parties(id) ON DELETE RESTRICT;
ALTER TABLE journal_entry_lines ADD COLUMN IF NOT EXISTS statement_currency varchar(10) NOT NULL DEFAULT 'SAR';
CREATE INDEX IF NOT EXISTS journal_lines_party_account_idx ON journal_entry_lines(party_id, account_id, journal_entry_id);
CREATE INDEX IF NOT EXISTS journal_entries_org_branch_status_date_idx ON journal_entries(organization_id, branch_id, status, entry_date, id);
CREATE INDEX IF NOT EXISTS journal_entries_org_source_status_idx ON journal_entries(organization_id, source_document_type, source_document_id, status);
CREATE INDEX IF NOT EXISTS invoices_statement_party_date_idx ON invoices(organization_id, customer_id, branch_id, issue_date, id);
CREATE INDEX IF NOT EXISTS invoices_statement_party_due_idx ON invoices(organization_id, customer_id, branch_id, status, due_date);
CREATE INDEX IF NOT EXISTS bills_statement_party_date_idx ON purchase_bills(organization_id, supplier_id, branch_id, bill_date, id);
CREATE INDEX IF NOT EXISTS bills_statement_party_due_idx ON purchase_bills(organization_id, supplier_id, branch_id, status, due_date);
COMMIT;
