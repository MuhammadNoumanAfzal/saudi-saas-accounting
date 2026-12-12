import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import { getActiveBranchId } from "../lib/branchScope";

const router: IRouter = Router();

let ccReady = false;
async function ensureCostCenterTables() {
  if (ccReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS cost_centers (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      branch_id UUID,
      code TEXT NOT NULL,
      name_en TEXT NOT NULL,
      name_ar TEXT,
      type TEXT NOT NULL DEFAULT 'PROJECT',
      budget NUMERIC(18, 2) NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      description TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_cost_centers_org ON cost_centers(organization_id);
    ALTER TABLE invoices ADD COLUMN IF NOT EXISTS cost_center_id UUID REFERENCES cost_centers(id) ON DELETE SET NULL;
    ALTER TABLE purchase_bills ADD COLUMN IF NOT EXISTS cost_center_id UUID REFERENCES cost_centers(id) ON DELETE SET NULL;
    ALTER TABLE expenses ADD COLUMN IF NOT EXISTS cost_center_id UUID REFERENCES cost_centers(id) ON DELETE SET NULL;
    ALTER TABLE journal_entry_lines ADD COLUMN IF NOT EXISTS cost_center_id UUID REFERENCES cost_centers(id) ON DELETE SET NULL;
    CREATE TABLE IF NOT EXISTS cost_center_allocations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      cost_center_id UUID NOT NULL REFERENCES cost_centers(id) ON DELETE CASCADE,
      entry_type TEXT NOT NULL,
      amount NUMERIC(18, 2) NOT NULL,
      entry_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      reference TEXT,
      notes TEXT,
      created_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_cc_alloc_org ON cost_center_allocations(organization_id, cost_center_id);
  `);
  ccReady = true;
}

// ============================================================================
// COST CENTERS CRUD
// ============================================================================
router.get("/organizations/:organizationId/cost-centers", async (req: any, res) => {
  try {
    await ensureCostCenterTables();
    const orgId = req.params.organizationId;
    const { rows } = await pool.query(
      `SELECT id, code, name_en AS "nameEn", name_ar AS "nameAr", type,
              budget, status, description, created_at AS "createdAt"
       FROM cost_centers
       WHERE organization_id = $1
       ORDER BY created_at DESC`,
      [orgId]
    );
    return res.json(rows);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load cost centers" });
  }
});

router.post("/organizations/:organizationId/cost-centers", async (req: any, res) => {
  try {
    await ensureCostCenterTables();
    const orgId = req.params.organizationId;
    const branchId = await getActiveBranchId(req, res, orgId);
    const { nameEn, nameAr, type, budget, status, description } = req.body || {};
    if (!String(nameEn || "").trim()) {
      return res.status(400).json({ error: "Cost center name is required" });
    }
    const ccType = ["PROJECT", "DEPARTMENT", "BRANCH"].includes(String(type || "").toUpperCase())
      ? String(type).toUpperCase()
      : "PROJECT";
    const ccStatus = ["ACTIVE", "COMPLETED", "ARCHIVED"].includes(String(status || "").toUpperCase())
      ? String(status).toUpperCase()
      : "ACTIVE";

    const { rows: cnt } = await pool.query(
      `SELECT COUNT(*)::int AS c FROM cost_centers WHERE organization_id = $1`,
      [orgId]
    );
    const prefix = ccType === "PROJECT" ? "PRJ" : ccType === "DEPARTMENT" ? "DEP" : "BRN";
    const code = `${prefix}-${String((cnt[0]?.c || 0) + 1).padStart(3, "0")}`;

    const { rows } = await pool.query(
      `INSERT INTO cost_centers (organization_id, branch_id, code, name_en, name_ar, type, budget, status, description)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING id, code, name_en AS "nameEn", name_ar AS "nameAr", type, budget, status, description`,
      [orgId, branchId || null, code, String(nameEn).trim(), nameAr || null, ccType, Number(budget || 0), ccStatus, description || null]
    );
    return res.status(201).json(rows[0]);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to create cost center" });
  }
});

router.patch("/organizations/:organizationId/cost-centers/:id/status", async (req: any, res) => {
  try {
    await ensureCostCenterTables();
    const { organizationId: orgId, id } = req.params;
    const status = String(req.body?.status || "").toUpperCase();
    if (!["ACTIVE", "COMPLETED", "ARCHIVED"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }
    const { rows } = await pool.query(
      `UPDATE cost_centers SET status = $1, updated_at = NOW() WHERE organization_id = $2 AND id = $3 RETURNING id, status`,
      [status, orgId, id]
    );
    if (!rows.length) return res.status(404).json({ error: "Cost center not found" });
    return res.json(rows[0]);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update status" });
  }
});

router.delete("/organizations/:organizationId/cost-centers/:id", async (req: any, res) => {
  try {
    await ensureCostCenterTables();
    const { organizationId: orgId, id } = req.params;
    const { rowCount } = await pool.query(
      `DELETE FROM cost_centers WHERE organization_id = $1 AND id = $2`,
      [orgId, id]
    );
    if (!rowCount) return res.status(404).json({ error: "Cost center not found" });
    return res.status(204).send();
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to delete cost center" });
  }
});

// Log direct allocation (Revenue / Direct Cost / Expense) to a Cost Center
router.post("/organizations/:organizationId/cost-centers/:id/allocations", async (req: any, res) => {
  try {
    await ensureCostCenterTables();
    const { organizationId: orgId, id } = req.params;
    const { entryType, amount, entryDate, reference, notes } = req.body || {};
    const type = String(entryType || "").toUpperCase();
    if (!["REVENUE", "DIRECT_COST", "EXPENSE"].includes(type)) {
      return res.status(400).json({ error: "Entry type must be REVENUE, DIRECT_COST, or EXPENSE" });
    }
    const amt = Number(amount || 0);
    if (amt <= 0) return res.status(400).json({ error: "Amount must be greater than zero" });

    const { rows } = await pool.query(
      `INSERT INTO cost_center_allocations (organization_id, cost_center_id, entry_type, amount, entry_date, reference, notes, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING id, entry_type AS "entryType", amount, entry_date AS "entryDate", reference, notes`,
      [orgId, id, type, amt.toFixed(2), entryDate ? new Date(entryDate) : new Date(), reference || null, notes || null, req.auth?.userId || null]
    );
    return res.status(201).json(rows[0]);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to record allocation" });
  }
});

// ============================================================================
// PROJECT PROFITABILITY REPORT
// ============================================================================
router.get("/organizations/:organizationId/reports/project-profitability", async (req: any, res) => {
  try {
    await ensureCostCenterTables();
    const orgId = req.params.organizationId;
    const { rows } = await pool.query(
      `SELECT cc.id, cc.code, cc.name_en AS "nameEn", cc.name_ar AS "nameAr", cc.type, cc.budget, cc.status,
              (
                COALESCE((SELECT SUM(subtotal) FROM invoices WHERE organization_id = $1 AND cost_center_id = cc.id AND status != 'CANCELLED'), 0) +
                COALESCE((SELECT SUM(amount) FROM cost_center_allocations WHERE organization_id = $1 AND cost_center_id = cc.id AND entry_type = 'REVENUE'), 0)
              )::numeric(18,2) AS revenue,
              (
                COALESCE((SELECT SUM(subtotal) FROM purchase_bills WHERE organization_id = $1 AND cost_center_id = cc.id AND status != 'CANCELLED'), 0) +
                COALESCE((SELECT SUM(amount) FROM cost_center_allocations WHERE organization_id = $1 AND cost_center_id = cc.id AND entry_type = 'DIRECT_COST'), 0)
              )::numeric(18,2) AS "directCosts",
              (
                COALESCE((SELECT SUM(subtotal) FROM expenses WHERE organization_id = $1 AND cost_center_id = cc.id), 0) +
                COALESCE((SELECT SUM(amount) FROM cost_center_allocations WHERE organization_id = $1 AND cost_center_id = cc.id AND entry_type = 'EXPENSE'), 0)
              )::numeric(18,2) AS expenses
       FROM cost_centers cc
       WHERE cc.organization_id = $1
       ORDER BY cc.created_at DESC`,
      [orgId]
    );

    const items = rows.map((r: any) => {
      const revenue = Number(r.revenue || 0);
      const directCosts = Number(r.directCosts || 0);
      const expenses = Number(r.expenses || 0);
      const totalCost = directCosts + expenses;
      const netProfit = revenue - totalCost;
      const marginPct = revenue > 0 ? Math.round((netProfit / revenue) * 1000) / 10 : 0;
      const budget = Number(r.budget || 0);
      const budgetUsedPct = budget > 0 ? Math.round((totalCost / budget) * 1000) / 10 : 0;
      return {
        ...r,
        revenue,
        directCosts,
        expenses,
        totalCost,
        netProfit,
        marginPct,
        budget,
        budgetUsedPct,
      };
    });

    return res.json(items);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to generate project profitability report" });
  }
});

export default router;
