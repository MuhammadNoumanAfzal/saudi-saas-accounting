-- Phase 1 (v2): Purchase Orders & Delivery Notes (Additive-Only, Production-Safe)

CREATE TABLE IF NOT EXISTS purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID,
  po_number TEXT NOT NULL,
  supplier_id UUID NOT NULL REFERENCES business_parties(id),
  supplier_name TEXT NOT NULL,
  issue_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expected_delivery_date TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  subtotal NUMERIC(18, 2) NOT NULL DEFAULT 0,
  tax_total NUMERIC(18, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  converted_bill_id UUID,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_org ON purchase_orders(organization_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_supplier ON purchase_orders(supplier_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_purchase_orders_org_num ON purchase_orders(organization_id, po_number);

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  item_id UUID,
  description TEXT NOT NULL,
  quantity NUMERIC(18, 4) NOT NULL DEFAULT 1,
  unit_price NUMERIC(18, 2) NOT NULL DEFAULT 0,
  tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 15,
  line_subtotal NUMERIC(18, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  line_total NUMERIC(18, 2) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_po_items_po ON purchase_order_items(purchase_order_id);

CREATE TABLE IF NOT EXISTS delivery_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID,
  dn_number TEXT NOT NULL,
  customer_id UUID NOT NULL REFERENCES business_parties(id),
  customer_name TEXT NOT NULL,
  source_invoice_id UUID,
  source_quotation_id UUID,
  source_reference TEXT,
  delivery_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delivery_address TEXT,
  driver_name TEXT,
  vehicle_number TEXT,
  receiver_name TEXT,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  notes TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_delivery_notes_org ON delivery_notes(organization_id);
CREATE INDEX IF NOT EXISTS idx_delivery_notes_customer ON delivery_notes(customer_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_delivery_notes_org_num ON delivery_notes(organization_id, dn_number);

CREATE TABLE IF NOT EXISTS delivery_note_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_note_id UUID NOT NULL REFERENCES delivery_notes(id) ON DELETE CASCADE,
  item_id UUID,
  description TEXT NOT NULL,
  quantity NUMERIC(18, 4) NOT NULL DEFAULT 1,
  unit TEXT DEFAULT 'PCS',
  sort_order INT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_dn_items_dn ON delivery_note_items(delivery_note_id);
