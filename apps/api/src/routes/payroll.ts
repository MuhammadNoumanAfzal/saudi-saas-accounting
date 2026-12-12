import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import { getActiveBranchId } from "../lib/branchScope";

const router: IRouter = Router();

let payrollReady = false;
async function ensurePayrollTables() {
  if (payrollReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS employees (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      branch_id UUID,
      employee_code TEXT NOT NULL,
      name_en TEXT NOT NULL,
      name_ar TEXT,
      job_title TEXT,
      iqama_or_national_id TEXT,
      nationality TEXT NOT NULL DEFAULT 'SAUDI',
      iban TEXT,
      basic_salary NUMERIC(18, 2) NOT NULL DEFAULT 0,
      housing_allowance NUMERIC(18, 2) NOT NULL DEFAULT 0,
      transport_allowance NUMERIC(18, 2) NOT NULL DEFAULT 0,
      gosi_eligible BOOLEAN NOT NULL DEFAULT TRUE,
      join_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_employees_org ON employees(organization_id);
    CREATE TABLE IF NOT EXISTS payroll_runs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      branch_id UUID,
      run_number TEXT NOT NULL,
      period_month INT NOT NULL,
      period_year INT NOT NULL,
      status TEXT NOT NULL DEFAULT 'DRAFT',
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
      status TEXT NOT NULL DEFAULT 'PENDING',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_emp_claims_org ON employee_expense_claims(organization_id);
  `);
  payrollReady = true;
}

function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function calcGosi(basic: number, housing: number, nationality: string, eligible: boolean) {
  if (!eligible) return { emp: 0, er: 0 };
  const base = Math.min(45000, basic + housing); // Saudi GOSI cap SAR 45,000
  if (nationality === "SAUDI") {
    return { emp: round2(base * 0.0975), er: round2(base * 0.1175) };
  }
  return { emp: 0, er: round2(base * 0.02) };
}

// ============================================================================
// EMPLOYEES
// ============================================================================
router.get("/organizations/:organizationId/payroll/employees", async (req: any, res) => {
  try {
    await ensurePayrollTables();
    const orgId = req.params.organizationId;
    const { rows } = await pool.query(
      `SELECT id, employee_code AS "employeeCode", name_en AS "nameEn", name_ar AS "nameAr",
              job_title AS "jobTitle", iqama_or_national_id AS "iqamaOrNationalId",
              nationality, iban, basic_salary AS "basicSalary",
              housing_allowance AS "housingAllowance", transport_allowance AS "transportAllowance",
              gosi_eligible AS "gosiEligible", join_date AS "joinDate", status
       FROM employees WHERE organization_id = $1 ORDER BY created_at DESC`,
      [orgId]
    );
    return res.json(rows);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load employees" });
  }
});

router.post("/organizations/:organizationId/payroll/employees", async (req: any, res) => {
  try {
    await ensurePayrollTables();
    const orgId = req.params.organizationId;
    const branchId = await getActiveBranchId(req, res, orgId);
    const { nameEn, nameAr, jobTitle, iqamaOrNationalId, nationality, iban, basicSalary, housingAllowance, transportAllowance, gosiEligible, joinDate } = req.body || {};
    if (!String(nameEn || "").trim()) return res.status(400).json({ error: "Employee name is required" });
    const basic = Math.max(0, Number(basicSalary || 0));
    if (basic <= 0) return res.status(400).json({ error: "Basic salary must be greater than zero" });

    const { rows: cnt } = await pool.query(`SELECT COUNT(*)::int AS c FROM employees WHERE organization_id = $1`, [orgId]);
    const code = `EMP-${String((cnt[0]?.c || 0) + 1).padStart(4, "0")}`;
    const nat = String(nationality || "SAUDI").toUpperCase() === "NON_SAUDI" ? "NON_SAUDI" : "SAUDI";

    const { rows } = await pool.query(
      `INSERT INTO employees (
        organization_id, branch_id, employee_code, name_en, name_ar, job_title,
        iqama_or_national_id, nationality, iban, basic_salary, housing_allowance,
        transport_allowance, gosi_eligible, join_date, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'ACTIVE')
      RETURNING id, employee_code AS "employeeCode", name_en AS "nameEn"`,
      [
        orgId,
        branchId || null,
        code,
        String(nameEn).trim(),
        nameAr || null,
        jobTitle || null,
        iqamaOrNationalId || null,
        nat,
        iban || null,
        basic.toFixed(2),
        Math.max(0, Number(housingAllowance || 0)).toFixed(2),
        Math.max(0, Number(transportAllowance || 0)).toFixed(2),
        gosiEligible !== false,
        joinDate ? new Date(joinDate) : new Date(),
      ]
    );
    return res.status(201).json(rows[0]);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to add employee" });
  }
});

router.delete("/organizations/:organizationId/payroll/employees/:id", async (req: any, res) => {
  try {
    await ensurePayrollTables();
    const { organizationId: orgId, id } = req.params;
    const { rowCount } = await pool.query(`DELETE FROM employees WHERE organization_id = $1 AND id = $2`, [orgId, id]);
    if (!rowCount) return res.status(404).json({ error: "Employee not found" });
    return res.status(204).send();
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to delete employee" });
  }
});

// ============================================================================
// PAYROLL RUNS (Saudi GOSI + WPS CSV + 1-Click Accounting Post)
// ============================================================================
router.get("/organizations/:organizationId/payroll/runs", async (req: any, res) => {
  try {
    await ensurePayrollTables();
    const orgId = req.params.organizationId;
    const { rows } = await pool.query(
      `SELECT id, run_number AS "runNumber", period_month AS "periodMonth", period_year AS "periodYear",
              status, employee_count AS "employeeCount", total_gross AS "totalGross",
              total_gosi_employee AS "totalGosiEmployee", total_gosi_employer AS "totalGosiEmployer",
              total_net AS "totalNet", journal_entry_id AS "journalEntryId", created_at AS "createdAt"
       FROM payroll_runs WHERE organization_id = $1 ORDER BY created_at DESC`,
      [orgId]
    );
    return res.json(rows);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load payroll runs" });
  }
});

router.get("/organizations/:organizationId/payroll/runs/:id", async (req: any, res) => {
  try {
    await ensurePayrollTables();
    const { organizationId: orgId, id } = req.params;
    const { rows } = await pool.query(
      `SELECT id, run_number AS "runNumber", period_month AS "periodMonth", period_year AS "periodYear",
              status, employee_count AS "employeeCount", total_gross AS "totalGross",
              total_gosi_employee AS "totalGosiEmployee", total_gosi_employer AS "totalGosiEmployer",
              total_net AS "totalNet", journal_entry_id AS "journalEntryId"
       FROM payroll_runs WHERE organization_id = $1 AND id = $2 LIMIT 1`,
      [orgId, id]
    );
    if (!rows.length) return res.status(404).json({ error: "Payroll run not found" });
    const { rows: items } = await pool.query(
      `SELECT id, employee_code AS "employeeCode", employee_name AS "employeeName",
              iqama_or_national_id AS "iqamaOrNationalId", nationality, iban,
              basic_salary AS "basicSalary", housing_allowance AS "housingAllowance",
              transport_allowance AS "transportAllowance", gross_salary AS "grossSalary",
              gosi_employee AS "gosiEmployee", gosi_employer AS "gosiEmployer", net_salary AS "netSalary"
       FROM payroll_items WHERE payroll_run_id = $1 ORDER BY employee_code ASC`,
      [id]
    );
    return res.json({ ...rows[0], items });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load payroll run" });
  }
});

router.post("/organizations/:organizationId/payroll/runs", async (req: any, res) => {
  try {
    await ensurePayrollTables();
    const orgId = req.params.organizationId;
    const branchId = await getActiveBranchId(req, res, orgId);
    const now = new Date();
    const month = Math.min(12, Math.max(1, parseInt(String(req.body?.periodMonth || now.getMonth() + 1), 10)));
    const year = parseInt(String(req.body?.periodYear || now.getFullYear()), 10);

    const { rows: emps } = await pool.query(
      `SELECT * FROM employees WHERE organization_id = $1 AND status = 'ACTIVE' ORDER BY employee_code ASC`,
      [orgId]
    );
    if (!emps.length) {
      return res.status(400).json({ error: "No active employees found. Add employees first." });
    }

    let totalGross = 0;
    let totalGosiEmp = 0;
    let totalGosiEr = 0;
    let totalNet = 0;

    const computed = emps.map((e: any) => {
      const basic = Number(e.basic_salary || 0);
      const housing = Number(e.housing_allowance || 0);
      const transport = Number(e.transport_allowance || 0);
      const gross = round2(basic + housing + transport);
      const gosi = calcGosi(basic, housing, e.nationality, e.gosi_eligible);
      const net = round2(gross - gosi.emp);
      totalGross = round2(totalGross + gross);
      totalGosiEmp = round2(totalGosiEmp + gosi.emp);
      totalGosiEr = round2(totalGosiEr + gosi.er);
      totalNet = round2(totalNet + net);
      return { e, basic, housing, transport, gross, gosi, net };
    });

    const { rows: cnt } = await pool.query(`SELECT COUNT(*)::int AS c FROM payroll_runs WHERE organization_id = $1`, [orgId]);
    const runNumber = `PAY-${year}-${String(month).padStart(2, "0")}-${String((cnt[0]?.c || 0) + 1).padStart(2, "0")}`;

    const { rows: created } = await pool.query(
      `INSERT INTO payroll_runs (
        organization_id, branch_id, run_number, period_month, period_year, status,
        employee_count, total_gross, total_gosi_employee, total_gosi_employer, total_net, created_by
      ) VALUES ($1,$2,$3,$4,$5,'DRAFT',$6,$7,$8,$9,$10,$11)
      RETURNING id, run_number AS "runNumber", total_net AS "totalNet"`,
      [
        orgId,
        branchId || null,
        runNumber,
        month,
        year,
        computed.length,
        totalGross.toFixed(2),
        totalGosiEmp.toFixed(2),
        totalGosiEr.toFixed(2),
        totalNet.toFixed(2),
        req.auth?.userId || null,
      ]
    );
    const run = created[0];

    for (const c of computed) {
      await pool.query(
        `INSERT INTO payroll_items (
          payroll_run_id, employee_id, employee_code, employee_name, iqama_or_national_id,
          nationality, iban, basic_salary, housing_allowance, transport_allowance,
          gross_salary, gosi_employee, gosi_employer, net_salary
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [
          run.id,
          c.e.id,
          c.e.employee_code,
          c.e.name_en,
          c.e.iqama_or_national_id,
          c.e.nationality,
          c.e.iban,
          c.basic.toFixed(2),
          c.housing.toFixed(2),
          c.transport.toFixed(2),
          c.gross.toFixed(2),
          c.gosi.emp.toFixed(2),
          c.gosi.er.toFixed(2),
          c.net.toFixed(2),
        ]
      );
    }

    return res.status(201).json(run);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to generate payroll run" });
  }
});

