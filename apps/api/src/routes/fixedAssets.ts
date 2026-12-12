import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import { getActiveBranchId } from "../lib/branchScope";

const router: IRouter = Router();

let faReady = false;
async function ensureFixedAssetTables() {
  if (faReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS fixed_assets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      branch_id UUID,
      asset_code TEXT NOT NULL,
      name_en TEXT NOT NULL,
      name_ar TEXT,
      category TEXT NOT NULL DEFAULT 'EQUIPMENT',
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
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_fixed_assets_org ON fixed_assets(organization_id);
    CREATE TABLE IF NOT EXISTS asset_depreciation_entries (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      asset_id UUID NOT NULL REFERENCES fixed_assets(id) ON DELETE CASCADE,
      period_label TEXT NOT NULL,
      depreciation_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      amount NUMERIC(18, 2) NOT NULL,
      journal_entry_id UUID,
      created_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_asset_dep_org ON asset_depreciation_entries(organization_id, asset_id);
  `);
  faReady = true;
}

function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

router.get("/organizations/:organizationId/fixed-assets", async (req: any, res) => {
  try {
    await ensureFixedAssetTables();
    const orgId = req.params.organizationId;
    const { rows } = await pool.query(
      `SELECT id, asset_code AS "assetCode", name_en AS "nameEn", name_ar AS "nameAr",
              category, purchase_date AS "purchaseDate", purchase_cost AS "purchaseCost",
              salvage_value AS "salvageValue", useful_life_months AS "usefulLifeMonths",
              depreciation_method AS "depreciationMethod",
              accumulated_depreciation AS "accumulatedDepreciation",
              net_book_value AS "netBookValue", status, notes, created_at AS "createdAt"
       FROM fixed_assets
       WHERE organization_id = $1
       ORDER BY created_at DESC`,
      [orgId]
    );
    const enriched = rows.map((a: any) => {
      const depreciable = Math.max(0, Number(a.purchaseCost) - Number(a.salvageValue));
      const months = Math.max(1, Number(a.usefulLifeMonths || 60));
      const monthlyDepreciation = round2(depreciable / months);
      return { ...a, monthlyDepreciation };
    });
    return res.json(enriched);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load fixed assets" });
  }
});

router.get("/organizations/:organizationId/fixed-assets/:id/entries", async (req: any, res) => {
  try {
    await ensureFixedAssetTables();
    const { organizationId: orgId, id } = req.params;
    const { rows } = await pool.query(
      `SELECT id, period_label AS "periodLabel", depreciation_date AS "depreciationDate",
              amount, journal_entry_id AS "journalEntryId", created_at AS "createdAt"
       FROM asset_depreciation_entries
       WHERE organization_id = $1 AND asset_id = $2
       ORDER BY depreciation_date DESC`,
      [orgId, id]
    );
    return res.json(rows);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load depreciation entries" });
  }
});

router.post("/organizations/:organizationId/fixed-assets", async (req: any, res) => {
  try {
    await ensureFixedAssetTables();
    const orgId = req.params.organizationId;
    const branchId = await getActiveBranchId(req, res, orgId);
    const { nameEn, nameAr, category, purchaseDate, purchaseCost, salvageValue, usefulLifeMonths, notes } = req.body || {};
    if (!String(nameEn || "").trim()) return res.status(400).json({ error: "Asset name is required" });
    const cost = Number(purchaseCost || 0);
    const salvage = Math.max(0, Number(salvageValue || 0));
    const months = Math.max(1, parseInt(String(usefulLifeMonths || 60), 10));
    if (cost <= 0) return res.status(400).json({ error: "Purchase cost must be greater than zero" });
    if (salvage >= cost) return res.status(400).json({ error: "Salvage value must be less than purchase cost" });

    const { rows: cnt } = await pool.query(
      `SELECT COUNT(*)::int AS c FROM fixed_assets WHERE organization_id = $1`,
      [orgId]
    );
    const assetCode = `AST-${String((cnt[0]?.c || 0) + 1).padStart(4, "0")}`;

    const { rows } = await pool.query(
      `INSERT INTO fixed_assets (
        organization_id, branch_id, asset_code, name_en, name_ar, category,
        purchase_date, purchase_cost, salvage_value, useful_life_months,
        depreciation_method, accumulated_depreciation, net_book_value, status, notes
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'STRAIGHT_LINE',0,$8,'ACTIVE',$11)
      RETURNING id, asset_code AS "assetCode", name_en AS "nameEn", net_book_value AS "netBookValue"`,
      [
        orgId,
        branchId || null,
        assetCode,
        String(nameEn).trim(),
        nameAr || null,
        String(category || "EQUIPMENT").toUpperCase(),
        purchaseDate ? new Date(purchaseDate) : new Date(),
        cost.toFixed(2),
        salvage.toFixed(2),
        months,
        notes || null,
      ]
    );
    return res.status(201).json(rows[0]);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to register fixed asset" });
  }
});

// 1-Click Post Monthly Depreciation (creates balanced Journal Entry: Dr Depreciation Expense / Cr Accumulated Depreciation)
router.post("/organizations/:organizationId/fixed-assets/:id/post-depreciation", async (req: any, res) => {
  try {
    await ensureFixedAssetTables();
    const { organizationId: orgId, id } = req.params;
    const { rows: assetRows } = await pool.query(
      `SELECT * FROM fixed_assets WHERE organization_id = $1 AND id = $2 LIMIT 1`,
      [orgId, id]
    );
    if (!assetRows.length) return res.status(404).json({ error: "Fixed asset not found" });
    const asset = assetRows[0];

    const purchaseCost = Number(asset.purchase_cost);
    const salvage = Number(asset.salvage_value);
    const accum = Number(asset.accumulated_depreciation);
    const remaining = round2(Math.max(0, purchaseCost - salvage - accum));
    if (remaining <= 0) {
      return res.status(400).json({ error: "Asset is already fully depreciated" });
    }

    const monthly = round2((purchaseCost - salvage) / Math.max(1, Number(asset.useful_life_months || 60)));
    const depAmount = Math.min(monthly, remaining);
    const newAccum = round2(accum + depAmount);
    const newNbv = round2(purchaseCost - newAccum);
    const newStatus = newNbv <= salvage ? "FULLY_DEPRECIATED" : "ACTIVE";
    const periodLabel = String(req.body?.periodLabel || new Date().toISOString().slice(0, 7));

    // Try to post balanced Journal Entry if Chart of Accounts has Expense & Asset accounts
    let journalEntryId: string | null = null;
    try {
      const { rows: expAcc } = await pool.query(
        `SELECT id FROM chart_of_accounts WHERE organization_id = $1 AND type = 'EXPENSE' ORDER BY code ASC LIMIT 1`,
        [orgId]
      );
      const { rows: assetAcc } = await pool.query(
        `SELECT id FROM chart_of_accounts WHERE organization_id = $1 AND type = 'ASSET' ORDER BY code DESC LIMIT 1`,
        [orgId]
      );
      if (expAcc.length && assetAcc.length) {
        const { rows: jeCnt } = await pool.query(
          `SELECT COUNT(*)::int AS c FROM journal_entries WHERE organization_id = $1`,
          [orgId]
        );
        const jeNum = `JE-DEP-${String((jeCnt[0]?.c || 0) + 1).padStart(4, "0")}`;
        const { rows: jeRows } = await pool.query(
          `INSERT INTO journal_entries (
            organization_id, branch_id, entry_number, entry_date, posting_date,
            description, reference_number, status, total_debit, total_credit
          ) VALUES ($1,$2,$3,NOW(),NOW(),$4,$5,'POSTED',$6,$6)
          RETURNING id`,
          [
            orgId,
            asset.branch_id || null,
            jeNum,
            `Monthly Depreciation — ${asset.asset_code} ${asset.name_en} (${periodLabel})`,
            asset.asset_code,
            depAmount.toFixed(2),
          ]
        );
        journalEntryId = jeRows[0].id;
        await pool.query(
          `INSERT INTO journal_entry_lines (journal_entry_id, account_id, description, debit, credit)
           VALUES ($1,$2,$3,$4,0), ($1,$5,$6,0,$4)`,
          [
            journalEntryId,
            expAcc[0].id,
            `Depreciation Expense — ${asset.name_en}`,
            depAmount.toFixed(2),
            assetAcc[0].id,
            `Accumulated Depreciation — ${asset.name_en}`,
          ]
        );
      }
    } catch {
      // Non-fatal: still record depreciation entry even if custom JE schema differs
    }

    const { rows: depRows } = await pool.query(
      `INSERT INTO asset_depreciation_entries (organization_id, asset_id, period_label, depreciation_date, amount, journal_entry_id, created_by)
       VALUES ($1,$2,$3,NOW(),$4,$5,$6)
       RETURNING id, period_label AS "periodLabel", amount, journal_entry_id AS "journalEntryId"`,
      [orgId, id, periodLabel, depAmount.toFixed(2), journalEntryId, req.auth?.userId || null]
    );

    await pool.query(
      `UPDATE fixed_assets
       SET accumulated_depreciation = $1, net_book_value = $2, status = $3, updated_at = NOW()
       WHERE id = $4`,
      [newAccum.toFixed(2), newNbv.toFixed(2), newStatus, id]
    );

    return res.status(201).json({
      entry: depRows[0],
      accumulatedDepreciation: newAccum,
      netBookValue: newNbv,
      status: newStatus,
      journalEntryId,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to post depreciation" });
  }
});

router.delete("/organizations/:organizationId/fixed-assets/:id", async (req: any, res) => {
  try {
    await ensureFixedAssetTables();
    const { organizationId: orgId, id } = req.params;
    const { rowCount } = await pool.query(
      `DELETE FROM fixed_assets WHERE organization_id = $1 AND id = $2`,
      [orgId, id]
    );
    if (!rowCount) return res.status(404).json({ error: "Fixed asset not found" });
    return res.status(204).send();
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to delete fixed asset" });
  }
});

export default router;
