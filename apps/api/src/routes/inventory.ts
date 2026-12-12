import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import { getActiveBranchId } from "../lib/branchScope";

const router: IRouter = Router();

let invTablesReady = false;
async function ensureInventoryTables() {
  if (invTablesReady) return;
  await pool.query(`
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
    CREATE TABLE IF NOT EXISTS stock_movements (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
      target_warehouse_id UUID REFERENCES warehouses(id) ON DELETE SET NULL,
      item_id UUID NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
      movement_type TEXT NOT NULL,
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
  `);
  invTablesReady = true;
}

async function ensureDefaultWarehouse(orgId: string) {
  await ensureInventoryTables();
  const { rows } = await pool.query(
    `SELECT id FROM warehouses WHERE organization_id = $1 LIMIT 1`,
    [orgId]
  );
  if (!rows.length) {
    await pool.query(
      `INSERT INTO warehouses (organization_id, code, name_en, name_ar, city, is_default, is_active)
       VALUES ($1, 'WH-001', 'Main Warehouse', 'المستودع الرئيسي', 'Riyadh', TRUE, TRUE)`,
      [orgId]
    );
  }
}

// ============================================================================
// WAREHOUSES
// ============================================================================
router.get("/organizations/:organizationId/inventory/warehouses", async (req: any, res) => {
  try {
    const orgId = req.params.organizationId;
    await ensureDefaultWarehouse(orgId);
    const { rows } = await pool.query(
      `SELECT w.id, w.code, w.name_en AS "nameEn", w.name_ar AS "nameAr",
              w.city, w.address, w.is_default AS "isDefault", w.is_active AS "isActive",
              COALESCE(SUM(s.quantity_on_hand), 0)::numeric(18,2) AS "totalUnits",
              COALESCE(SUM(s.quantity_on_hand * s.avg_unit_cost), 0)::numeric(18,2) AS "stockValue",
              COUNT(s.id)::int AS "skuCount"
       FROM warehouses w
       LEFT JOIN inventory_stock s ON s.warehouse_id = w.id AND s.organization_id = w.organization_id
       WHERE w.organization_id = $1
       GROUP BY w.id
       ORDER BY w.is_default DESC, w.created_at ASC`,
      [orgId]
    );
    return res.json(rows);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load warehouses" });
  }
});

router.post("/organizations/:organizationId/inventory/warehouses", async (req: any, res) => {
  try {
    const orgId = req.params.organizationId;
    await ensureDefaultWarehouse(orgId);
    const branchId = await getActiveBranchId(req, res, orgId);
    const { nameEn, nameAr, city, address, isDefault } = req.body || {};
    if (!String(nameEn || "").trim()) {
      return res.status(400).json({ error: "Warehouse name is required" });
    }
    const { rows: cnt } = await pool.query(
      `SELECT COUNT(*)::int AS c FROM warehouses WHERE organization_id = $1`,
      [orgId]
    );
    const code = `WH-${String((cnt[0]?.c || 0) + 1).padStart(3, "0")}`;
    if (isDefault) {
      await pool.query(`UPDATE warehouses SET is_default = FALSE WHERE organization_id = $1`, [orgId]);
    }
    const { rows } = await pool.query(
      `INSERT INTO warehouses (organization_id, branch_id, code, name_en, name_ar, city, address, is_default, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE)
       RETURNING id, code, name_en AS "nameEn", name_ar AS "nameAr", city, address, is_default AS "isDefault", is_active AS "isActive"`,
      [orgId, branchId || null, code, String(nameEn).trim(), nameAr || null, city || null, address || null, Boolean(isDefault)]
    );
    return res.status(201).json(rows[0]);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to create warehouse" });
  }
});