router.post("/organizations/:organizationId/payroll/runs/:id/post", async (req: any, res) => {
  try {
    await ensurePayrollTables();
    const { organizationId: orgId, id } = req.params;
    const { rows } = await pool.query(
      `SELECT * FROM payroll_runs WHERE organization_id = $1 AND id = $2 LIMIT 1`,
      [orgId, id]
    );
    if (!rows.length) return res.status(404).json({ error: "Payroll run not found" });
    const run = rows[0];
    if (run.status === "PAID") return res.json({ status: "PAID", journalEntryId: run.journal_entry_id });

    const totalExpense = round2(Number(run.total_gross) + Number(run.total_gosi_employer));
    const totalGosiPayable = round2(Number(run.total_gosi_employee) + Number(run.total_gosi_employer));
    const totalNet = round2(Number(run.total_net));

    let journalEntryId: string | null = null;
    try {
      const { rows: expAcc } = await pool.query(
        `SELECT id FROM chart_of_accounts WHERE organization_id = $1 AND type = 'EXPENSE' ORDER BY code ASC LIMIT 1`,
        [orgId]
      );
      const { rows: liabAcc } = await pool.query(
        `SELECT id FROM chart_of_accounts WHERE organization_id = $1 AND type = 'LIABILITY' ORDER BY code ASC LIMIT 1`,
        [orgId]
      );
      if (expAcc.length && liabAcc.length) {
        const { rows: jeCnt } = await pool.query(`SELECT COUNT(*)::int AS c FROM journal_entries WHERE organization_id = $1`, [orgId]);
        const jeNum = `JE-PAY-${String((jeCnt[0]?.c || 0) + 1).padStart(4, "0")}`;
        const { rows: jeRows } = await pool.query(
          `INSERT INTO journal_entries (
            organization_id, branch_id, entry_number, entry_date, posting_date,
            description, reference_number, status, total_debit, total_credit
          ) VALUES ($1,$2,$3,NOW(),NOW(),$4,$5,'POSTED',$6,$6) RETURNING id`,
          [orgId, run.branch_id || null, jeNum, `Payroll Run ${run.run_number}`, run.run_number, totalExpense.toFixed(2)]
        );
        journalEntryId = jeRows[0].id;
        await pool.query(
          `INSERT INTO journal_entry_lines (journal_entry_id, account_id, description, debit, credit)
           VALUES ($1,$2,$3,$4,0), ($1,$5,$6,0,$7), ($1,$5,$8,0,$9)`,
          [
            journalEntryId,
            expAcc[0].id,
            `Salaries & Employer GOSI — ${run.run_number}`,
            totalExpense.toFixed(2),
            liabAcc[0].id,
            `Net Salaries Payable — ${run.run_number}`,
            totalNet.toFixed(2),
            `GOSI Payable — ${run.run_number}`,
            totalGosiPayable.toFixed(2),
          ]
        );
      }
    } catch {
      // Non-fatal
    }

    await pool.query(
      `UPDATE payroll_runs SET status = 'PAID', journal_entry_id = $1, updated_at = NOW() WHERE id = $2`,
      [journalEntryId, id]
    );
    return res.json({ status: "PAID", journalEntryId });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to post payroll" });
  }
});

