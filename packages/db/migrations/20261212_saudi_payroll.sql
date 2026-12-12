-- Phase 5 (v2): Saudi Payroll & Employees (GOSI / WPS / EOSB Ready, Additive-Only)

CREATE TABLE IF NOT EXISTS employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID,
  employee_code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT,
  job_title TEXT,
  iqama_or_national_id TEXT,
  nationality TEXT NOT NULL DEFAULT 'SAUDI', -- SAUDI, NON_SAUDI
  iban TEXT,
  basic_salary NUMERIC(18, 2) NOT NULL DEFAULT 0,
  housing_allowance NUMERIC(18, 2) NOT NULL DEFAULT 0,
  transport_allowance NUMERIC(18, 2) NOT NULL DEFAULT 0,
  gosi_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  join_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, ON_LEAVE, TERMINATED
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_employees_org ON employees(organization_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_employees_org_code ON employees(organization_id, employee_code);

CREATE TABLE IF NOT EXISTS payroll_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID,
  run_number TEXT NOT NULL,
  period_month INT NOT NULL,
  period_year INT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT', -- DRAFT, APPROVED, PAID
  employee_count INT NOT NULL DEFAULT 0,
  total_gross NUMERIC(18, 2) NOT NULL DEFAULT 0,
  total_gosi_employee NUMERIC(18, 2) NOT NULL DEFAULT 0,
  total_gosi_employer NUMERIC(18, 2) NOT NULL DEFAULT 0,
  total_net NUMERIC(18, 2) NOT NULL DEFAULT 0,
  journal_entry_id UUID,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payroll_runs_org ON payroll_runs(organization_id);

CREATE TABLE IF NOT EXISTS payroll_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payroll_run_id UUID NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  employee_code TEXT NOT NULL,
  employee_name TEXT NOT NULL,
  iqama_or_national_id TEXT,
  nationality TEXT NOT NULL,
  iban TEXT,
  basic_salary NUMERIC(18, 2) NOT NULL DEFAULT 0,
  housing_allowance NUMERIC(18, 2) NOT NULL DEFAULT 0,
  transport_allowance NUMERIC(18, 2) NOT NULL DEFAULT 0,
  gross_salary NUMERIC(18, 2) NOT NULL DEFAULT 0,
  gosi_employee NUMERIC(18, 2) NOT NULL DEFAULT 0,
  gosi_employer NUMERIC(18, 2) NOT NULL DEFAULT 0,
  net_salary NUMERIC(18, 2) NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_payroll_items_run ON payroll_items(payroll_run_id);

CREATE TABLE IF NOT EXISTS employee_expense_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  employee_name TEXT NOT NULL,
  claim_number TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'TRAVEL',
  amount NUMERIC(18, 2) NOT NULL,
  claim_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  description TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING', -- PENDING, APPROVED, REJECTED, PAID
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_emp_claims_org ON employee_expense_claims(organization_id);