router.delete("/organizations/:organizationId/inventory/warehouses/:id", async (req: any, res) => {
  try {
    const { organizationId: orgId, id } = req.params;
    await ensureInventoryTables();
    const { rows } = await pool.query(
      `SELECT is_default AS "isDefault" FROM warehouses WHERE organization_id = $1 AND id = $2`,
      [orgId, id]
    );
    if (!rows.length) return res.status(404).json({ error: "Warehouse not found" });
    if (rows[0].isDefault) return res.status(400).json({ error: "Cannot delete default warehouse" });
    await pool.query(`DELETE FROM warehouses WHERE organization_id = $1 AND id = $2`, [orgId, id]);
    return res.status(204).send();
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to delete warehouse" });
  }
});

// ============================================================================
// STOCK LEVELS
// ============================================================================
router.get("/organizations/:organizationId/inventory/stock-levels", async (req: any, res) => {
  try {
    const orgId = req.params.organizationId;
    await ensureDefaultWarehouse(orgId);
    const warehouseId = req.query.warehouseId ? String(req.query.warehouseId) : null;
    const params: any[] = [orgId];
    let whFilter = "";
    if (warehouseId && warehouseId !== "ALL") {
      params.push(warehouseId);
      whFilter = `AND s.warehouse_id = $2`;
    }
    const { rows } = await pool.query(
      `SELECT s.id, s.warehouse_id AS "warehouseId", w.name_en AS "warehouseName", w.code AS "warehouseCode",
              s.item_id AS "itemId", c.code AS "itemCode", c.name AS "itemName", c.name_ar AS "itemNameAr",
              c.sku, c.sales_price AS "salesPrice",
              s.quantity_on_hand AS "quantityOnHand", s.reorder_level AS "reorderLevel",
              s.avg_unit_cost AS "avgUnitCost",
              (s.quantity_on_hand * s.avg_unit_cost)::numeric(18,2) AS "stockValue",
              (s.quantity_on_hand <= s.reorder_level) AS "isLowStock",
              s.updated_at AS "updatedAt"
       FROM inventory_stock s
       INNER JOIN warehouses w ON w.id = s.warehouse_id
       INNER JOIN catalog_items c ON c.id = s.item_id
       WHERE s.organization_id = $1 ${whFilter}
       ORDER BY (s.quantity_on_hand <= s.reorder_level) DESC, c.name ASC`,
      params
    );
    return res.json(rows);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load stock levels" });
  }
});

// ============================================================================
// STOCK MOVEMENTS (IN, OUT, TRANSFER, ADJUSTMENT with WAC calculation)
// ============================================================================
router.get("/organizations/:organizationId/inventory/movements", async (req: any, res) => {
  try {
    const orgId = req.params.organizationId;
    await ensureDefaultWarehouse(orgId);
    const { rows } = await pool.query(
      `SELECT m.id, m.movement_type AS "movementType", m.quantity, m.unit_cost AS "unitCost",
              m.total_cost AS "totalCost", m.reference_number AS "referenceNumber", m.notes,
              m.created_at AS "createdAt",
              c.name AS "itemName", c.code AS "itemCode",
              w.name_en AS "warehouseName",
              tw.name_en AS "targetWarehouseName"
       FROM stock_movements m
       INNER JOIN catalog_items c ON c.id = m.item_id
       INNER JOIN warehouses w ON w.id = m.warehouse_id
       LEFT JOIN warehouses tw ON tw.id = m.target_warehouse_id
       WHERE m.organization_id = $1
       ORDER BY m.created_at DESC
       LIMIT 200`,
      [orgId]
    );
    return res.json(rows);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load stock movements" });
  }
});

