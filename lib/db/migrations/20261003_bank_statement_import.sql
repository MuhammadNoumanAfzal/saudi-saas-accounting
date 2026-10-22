BEGIN;
CREATE TABLE IF NOT EXISTS bank_import_batches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
 branch_id uuid REFERENCES organization_branches(id) ON DELETE RESTRICT, bank_account_id uuid NOT NULL REFERENCES bank_accounts(id) ON DELETE RESTRICT,
 filename varchar(255) NOT NULL, file_hash varchar(64) NOT NULL, status varchar(20) NOT NULL DEFAULT 'PREVIEW' CHECK(status IN ('PREVIEW','COMMITTED')), revision integer NOT NULL DEFAULT 0,
 columns jsonb NOT NULL, raw_rows jsonb NOT NULL, mapped_rows jsonb, mapping jsonb, row_count integer NOT NULL,
 imported_count integer NOT NULL DEFAULT 0, duplicate_count integer NOT NULL DEFAULT 0,
 created_by varchar(100) NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), committed_at timestamptz
);
CREATE INDEX IF NOT EXISTS bank_import_batches_scope_idx ON bank_import_batches(organization_id,bank_account_id,branch_id,created_at);
ALTER TABLE bank_import_batches ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS bank_statement_transactions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
 branch_id uuid REFERENCES organization_branches(id) ON DELETE RESTRICT, bank_account_id uuid NOT NULL REFERENCES bank_accounts(id) ON DELETE RESTRICT,
 batch_id uuid NOT NULL REFERENCES bank_import_batches(id) ON DELETE RESTRICT, row_number integer NOT NULL,
 transaction_date date NOT NULL, description text NOT NULL, reference varchar(200) NOT NULL, amount numeric(18,2) NOT NULL CHECK(amount<>0), fingerprint varchar(64) NOT NULL,
 status varchar(20) NOT NULL DEFAULT 'UNMATCHED' CHECK(status IN ('UNMATCHED','MATCHED','ADJUSTED')),
 matched_line_id uuid REFERENCES journal_entry_lines(id) ON DELETE RESTRICT, matched_at timestamptz, matched_by varchar(100), created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((status='UNMATCHED' AND matched_line_id IS NULL) OR (status IN ('MATCHED','ADJUSTED') AND matched_line_id IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS bank_transactions_fingerprint_unique ON bank_statement_transactions(bank_account_id,fingerprint);
CREATE UNIQUE INDEX IF NOT EXISTS bank_transactions_line_unique ON bank_statement_transactions(matched_line_id);
CREATE INDEX IF NOT EXISTS bank_transactions_scope_status_date_idx ON bank_statement_transactions(organization_id,bank_account_id,branch_id,status,transaction_date,id);
CREATE TABLE IF NOT EXISTS bank_statement_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id),
 transaction_id uuid NOT NULL REFERENCES bank_statement_transactions(id) ON DELETE RESTRICT, action varchar(30) NOT NULL,
 line_id uuid, actor_id varchar(100) NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bank_statement_events_transaction_idx ON bank_statement_events(organization_id,transaction_id,created_at);
COMMIT;
