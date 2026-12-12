-- Phase 4 (v2): Fixed Assets & Automated Depreciation (Additive-Only, Production-Safe)

CREATE TABLE IF NOT EXISTS fixed_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID,
  asset_code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT,
  category TEXT NOT NULL DEFAULT 'EQUIPMENT', -- EQUIPMENT, VEHICLES, FURNITURE, COMPUTERS, BUILDINGS
  purchase_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  purchase_cost NUMERIC(18, 2) NOT NULL DEFAULT 0,
  salvage_value NUMERIC(18, 2) NOT NULL DEFAULT 0,
  useful_life_months INT NOT NULL DEFAULT 60,
  depreciation_method TEXT NOT NULL DEFAULT 'STRAIGHT_LINE',
  accumulated_depreciation NUMERIC(18, 2) NOT NULL DEFAULT 0,
  net_book_value NUMERIC(18, 2) NOT NULL DEFAULT 0,
  asset_account_id UUID,
  accumulated_dep_account_id UUID,
  dep_expense_account_id UUID,
  status TEXT NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, FULLY_DEPRECIATED, DISPOSED
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fixed_assets_org ON fixed_assets(organization_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_fixed_assets_org_code ON fixed_assets(organization_id, asset_code);

CREATE TABLE IF NOT EXISTS asset_depreciation_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  asset_id UUID NOT NULL REFERENCES fixed_assets(id) ON DELETE CASCADE,
  period_label TEXT NOT NULL, -- e.g. 2026-12
  depreciation_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  amount NUMERIC(18, 2) NOT NULL,
  journal_entry_id UUID,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_asset_dep_org ON asset_depreciation_entries(organization_id, asset_id);
