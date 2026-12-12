import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import { getActiveBranchId } from "../lib/branchScope";
import { writeAuditLog } from "../lib/audit";

const router: IRouter = Router();

let tablesEnsured = false;
async function ensureTables() {
  if (tablesEnsured) return;
  await pool.query(`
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
    CREATE TABLE IF NOT EXISTS delivery_note_items (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      delivery_note_id UUID NOT NULL REFERENCES delivery_notes(id) ON DELETE CASCADE,
      item_id UUID,
      description TEXT NOT NULL,
      quantity NUMERIC(18, 4) NOT NULL DEFAULT 1,
      unit TEXT DEFAULT 'PCS',
      sort_order INT NOT NULL DEFAULT 0
    );
  `);
  tablesEnsured = true;
}

async function nextSequence(table: "purchase_orders" | "delivery_notes", col: "po_number" | "dn_number", prefix: string, orgId: string) {
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS cnt FROM ${table} WHERE organization_id = $1`,
    [orgId]
  );
  const next = (rows[0]?.cnt || 0) + 1;
  return `${prefix}-${String(next).padStart(5, "0")}`;
}

function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

// ============================================================================
// PURCHASE ORDERS (/api/organizations/:organizationId/purchase-orders)
// ============================================================================

router.get("/organizations/:organizationId/purchase-orders", async (req: any, res) => {
  try {
    await ensureTables();
    const orgId = req.params.organizationId;
    const { rows } = await pool.query(
      `SELECT id, organization_id AS "organizationId", branch_id AS "branchId",
              po_number AS "poNumber", supplier_id AS "supplierId", supplier_name AS "supplierName",
              issue_date AS "issueDate", expected_delivery_date AS "expectedDeliveryDate",
              status, subtotal, tax_total AS "taxTotal", total_amount AS "totalAmount",
              notes, converted_bill_id AS "convertedBillId", created_at AS "createdAt"
       FROM purchase_orders
       WHERE organization_id = $1
       ORDER BY created_at DESC`,
      [orgId]
    );
    return res.json(rows);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load purchase orders" });
  }
});

router.get("/organizations/:organizationId/purchase-orders/:id", async (req: any, res) => {
  try {
    await ensureTables();
    const { organizationId: orgId, id } = req.params;
    const { rows } = await pool.query(
      `SELECT id, organization_id AS "organizationId", branch_id AS "branchId",
              po_number AS "poNumber", supplier_id AS "supplierId", supplier_name AS "supplierName",
              issue_date AS "issueDate", expected_delivery_date AS "expectedDeliveryDate",
              status, subtotal, tax_total AS "taxTotal", total_amount AS "totalAmount",
              notes, converted_bill_id AS "convertedBillId", created_at AS "createdAt"
       FROM purchase_orders WHERE organization_id = $1 AND id = $2 LIMIT 1`,
      [orgId, id]
    );
    if (!rows.length) return res.status(404).json({ error: "Purchase order not found" });
    const { rows: items } = await pool.query(
      `SELECT id, item_id AS "itemId", description, quantity, unit_price AS "unitPrice",
              tax_rate AS "taxRate", line_subtotal AS "lineSubtotal", tax_amount AS "taxAmount",
              line_total AS "lineTotal"
       FROM purchase_order_items WHERE purchase_order_id = $1 ORDER BY sort_order ASC`,
      [id]
    );
    return res.json({ ...rows[0], items });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load purchase order" });
  }
});

router.post("/organizations/:organizationId/purchase-orders", async (req: any, res) => {
  try {
    await ensureTables();
    const orgId = req.params.organizationId;
    const branchId = await getActiveBranchId(req, res, orgId);
    const { supplierId, issueDate, expectedDeliveryDate, notes, items = [] } = req.body || {};

    if (!supplierId) return res.status(400).json({ error: "Supplier is required" });
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "At least one line item is required" });
    }

    const { rows: supRows } = await pool.query(
      `SELECT id, display_name AS "displayName" FROM business_parties WHERE organization_id = $1 AND id = $2 LIMIT 1`,
      [orgId, supplierId]
    );
    if (!supRows.length) return res.status(404).json({ error: "Supplier not found" });
    const supplierName = supRows[0].displayName;

    let subtotal = 0;
    let taxTotal = 0;
    const computedItems = items.map((it: any, idx: number) => {
      const qty = Math.max(0.0001, Number(it.quantity || 1));
      const price = Math.max(0, Number(it.unitPrice || 0));
      const rate = Math.max(0, Number(it.taxRate ?? 15));
      const lineSub = round2(qty * price);
      const lineTax = round2(lineSub * (rate / 100));
      const lineTot = round2(lineSub + lineTax);
      subtotal = round2(subtotal + lineSub);
      taxTotal = round2(taxTotal + lineTax);
      return {
        itemId: it.itemId || null,
        description: String(it.description || "Item").trim(),
        quantity: qty,
        unitPrice: price,
        taxRate: rate,
        lineSubtotal: lineSub,
        taxAmount: lineTax,
        lineTotal: lineTot,
        sortOrder: idx,
      };
    });
    const totalAmount = round2(subtotal + taxTotal);
    const poNumber = await nextSequence("purchase_orders", "po_number", "PO", orgId);

    const { rows: created } = await pool.query(
      `INSERT INTO purchase_orders (
        organization_id, branch_id, po_number, supplier_id, supplier_name,
        issue_date, expected_delivery_date, status, subtotal, tax_total, total_amount, notes, created_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,'DRAFT',$8,$9,$10,$11,$12)
      RETURNING id, po_number AS "poNumber", supplier_id AS "supplierId", supplier_name AS "supplierName",
                issue_date AS "issueDate", expected_delivery_date AS "expectedDeliveryDate",
                status, subtotal, tax_total AS "taxTotal", total_amount AS "totalAmount", notes`,
      [
        orgId,
        branchId || null,
        poNumber,
        supplierId,
        supplierName,
        issueDate ? new Date(issueDate) : new Date(),
        expectedDeliveryDate ? new Date(expectedDeliveryDate) : null,
        subtotal.toFixed(2),
        taxTotal.toFixed(2),
        totalAmount.toFixed(2),
        notes || null,
        req.auth?.userId || null,
      ]
    );

    const po = created[0];
    for (const item of computedItems) {
      await pool.query(
        `INSERT INTO purchase_order_items (
          purchase_order_id, item_id, description, quantity, unit_price, tax_rate,
          line_subtotal, tax_amount, line_total, sort_order
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          po.id,
          item.itemId,
          item.description,
          item.quantity,
          item.unitPrice.toFixed(2),
          item.taxRate.toFixed(2),
          item.lineSubtotal.toFixed(2),
          item.taxAmount.toFixed(2),
          item.lineTotal.toFixed(2),
          item.sortOrder,
        ]
      );
    }

    await writeAuditLog({
      organizationId: orgId,
      actorUserId: req.auth?.userId || "system",
      action: "purchase_order.created",
      entityType: "purchase_order",
      entityId: po.id,
      afterJson: po,
    }).catch(() => {});

    return res.status(201).json({ ...po, items: computedItems });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to create purchase order" });
  }
});

