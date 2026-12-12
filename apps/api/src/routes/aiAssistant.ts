import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";

const router: IRouter = Router();

async function safeQuery(sql: string, params: any[]) {
  try {
    const { rows } = await pool.query(sql, params);
    return rows;
  } catch {
    return [];
  }
}

router.post("/organizations/:organizationId/ai-assistant/chat", async (req: any, res) => {
  try {
    const orgId = req.params.organizationId;
    const message = String(req.body?.message || "").trim();
    if (!message) return res.status(400).json({ error: "Message is required" });

    const q = message.toLowerCase();

    // Fetch live organization snapshot in parallel
    const [invRows, billRows, expRows, stockRows, empRows, assetRows, ccRows] = await Promise.all([
      safeQuery(
        `SELECT COUNT(*)::int AS cnt,
                COALESCE(SUM(subtotal), 0)::numeric(18,2) AS rev,
                COALESCE(SUM(tax_amount), 0)::numeric(18,2) AS output_vat,
                COALESCE(SUM(CASE WHEN status NOT IN ('PAID','CANCELLED') THEN total_amount ELSE 0 END), 0)::numeric(18,2) AS unpaid
         FROM invoices WHERE organization_id = $1 AND status != 'CANCELLED'`,
        [orgId]
      ),
      safeQuery(
        `SELECT COUNT(*)::int AS cnt,
                COALESCE(SUM(subtotal), 0)::numeric(18,2) AS total,
                COALESCE(SUM(tax_amount), 0)::numeric(18,2) AS input_vat,
                COALESCE(SUM(CASE WHEN status NOT IN ('PAID','CANCELLED') THEN total_amount ELSE 0 END), 0)::numeric(18,2) AS unpaid
         FROM purchase_bills WHERE organization_id = $1 AND status != 'CANCELLED'`,
        [orgId]
      ),
      safeQuery(
        `SELECT COUNT(*)::int AS cnt,
                COALESCE(SUM(subtotal), 0)::numeric(18,2) AS total,
                COALESCE(SUM(tax_amount), 0)::numeric(18,2) AS input_vat
         FROM expenses WHERE organization_id = $1`,
        [orgId]
      ),
      safeQuery(
        `SELECT COUNT(*)::int AS skus,
                COALESCE(SUM(quantity_on_hand), 0)::numeric(18,0) AS units,
                COALESCE(SUM(CASE WHEN quantity_on_hand <= reorder_level THEN 1 ELSE 0 END), 0)::int AS low_stock,
                COALESCE(SUM(quantity_on_hand * avg_unit_cost), 0)::numeric(18,2) AS val
         FROM inventory_stock WHERE organization_id = $1`,
        [orgId]
      ),
      safeQuery(
        `SELECT COUNT(*)::int AS cnt,
                COALESCE(SUM(basic_salary + housing_allowance + transport_allowance), 0)::numeric(18,2) AS gross
         FROM employees WHERE organization_id = $1 AND status = 'ACTIVE'`,
        [orgId]
      ),
      safeQuery(
        `SELECT COUNT(*)::int AS cnt,
                COALESCE(SUM(net_book_value), 0)::numeric(18,2) AS nbv
         FROM fixed_assets WHERE organization_id = $1`,
        [orgId]
      ),
      safeQuery(
        `SELECT COUNT(*)::int AS cnt FROM cost_centers WHERE organization_id = $1`,
        [orgId]
      ),
    ]);

    const rev = Number(invRows[0]?.rev || 0);
    const invCount = Number(invRows[0]?.cnt || 0);
    const unpaidInv = Number(invRows[0]?.unpaid || 0);
    const outputVat = Number(invRows[0]?.output_vat || 0);

    const billTotal = Number(billRows[0]?.total || 0);
    const billCount = Number(billRows[0]?.cnt || 0);
    const unpaidBills = Number(billRows[0]?.unpaid || 0);
    const inputVat = Number(billRows[0]?.input_vat || 0) + Number(expRows[0]?.input_vat || 0);

    const expTotal = Number(expRows[0]?.total || 0);
    const totalExpenses = billTotal + expTotal;
    const netProfit = rev - totalExpenses;
    const netVat = outputVat - inputVat;

    const skus = Number(stockRows[0]?.skus || 0);
    const units = Number(stockRows[0]?.units || 0);
    const lowStock = Number(stockRows[0]?.low_stock || 0);
    const stockVal = Number(stockRows[0]?.val || 0);

    const empCount = Number(empRows[0]?.cnt || 0);
    const monthlyPayroll = Number(empRows[0]?.gross || 0);
    const assetCount = Number(assetRows[0]?.cnt || 0);
    const assetNbv = Number(assetRows[0]?.nbv || 0);
    const ccCount = Number(ccRows[0]?.cnt || 0);

    let reply = "";
    let actionLink: { label: string; href: string } | null = null;

    if (/vat|zatca|tax|ضريبة|زكاة/.test(q)) {
      reply =
        `Here is your live **ZATCA VAT Summary**:\n` +
        `• Output VAT (Sales): **SAR ${outputVat.toFixed(2)}**\n` +
        `• Input VAT (Purchases & Expenses): **SAR ${inputVat.toFixed(2)}**\n` +
        `• **Net VAT ${netVat >= 0 ? "Payable" : "Refundable"}: SAR ${Math.abs(netVat).toFixed(2)}**`;
      actionLink = { label: "Open ZATCA VAT Return", href: "/reports/zatca-vat-return" };
    } else if (/invoice|sale|revenue|income|فواتير|مبيعات|إيرادات|kamai/.test(q)) {
      reply =
        `Here is your live **Sales & Revenue Summary**:\n` +
        `• Total Invoices: **${invCount}**\n` +
        `• Total Revenue (excl. VAT): **SAR ${rev.toFixed(2)}**\n` +
        `• Unpaid Receivables: **SAR ${unpaidInv.toFixed(2)}**`;
      actionLink = { label: "View Sales Invoices", href: "/finance/invoices" };
    } else if (/bill|expense|cost|purchase|مصروف|مشتريات|kharcha/.test(q)) {
      reply =
        `Here is your live **Purchases & Expenses Summary**:\n` +
        `• Purchase Bills (${billCount}): **SAR ${billTotal.toFixed(2)}** (Unpaid: SAR ${unpaidBills.toFixed(2)})\n` +
        `• Direct Expenses: **SAR ${expTotal.toFixed(2)}**\n` +
        `• Total Operating Costs: **SAR ${totalExpenses.toFixed(2)}**`;
      actionLink = { label: "View Purchase Bills", href: "/finance/bills" };
    } else if (/profit|loss|p&l|margin|ربح|خسارة|munafa/.test(q)) {
      const margin = rev > 0 ? ((netProfit / rev) * 100).toFixed(1) : "0.0";
      reply =
        `Here is your live **Profit & Loss Snapshot**:\n` +
        `• Total Revenue: **SAR ${rev.toFixed(2)}**\n` +
        `• Total Costs & Expenses: **SAR ${totalExpenses.toFixed(2)}**\n` +
        `• **Net Profit: SAR ${netProfit.toFixed(2)}** (${margin}% margin)`;
      actionLink = { label: "Open Profit & Loss Report", href: "/reports/profit-and-loss" };
    } else if (/stock|inventory|warehouse|مخزون|مستودع/.test(q)) {
      reply =
        `Here is your live **Inventory & Warehouse Snapshot**:\n` +
        `• Tracked SKUs: **${skus}** (${units} total units)\n` +
        `• Low-Stock Alerts: **${lowStock}**\n` +
        `• Inventory Valuation (WAC): **SAR ${stockVal.toFixed(2)}**`;
      actionLink = { label: "Open Stock Levels", href: "/inventory/stock-levels" };
    } else if (/payroll|salary|employee|gosi|wps|رواتب|موظف/.test(q)) {
      reply =
        `Here is your live **Saudi Payroll Snapshot**:\n` +
        `• Active Employees: **${empCount}**\n` +
        `• Monthly Gross Payroll: **SAR ${monthlyPayroll.toFixed(2)}**\n` +
        `• GOSI & WPS CSV generation is ready in Payroll Runs.`;
      actionLink = { label: "Open Payroll Runs", href: "/payroll/runs" };
    } else if (/asset|depreciation|أصول|إهلاك/.test(q)) {
      reply =
        `Here is your live **Fixed Assets Summary**:\n` +
        `• Registered Assets: **${assetCount}**\n` +
        `• Total Net Book Value: **SAR ${assetNbv.toFixed(2)}**`;
      actionLink = { label: "Open Fixed Assets", href: "/accounting/fixed-assets" };
    } else if (/project|cost center|مشاريع|مراكز/.test(q)) {
      reply =
        `You currently have **${ccCount}** active Cost Centers / Projects tracked in KB Daftar.`;
      actionLink = { label: "View Project Profitability", href: "/reports/project-profitability" };
    } else {
      reply =
        `Assalam-o-Alaikum! Here is your live **KB Daftar Executive Snapshot**:\n` +
        `• Revenue: **SAR ${rev.toFixed(2)}** | Expenses: **SAR ${totalExpenses.toFixed(2)}**\n` +
        `• Net Profit: **SAR ${netProfit.toFixed(2)}** | Net VAT: **SAR ${Math.abs(netVat).toFixed(2)}**\n` +
        `• Inventory: **${units} units** (SAR ${stockVal.toFixed(2)}) | Employees: **${empCount}**\n\n` +
        `Ask me about **VAT**, **Sales**, **Profit**, **Expenses**, **Stock**, **Payroll**, or **Fixed Assets**!`;
      actionLink = { label: "Open Finance Overview", href: "/finance" };
    }

    return res.json({ reply, actionLink });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Assistant unavailable" });
  }
});

export default router;