router.post("/organizations/:organizationId/inventory/movements", async (req: any, res) => {
  try {
    const orgId = req.params.organizationId;
    await ensureDefaultWarehouse(orgId);
    const { warehouseId, targetWarehouseId, itemId, movementType, quantity, unitCost, reorderLevel, referenceNumber, notes } = req.body || {};
    const type = String(movementType || "").toUpperCase();
    const qty = Number(quantity || 0);
    const cost = Math.max(0, Number(unitCost || 0));

    if (!warehouseId || !itemId) return res.status(400).json({ error: "Warehouse and item are required" });
    if (!["IN", "OUT", "TRANSFER", "ADJUSTMENT"].includes(type)) return res.status(400).json({ error: "Invalid movement type" });
    if (qty <= 0) return res.status(400).json({ error: "Quantity must be greater than zero" });
    if (type === "TRANSFER" && (!targetWarehouseId || targetWarehouseId === warehouseId)) {
      return res.status(400).json({ error: "Select a different target warehouse for transfer" });
    }

    // Upsert source stock row
    const { rows: existing } = await pool.query(
      `SELECT id, quantity_on_hand, avg_unit_cost FROM inventory_stock
       WHERE organization_id = $1 AND warehouse_id = $2 AND item_id = $3 LIMIT 1`,
      [orgId, warehouseId, itemId]
    );
    const curQty = existing.length ? Number(existing[0].quantity_on_hand) : 0;
    const curCost = existing.length ? Number(existing[0].avg_unit_cost) : cost;

    let newQty = curQty;
    let newAvgCost = curCost;

    if (type === "IN") {
      newQty = curQty + qty;
      newAvgCost = newQty > 0 ? ((curQty * curCost) + (qty * cost)) / newQty : cost;
    } else if (type === "OUT" || type === "TRANSFER") {
      if (curQty < qty) {
        return res.status(400).json({ error: `Insufficient stock (Available: ${curQty})` });
      }
      newQty = curQty - qty;
    } else if (type === "ADJUSTMENT") {
      newQty = qty;
      if (cost > 0) newAvgCost = cost;
    }

    await pool.query(
      `INSERT INTO inventory_stock (organization_id, warehouse_id, item_id, quantity_on_hand, reorder_level, avg_unit_cost, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,NOW())
       ON CONFLICT (organization_id, warehouse_id, item_id)
       DO UPDATE SET quantity_on_hand = $4, avg_unit_cost = $6, reorder_level = COALESCE($7, inventory_stock.reorder_level), updated_at = NOW()`,
      [orgId, warehouseId, itemId, newQty, Number(reorderLevel ?? 5), newAvgCost, reorderLevel != null ? Number(reorderLevel) : null]
    );

    if (type === "TRANSFER" && targetWarehouseId) {
      const { rows: tEx } = await pool.query(
        `SELECT quantity_on_hand, avg_unit_cost FROM inventory_stock
         WHERE organization_id = $1 AND warehouse_id = $2 AND item_id = $3 LIMIT 1`,
        [orgId, targetWarehouseId, itemId]
      );
      const tCurQty = tEx.length ? Number(tEx[0].quantity_on_hand) : 0;
      const tCurCost = tEx.length ? Number(tEx[0].avg_unit_cost) : curCost;
      const tNewQty = tCurQty + qty;
      const tNewCost = tNewQty > 0 ? ((tCurQty * tCurCost) + (qty * curCost)) / tNewQty : curCost;
      await pool.query(
        `INSERT INTO inventory_stock (organization_id, warehouse_id, item_id, quantity_on_hand, avg_unit_cost, updated_at)
         VALUES ($1,$2,$3,$4,$5,NOW())
         ON CONFLICT (organization_id, warehouse_id, item_id)
         DO UPDATE SET quantity_on_hand = $4, avg_unit_cost = $5, updated_at = NOW()`,
        [orgId, targetWarehouseId, itemId, tNewQty, tNewCost]
      );
    }

    const effectiveCost = type === "IN" ? cost : curCost;
    const totalCost = Math.round(qty * effectiveCost * 100) / 100;

    const { rows: movRows } = await pool.query(
      `INSERT INTO stock_movements (
        organization_id, warehouse_id, target_warehouse_id, item_id, movement_type,
        quantity, unit_cost, total_cost, reference_number, notes, created_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      RETURNING id, movement_type AS "movementType", quantity, total_cost AS "totalCost"`,
      [
        orgId,
        warehouseId,
        targetWarehouseId || null,
        itemId,
        type,
        qty,
        effectiveCost,
        totalCost,
        referenceNumber || null,
        notes || null,
        req.auth?.userId || null,
      ]
    );

    return res.status(201).json(movRows[0]);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to record stock movement" });
  }
});

export default router;
