-- Phase 2 (v2): Inventory & Multi-Warehouse Management (Additive-Only, Production-Safe)

CREATE TABLE IF NOT EXISTS warehouses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID,
  code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT,
  city TEXT,
  address TEXT,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_warehouses_org ON warehouses(organization_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_warehouses_org_code ON warehouses(organization_id, code);

CREATE TABLE IF NOT EXISTS inventory_stock (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
  quantity_on_hand NUMERIC(18, 4) NOT NULL DEFAULT 0,
  reorder_level NUMERIC(18, 4) NOT NULL DEFAULT 5,
  avg_unit_cost NUMERIC(18, 4) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, warehouse_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_inv_stock_org ON inventory_stock(organization_id);
CREATE INDEX IF NOT EXISTS idx_inv_stock_wh ON inventory_stock(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_inv_stock_item ON inventory_stock(item_id);

CREATE TABLE IF NOT EXISTS stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  target_warehouse_id UUID REFERENCES warehouses(id) ON DELETE SET NULL,
  item_id UUID NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
  movement_type TEXT NOT NULL, -- IN, OUT, TRANSFER, ADJUSTMENT
  quantity NUMERIC(18, 4) NOT NULL,
  unit_cost NUMERIC(18, 4) NOT NULL DEFAULT 0,
  total_cost NUMERIC(18, 2) NOT NULL DEFAULT 0,
  reference_type TEXT,
  reference_id UUID,
  reference_number TEXT,
  notes TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_mov_org ON stock_movements(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_mov_item ON stock_movements(item_id);