// ============================================================================
// EMPLOYEE EXPENSE CLAIMS
// ============================================================================
router.get("/organizations/:organizationId/payroll/claims", async (req: any, res) => {
  try {
    await ensurePayrollTables();
    const orgId = req.params.organizationId;
    const { rows } = await pool.query(
      `SELECT id, employee_id AS "employeeId", employee_name AS "employeeName",
              claim_number AS "claimNumber", category, amount, claim_date AS "claimDate",
              description, status, created_at AS "createdAt"
       FROM employee_expense_claims WHERE organization_id = $1 ORDER BY created_at DESC`,
      [orgId]
    );
    return res.json(rows);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load claims" });
  }
});

router.post("/organizations/:organizationId/payroll/claims", async (req: any, res) => {
  try {
    await ensurePayrollTables();
    const orgId = req.params.organizationId;
    const { employeeId, category, amount, claimDate, description } = req.body || {};
    if (!employeeId) return res.status(400).json({ error: "Employee is required" });
    const amt = Number(amount || 0);
    if (amt <= 0) return res.status(400).json({ error: "Amount must be greater than zero" });

    const { rows: empRows } = await pool.query(
      `SELECT name_en FROM employees WHERE organization_id = $1 AND id = $2 LIMIT 1`,
      [orgId, employeeId]
    );
    if (!empRows.length) return res.status(404).json({ error: "Employee not found" });

    const { rows: cnt } = await pool.query(`SELECT COUNT(*)::int AS c FROM employee_expense_claims WHERE organization_id = $1`, [orgId]);
    const claimNumber = `CLM-${String((cnt[0]?.c || 0) + 1).padStart(4, "0")}`;

    const { rows } = await pool.query(
      `INSERT INTO employee_expense_claims (organization_id, employee_id, employee_name, claim_number, category, amount, claim_date, description, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'PENDING')
       RETURNING id, claim_number AS "claimNumber", status`,
      [orgId, employeeId, empRows[0].name_en, claimNumber, String(category || "TRAVEL").toUpperCase(), amt.toFixed(2), claimDate ? new Date(claimDate) : new Date(), description || null]
    );
    return res.status(201).json(rows[0]);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to submit claim" });
  }
});

router.patch("/organizations/:organizationId/payroll/claims/:id/status", async (req: any, res) => {
  try {
    await ensurePayrollTables();
    const { organizationId: orgId, id } = req.params;
    const status = String(req.body?.status || "").toUpperCase();
    if (!["PENDING", "APPROVED", "REJECTED", "PAID"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }
    const { rows } = await pool.query(
      `UPDATE employee_expense_claims SET status = $1, updated_at = NOW() WHERE organization_id = $2 AND id = $3 RETURNING id, status`,
      [status, orgId, id]
    );
    if (!rows.length) return res.status(404).json({ error: "Claim not found" });
    return res.json(rows[0]);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update claim" });
  }
});

export default router;
