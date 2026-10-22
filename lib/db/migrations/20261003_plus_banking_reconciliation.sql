-- Phase 2 Plus Banking and Reconciliation
-- Safe additive migration. Review before applying to production.

create table if not exists bank_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  branch_id uuid references organization_branches(id) on delete set null,
  account_id uuid not null references accounts(id) on delete restrict,
  account_code varchar(50) not null,
  name varchar(255) not null,
  bank_name varchar(255),
  iban varchar(34),
  account_number varchar(100),
  account_type varchar(20) not null default 'BANK',
  status varchar(20) not null default 'ACTIVE',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table journal_entry_lines add column if not exists reconciled_at timestamptz;
alter table journal_entry_lines add column if not exists reconciled_by_user_id varchar(100);
alter table journal_entry_lines add column if not exists reconciliation_note text;

create index if not exists bank_accounts_organization_idx on bank_accounts(organization_id);
create index if not exists bank_accounts_account_idx on bank_accounts(account_id);
create unique index if not exists bank_accounts_organization_code_unique on bank_accounts(organization_id, account_code);
create index if not exists journal_entries_organization_idx on journal_entries(organization_id);
create index if not exists journal_entries_entry_date_idx on journal_entries(entry_date);
create index if not exists journal_entries_source_document_idx on journal_entries(source_document_type, source_document_id);
create index if not exists journal_entry_lines_journal_entry_idx on journal_entry_lines(journal_entry_id);
create index if not exists journal_entry_lines_account_idx on journal_entry_lines(account_id);
create index if not exists journal_entry_lines_reconciled_at_idx on journal_entry_lines(reconciled_at);