router.patch("/organizations/:organizationId/purchase-orders/:id/status", async (req: any, res) => {
  try {
    await ensureTables();
    const { organizationId: orgId, id } = req.params;
    const status = String(req.body?.status || "").toUpperCase();
    if (!["DRAFT", "SENT", "APPROVED", "CONVERTED", "CANCELLED"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }
    const { rows } = await pool.query(
      `UPDATE purchase_orders SET status = $1, updated_at = NOW()
       WHERE organization_id = $2 AND id = $3
       RETURNING id, po_number AS "poNumber", status`,
      [status, orgId, id]
    );
    if (!rows.length) return res.status(404).json({ error: "Purchase order not found" });
    return res.json(rows[0]);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update status" });
  }
});

router.post("/organizations/:organizationId/purchase-orders/:id/convert-to-bill", async (req: any, res) => {
  try {
    await ensureTables();
    const { organizationId: orgId, id } = req.params;
    const { rows: poRows } = await pool.query(
      `SELECT * FROM purchase_orders WHERE organization_id = $1 AND id = $2 LIMIT 1`,
      [orgId, id]
    );
    if (!poRows.length) return res.status(404).json({ error: "Purchase order not found" });
    const po = poRows[0];
    if (po.converted_bill_id) {
      return res.json({ billId: po.converted_bill_id, alreadyConverted: true });
    }

    const { rows: poItems } = await pool.query(
      `SELECT * FROM purchase_order_items WHERE purchase_order_id = $1 ORDER BY sort_order ASC`,
      [id]
    );

    const { rows: billCountRows } = await pool.query(
      `SELECT COUNT(*)::int AS cnt FROM purchase_bills WHERE organization_id = $1`,
      [orgId]
    );
    const billNumber = `BILL-${String((billCountRows[0]?.cnt || 0) + 1).padStart(5, "0")}`;

    const { rows: billRows } = await pool.query(
      `INSERT INTO purchase_bills (
        organization_id, branch_id, bill_number, supplier_id, supplier_name,
        bill_date, due_date, currency, subtotal, discount_amount, tax_amount, total_amount, status, notes
      ) VALUES ($1,$2,$3,$4,$5,NOW(),NOW() + INTERVAL '30 days','SAR',$6,0,$7,$8,'DRAFT',$9)
      RETURNING id, bill_number AS "billNumber"`,
      [
        orgId,
        po.branch_id || null,
        billNumber,
        po.supplier_id,
        po.supplier_name,
        po.subtotal,
        po.tax_total,
        po.total_amount,
        `Converted from ${po.po_number}${po.notes ? ` — ${po.notes}` : ""}`,
      ]
    );
    const bill = billRows[0];

    for (let idx = 0; idx < poItems.length; idx++) {
      const it = poItems[idx];
      await pool.query(
        `INSERT INTO purchase_bill_items (
          bill_id, catalog_item_id, description, quantity, unit_price, discount_amount,
          tax_category, tax_rate, tax_amount, line_total, sort_order
        ) VALUES ($1,$2,$3,$4,$5,0,'STANDARD',$6,$7,$8,$9)`,
        [
          bill.id,
          it.item_id || null,
          it.description,
          it.quantity,
          it.unit_price,
          it.tax_rate,
          it.tax_amount,
          it.line_total,
          idx,
        ]
      );
    }

    await pool.query(
      `UPDATE purchase_orders SET status = 'CONVERTED', converted_bill_id = $1, updated_at = NOW() WHERE id = $2`,
      [bill.id, id]
    );

    return res.status(201).json({ billId: bill.id, billNumber: bill.billNumber });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to convert PO to bill" });
  }
});

router.delete("/organizations/:organizationId/purchase-orders/:id", async (req: any, res) => {
  try {
    await ensureTables();
    const { organizationId: orgId, id } = req.params;
    const { rowCount } = await pool.query(
      `DELETE FROM purchase_orders WHERE organization_id = $1 AND id = $2`,
      [orgId, id]
    );
    if (!rowCount) return res.status(404).json({ error: "Purchase order not found" });
    return res.status(204).send();
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to delete purchase order" });
  }
});

// ============================================================================
// DELIVERY NOTES (/api/organizations/:organizationId/delivery-notes)
// ============================================================================

router.get("/organizations/:organizationId/delivery-notes", async (req: any, res) => {
  try {
    await ensureTables();
    const orgId = req.params.organizationId;
    const { rows } = await pool.query(
      `SELECT id, organization_id AS "organizationId", branch_id AS "branchId",
              dn_number AS "dnNumber", customer_id AS "customerId", customer_name AS "customerName",
              source_invoice_id AS "sourceInvoiceId", source_quotation_id AS "sourceQuotationId",
              source_reference AS "sourceReference", delivery_date AS "deliveryDate",
              delivery_address AS "deliveryAddress", driver_name AS "driverName",
              vehicle_number AS "vehicleNumber", receiver_name AS "receiverName",
              status, notes, created_at AS "createdAt"
       FROM delivery_notes
       WHERE organization_id = $1
       ORDER BY created_at DESC`,
      [orgId]
    );
    return res.json(rows);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load delivery notes" });
  }
});

router.get("/organizations/:organizationId/delivery-notes/:id", async (req: any, res) => {
  try {
    await ensureTables();
    const { organizationId: orgId, id } = req.params;
    const { rows } = await pool.query(
      `SELECT id, organization_id AS "organizationId", branch_id AS "branchId",
              dn_number AS "dnNumber", customer_id AS "customerId", customer_name AS "customerName",
              source_invoice_id AS "sourceInvoiceId", source_quotation_id AS "sourceQuotationId",
              source_reference AS "sourceReference", delivery_date AS "deliveryDate",
              delivery_address AS "deliveryAddress", driver_name AS "driverName",
              vehicle_number AS "vehicleNumber", receiver_name AS "receiverName",
              status, notes, created_at AS "createdAt"
       FROM delivery_notes WHERE organization_id = $1 AND id = $2 LIMIT 1`,
      [orgId, id]
    );
    if (!rows.length) return res.status(404).json({ error: "Delivery note not found" });
    const { rows: items } = await pool.query(
      `SELECT id, item_id AS "itemId", description, quantity, unit
       FROM delivery_note_items WHERE delivery_note_id = $1 ORDER BY sort_order ASC`,
      [id]
    );
    return res.json({ ...rows[0], items });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load delivery note" });
  }
});

router.post("/organizations/:organizationId/delivery-notes", async (req: any, res) => {
  try {
    await ensureTables();
    const orgId = req.params.organizationId;
    const branchId = await getActiveBranchId(req, res, orgId);
    const {
      customerId,
      sourceInvoiceId,
      sourceQuotationId,
      sourceReference,
      deliveryDate,
      deliveryAddress,
      driverName,
      vehicleNumber,
      receiverName,
      notes,
      items = [],
    } = req.body || {};

    if (!customerId) return res.status(400).json({ error: "Customer is required" });
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "At least one delivery item is required" });
    }

    const { rows: custRows } = await pool.query(
      `SELECT id, display_name AS "displayName", city FROM business_parties WHERE organization_id = $1 AND id = $2 LIMIT 1`,
      [orgId, customerId]
    );
    if (!custRows.length) return res.status(404).json({ error: "Customer not found" });
    const customerName = custRows[0].displayName;
    const dnNumber = await nextSequence("delivery_notes", "dn_number", "DN", orgId);

    const { rows: created } = await pool.query(
      `INSERT INTO delivery_notes (
        organization_id, branch_id, dn_number, customer_id, customer_name,
        source_invoice_id, source_quotation_id, source_reference,
        delivery_date, delivery_address, driver_name, vehicle_number, receiver_name, status, notes, created_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'DRAFT',$14,$15)
      RETURNING id, dn_number AS "dnNumber", customer_id AS "customerId", customer_name AS "customerName",
                source_reference AS "sourceReference", delivery_date AS "deliveryDate",
                delivery_address AS "deliveryAddress", driver_name AS "driverName",
                vehicle_number AS "vehicleNumber", receiver_name AS "receiverName", status, notes`,
      [
        orgId,
        branchId || null,
        dnNumber,
        customerId,
        customerName,
        sourceInvoiceId || null,
        sourceQuotationId || null,
        sourceReference || null,
        deliveryDate ? new Date(deliveryDate) : new Date(),
        deliveryAddress || custRows[0].city || null,
        driverName || null,
        vehicleNumber || null,
        receiverName || null,
        notes || null,
        req.auth?.userId || null,
      ]
    );

    const dn = created[0];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      await pool.query(
        `INSERT INTO delivery_note_items (delivery_note_id, item_id, description, quantity, unit, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [dn.id, it.itemId || null, String(it.description || "Item").trim(), Number(it.quantity || 1), it.unit || "PCS", i]
      );
    }

    return res.status(201).json({ ...dn, items });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to create delivery note" });
  }
});

router.post("/organizations/:organizationId/delivery-notes/from-invoice/:invoiceId", async (req: any, res) => {
  try {
    await ensureTables();
    const { organizationId: orgId, invoiceId } = req.params;
    const { rows: invRows } = await pool.query(
      `SELECT * FROM invoices WHERE organization_id = $1 AND id = $2 LIMIT 1`,
      [orgId, invoiceId]
    );
    if (!invRows.length) return res.status(404).json({ error: "Invoice not found" });
    const inv = invRows[0];

    const { rows: invItems } = await pool.query(
      `SELECT * FROM invoice_items WHERE invoice_id = $1`,
      [invoiceId]
    );
    const dnNumber = await nextSequence("delivery_notes", "dn_number", "DN", orgId);

    const { rows: created } = await pool.query(
      `INSERT INTO delivery_notes (
        organization_id, branch_id, dn_number, customer_id, customer_name,
        source_invoice_id, source_reference, delivery_date, status, notes, created_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,NOW(),'DRAFT',$8,$9)
      RETURNING id, dn_number AS "dnNumber"`,
      [
        orgId,
        inv.branch_id || null,
        dnNumber,
        inv.customer_id,
        inv.customer_name,
        inv.id,
        inv.invoice_number,
        `Generated from ${inv.invoice_number}`,
        req.auth?.userId || null,
      ]
    );
    const dn = created[0];
    for (let i = 0; i < invItems.length; i++) {
      const it = invItems[i];
      await pool.query(
        `INSERT INTO delivery_note_items (delivery_note_id, item_id, description, quantity, unit, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [dn.id, it.item_id || null, it.description, it.quantity, "PCS", i]
      );
    }
    return res.status(201).json(dn);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to generate delivery note" });
  }
});

router.patch("/organizations/:organizationId/delivery-notes/:id/status", async (req: any, res) => {
  try {
    await ensureTables();
    const { organizationId: orgId, id } = req.params;
    const status = String(req.body?.status || "").toUpperCase();
    if (!["DRAFT", "DISPATCHED", "DELIVERED"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }
    const { rows } = await pool.query(
      `UPDATE delivery_notes SET status = $1, updated_at = NOW()
       WHERE organization_id = $2 AND id = $3
       RETURNING id, dn_number AS "dnNumber", status`,
      [status, orgId, id]
    );
    if (!rows.length) return res.status(404).json({ error: "Delivery note not found" });
    return res.json(rows[0]);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update status" });
  }
});

router.delete("/organizations/:organizationId/delivery-notes/:id", async (req: any, res) => {
  try {
    await ensureTables();
    const { organizationId: orgId, id } = req.params;
    const { rowCount } = await pool.query(
      `DELETE FROM delivery_notes WHERE organization_id = $1 AND id = $2`,
      [orgId, id]
    );
    if (!rowCount) return res.status(404).json({ error: "Delivery note not found" });
    return res.status(204).send();
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to delete delivery note" });
  }
});

export default router;
