-- Additive reporting indexes. No financial records are updated or reconstructed.
CREATE INDEX IF NOT EXISTS journal_entries_org_status_date_id_idx
  ON journal_entries (organization_id, status, entry_date, id);
CREATE INDEX IF NOT EXISTS journal_lines_account_currency_entry_idx
  ON journal_entry_lines (account_id, statement_currency, journal_entry_id);
