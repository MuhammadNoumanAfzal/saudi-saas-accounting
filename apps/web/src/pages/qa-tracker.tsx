import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldCheck,
  Download,
} from "lucide-react";

type Status = "pending" | "in_progress" | "done" | "failed" | "blocked";

interface ModuleSpec {
  step: number;
  id: string;
  phase: string;
  name: string;
  path: string;
  nextHint: string;
  tests: string[];
}

interface ModState {
  status: Status;
  checks: Record<number, boolean>;
  comment: string;
}

type TrackerState = Record<string, ModState>;

const ORDERED_MODULES: ModuleSpec[] = [
  // PHASE 0: PUBLIC WEBSITE, AUTH & ONBOARDING
  {
    step: 1, id: "public-home", phase: "Phase 0: Public Website & Auth", name: "Public Home & Landing UI", path: "/",
    nextHint: "Next: Check About, Security & Contact pages",
    tests: [
      "Verify KB Daftar logo, transparent navbar, Hero image, Migration, Security, and Capabilities sections.",
      "Toggle العربية / English — verify RTL layout, crisp black text, and animated CTA buttons.",
      "Verify Pricing link & Pricing section are hidden and /pricing redirects to /.",
      "Check desktop & mobile responsiveness with zero console/network errors."
    ]
  },
  {
    step: 2, id: "public-pages", phase: "Phase 0: Public Website & Auth", name: "Public Pages (About, Security, Contact)", path: "/about",
    nextHint: "Next: Test Sign Up & Sign In",
    tests: [
      "Visit /about, /security, and /contact — verify KB Daftar branding (no old Nexus text).",
      "Verify all header/footer links work cleanly in both English and Arabic."
    ]
  },
  {
    step: 3, id: "auth-signup-signin", phase: "Phase 0: Public Website & Auth", name: "Sign Up, Sign In & Logout", path: "/sign-up",
    nextHint: "Next: Complete Organization Onboarding",
    tests: [
      "Sign up with a fresh email at /sign-up, verify email OTP, and confirm password rules work cleanly.",
      "Test Sign Out and Sign In at /sign-in (plus Google login if enabled).",
      "Negative: opening /finance while signed out redirects to /sign-in."
    ]
  },
  {
    step: 4, id: "onboarding", phase: "Phase 0: Public Website & Auth", name: "Organization Onboarding", path: "/onboarding",
    nextHint: "Next: Complete Organization Profile settings",
    tests: [
      "Create a new test company during onboarding and verify smooth redirect into the workspace.",
      "Confirm the new organization starts with clean empty data (no leaked data from other orgs)."
    ]
  },

  // PHASE 1: SETUP & FOUNDATION
  {
    step: 5, id: "organization", phase: "Phase 1: Company Setup", name: "Organization Profile", path: "/settings/organization",
    nextHint: "Next: Verify Modules & Plan access",
    tests: [
      "Save English & Arabic legal names, 15-digit VAT number, CR number, and Riyadh address.",
      "Reload page and confirm all fields persist cleanly.",
      "Negative: malformed VAT or missing required fields show clear validation errors."
    ]
  },
  {
    step: 2, id: "modules", phase: "Phase 1: Company Setup", name: "Modules & Plan Access", path: "/settings/modules",
    nextHint: "Next: Configure Language & Region",
    tests: [
      "Confirm enabled modules match the organization's assigned plan (Plus/Premium via /admin).",
      "Confirm locked/Coming Soon modules are clearly marked and cannot be bypassed via direct URL."
    ]
  },
  {
    step: 3, id: "language", phase: "Phase 1: Company Setup", name: "Language & Region", path: "/settings/language",
    nextHint: "Next: Check Appearance & Theme",
    tests: [
      "Switch between English (LTR) and Arabic (RTL) and reload to confirm persistence.",
      "Verify SAR currency formatting, dates, and table alignment in both languages."
    ]
  },
  {
    step: 4, id: "appearance", phase: "Phase 1: Company Setup", name: "Appearance", path: "/settings/appearance",
    nextHint: "Next: Verify Security & Sessions",
    tests: [
      "Toggle theme/density options and reload to confirm persistence.",
      "Verify text contrast and readability on desktop and mobile."
    ]
  },
  {
    step: 5, id: "security", phase: "Phase 1: Company Setup", name: "Security & Sessions", path: "/settings/security",
    nextHint: "Next: Set up Chart of Accounts",
    tests: [
      "Click Refresh -> reloads real Clerk profile and paginated active sessions.",
      "Test Revoke Sessions with a disposable 2nd browser session (keep current vs revoke all).",
      "Confirm no exposed tokens or fake compliance badges appear."
    ]
  },

  // PHASE 2: ACCOUNTING FOUNDATION
  {
    step: 6, id: "accounts", phase: "Phase 2: Accounting Foundation", name: "Chart of Accounts", path: "/accounting/accounts",
    nextHint: "Next: Open an Accounting Period",
    tests: [
      "Inspect default SOCPA accounts (10300 AR, 20100 AP, 30300 Opening Equity, VAT accounts).",
      "Create one active expense/asset account; verify duplicate codes and system account deletion are blocked."
    ]
  },
  {
    step: 7, id: "periods", phase: "Phase 2: Accounting Foundation", name: "Accounting Periods", path: "/accounting/periods",
    nextHint: "Next: Create your SAR Bank Account",
    tests: [
      "Define an OPEN period covering today's date (org-wide or branch-specific).",
      "Later after baseline tests: test OPEN -> REVIEWED (Accountant) -> CLOSED (Owner) and verify posting inside closed date returns 409."
    ]
  },
  {
    step: 8, id: "banking", phase: "Phase 2: Accounting Foundation", name: "Banking (Create SAR Account)", path: "/accounting/banking",
    nextHint: "Next: Post 1,000 SAR Opening Balance Journal",
    tests: [
      "Create an active SAR Bank Account mapped to a non-control bank asset account.",
      "After Sales & Purchases steps: confirm balance = 1,345.00 SAR (1,000 + 575 - 230).",
      "Plus: test manual reconcile & unreconcile with a note; Premium: test CSV/XLSX import & matching groups."
    ]
  },
  {
    step: 9, id: "journals", phase: "Phase 2: Accounting Foundation", name: "Journal Entries (Opening Balance)", path: "/accounting/journal-entries",
    nextHint: "Next: Add Catalog Service Item",
    tests: [
      "Post Opening Journal: Dr Bank 1,000.00 / Cr Opening Equity (30300) 1,000.00.",
      "Verify AR/AP control lines require valid Customer/Supplier attribution.",
      "Test Reverse Journal Entry with reason -> original stays immutable, opposite voucher linked.",
      "Negative: unbalanced entries, zero lines, and duplicate reversals are rejected."
    ]
  },

  // PHASE 3: MASTER DATA
  {
    step: 10, id: "catalog", phase: "Phase 3: Master Data", name: "Catalog (Items & Services)", path: "/finance/items",
    nextHint: "Next: Create Test Customer",
    tests: [
      "Create a Service item priced at 500.00 SAR with 15% Standard VAT.",
      "Edit item details, reload to confirm persistence; confirm later edits do not alter issued invoices."
    ]
  },
  {
    step: 11, id: "customers", phase: "Phase 3: Master Data", name: "Customers", path: "/finance/customers",
    nextHint: "Next: Create Test Supplier",
    tests: [
      "Create a test Customer with English/Arabic name, 15-digit VAT, CR, and address.",
      "Edit, search, paginate, and reload to confirm persistence.",
      "Negative: inactive or foreign-org customer cannot be used on an invoice."
    ]
  },
  {
    step: 12, id: "suppliers", phase: "Phase 3: Master Data", name: "Suppliers", path: "/finance/suppliers",
    nextHint: "Next: Start Sales Flow with Quotation",
    tests: [
      "Create a test Supplier with VAT, CR, and contact info.",
      "Edit, search, paginate, and reload to confirm persistence."
    ]
  },

  // PHASE 4: SALES FLOW
  {
    step: 13, id: "quotations", phase: "Phase 4: Sales Flow", name: "Quotations", path: "/finance/quotations",
    nextHint: "Next: Convert Quotation to Invoice",
    tests: [
      "Create a Quotation for test Customer: 1 × 500.00 SAR + 75.00 VAT = 575.00 SAR.",
      "Verify Quotation alone creates ZERO journal entries or VAT liability.",
      "Convert Quotation to Invoice and verify customer, lines, and totals copy cleanly."
    ]
  },
  {
    step: 14, id: "invoices", phase: "Phase 4: Sales Flow", name: "Invoices & Payments", path: "/finance/invoices",
    nextHint: "Next: Test Recurring Invoices",
    tests: [
      "Issue the 575.00 SAR invoice -> verify Dr AR 575 / Cr Revenue 500 / Cr Output VAT 75.",
      "Verify Base64 TLV QR code, UUID, and Arabic/English layout on invoice detail.",
      "Record partial payment (200.00 SAR -> 375.00 left), then final payment (375.00 SAR -> Paid).",
      "Negative: duplicate clicks do not double-post; overpayment is rejected.",
      "Premium: test linked Credit/Debit Note & Server PDF download."
    ]
  },
  {
    step: 15, id: "recurring-invoices", phase: "Phase 4: Sales Flow", name: "Recurring Invoices", path: "/finance/recurring-invoices",
    nextHint: "Next: Start Purchases Flow with Purchase Bills",
    tests: [
      "Create a recurring schedule from a reviewed draft.",
      "Confirm generated invoices are DRAFTS only (never auto-posted or auto-sent to ZATCA).",
      "Test Pause, Resume, and Cancel actions."
    ]
  },

  // PHASE 5: PURCHASES & APPROVALS
  {
    step: 16, id: "bills", phase: "Phase 5: Purchases & Approvals", name: "Purchase Bills", path: "/finance/bills",
    nextHint: "Next: Test Direct Expenses",
    tests: [
      "Create & Post Purchase Bill for test Supplier: 200.00 net + 30.00 VAT = 230.00 SAR (expense account).",
      "Pay 100.00 SAR then 130.00 SAR from SAR Bank Account -> payable becomes 0.00 SAR.",
      "Negative: posted bill financial fields cannot be edited; duplicate payment is blocked."
    ]
  },
  {
    step: 17, id: "expenses", phase: "Phase 5: Purchases & Approvals", name: "Expenses", path: "/finance/expenses",
    nextHint: "Next: Test Approvals (Premium)",
    tests: [
      "Record a direct expense (after verifying baseline reports) and confirm bank/ledger posting.",
      "Confirm private attachment upload returns controlled fail-closed error."
    ]
  },
  {
    step: 18, id: "approvals", phase: "Phase 5: Purchases & Approvals", name: "Approvals (Premium)", path: "/accounting/approvals",
    nextHint: "Next: Verify Trial Balance & Financial Reports",
    tests: [
      "Configure a branch/currency/threshold approval policy with authorized approvers.",
      "Submit an above-threshold draft bill/journal -> stays unposted until approved.",
      "Test Reject with reason, edit amount, and resubmit (old approvals cannot authorize edited amounts)."
    ]
  },

  // PHASE 6: FINANCIAL REPORTS & STATEMENTS
  {
    step: 19, id: "trial-balance", phase: "Phase 6: Reports & Statements", name: "Trial Balance", path: "/accounting/trial-balance",
    nextHint: "Next: Check Profit & Loss (Expected Net Profit: 300 SAR)",
    tests: [
      "Total Posted Debits strictly equal Total Posted Credits.",
      "Draft/cancelled documents are excluded; CSV/XLSX export matches screen totals."
    ]
  },
  {
    step: 20, id: "profit-loss", phase: "Phase 6: Reports & Statements", name: "Profit & Loss", path: "/reports/profit-and-loss",
    nextHint: "Next: Check Balance Sheet (Expected Bank: 1,345 SAR)",
    tests: [
      "Baseline check: Revenue 500.00 - Expense 200.00 = Net Profit 300.00 SAR.",
      "Test date range, branch filter, and CSV/XLSX export."
    ]
  },
  {
    step: 21, id: "balance-sheet", phase: "Phase 6: Reports & Statements", name: "Balance Sheet", path: "/reports/balance-sheet",
    nextHint: "Next: Check ZATCA VAT Return (Expected Net VAT: 45 SAR)",
    tests: [
      "Assets == Liabilities + Equity (Bank = 1,345.00, AR = 0.00, AP = 0.00, Net VAT = 45.00).",
      "Test historical as-of date cutoff."
    ]
  },
  {
    step: 22, id: "vat-return", phase: "Phase 6: Reports & Statements", name: "ZATCA VAT Return", path: "/reports/zatca-vat-return",
    nextHint: "Next: Inspect Account Ledger",
    tests: [
      "Baseline check: Output VAT 75.00 - Input VAT 30.00 = Net VAT Payable 45.00 SAR.",
      "Verify Credit/Debit notes adjust VAT boxes accurately."
    ]
  },
  {
    step: 23, id: "account-ledger", phase: "Phase 6: Reports & Statements", name: "Account Ledger", path: "/reports/account-ledger",
    nextHint: "Next: Check Customer Statement",
    tests: [
      "Inspect Bank, AR, AP, Revenue, and VAT ledgers -> running balance is continuous across pages.",
      "CSV/XLSX export matches screen rows."
    ]
  },
  {
    step: 24, id: "customer-statement", phase: "Phase 6: Reports & Statements", name: "Customer Statement", path: "/reports/customer-statement",
    nextHint: "Next: Check Supplier Statement",
    tests: [
      "Select test Customer -> shows +575.00 invoice, -200.00 & -375.00 payments, closing 0.00.",
      "Historical end-date before payment shows 575.00 open balance; test CSV/XLSX/PDF export."
    ]
  },
  {
    step: 25, id: "supplier-statement", phase: "Phase 6: Reports & Statements", name: "Supplier Statement", path: "/reports/supplier-statement",
    nextHint: "Next: Verify Home & Finance Overview KPIs",
    tests: [
      "Select test Supplier -> shows +230.00 bill, -100.00 & -130.00 payments, closing 0.00.",
      "Historical end-date before payment shows 230.00 payable; test export."
    ]
  },

  // PHASE 7: DASHBOARDS & ZATCA
  {
    step: 26, id: "overview", phase: "Phase 7: Dashboards & ZATCA", name: "Finance Overview", path: "/finance",
    nextHint: "Next: Check Home Workspace",
    tests: [
      "KPI cards (Revenue, Expenses, Cash, AR, AP) agree with posted reports.",
      "Charts and aging breakdown render cleanly on desktop and mobile."
    ]
  },
  {
    step: 27, id: "home", phase: "Phase 7: Dashboards & ZATCA", name: "Home Workspace", path: "/home",
    nextHint: "Next: Final ZATCA Sandbox Compliance Test",
    tests: [
      "Active org, role, and enabled modules load with zero console/network errors.",
      "Switching organization or branch refreshes data cleanly."
    ]
  },
  {
    step: 28, id: "zatca", phase: "Phase 7: Dashboards & ZATCA", name: "ZATCA E-Invoicing", path: "/settings/zatca",
    nextHint: "All 28 steps complete! Export JSON report for sign-off.",
    tests: [
      "Select Sandbox environment; generate CSR and issue Compliance CSID.",
      "Run compliance invoice tests and inspect actual gateway validation messages.",
      "Submit Standard (Clearance) & Simplified (Reporting) invoices -> verify CLEARED/REPORTED + XML.",
      "Premium: test Bulk ZATCA (/settings/zatca/bulk)."
    ]
  }
];

const STATUS_STYLES: Record<Status, string> = {
  pending: "bg-slate-100 text-slate-700 border-slate-300",
  in_progress: "bg-blue-100 text-blue-700 border-blue-300",
  done: "bg-emerald-100 text-emerald-800 border-emerald-300",
  failed: "bg-red-100 text-red-700 border-red-300",
  blocked: "bg-amber-100 text-amber-800 border-amber-300",
};

export function QaTrackerPage() {
  const [state, setState] = useState<TrackerState>({});
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({ organization: true });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const saveTimer = useRef<number | null>(null);

  const loadFromServer = async () => {
    try {
      const res = await fetch("/api/qa-tracker");
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setState(data.state || {});
      setUpdatedAt(data.updatedAt || null);
      setSaveStatus("saved");
    } catch {
      setSaveStatus("error");
    }
  };

  useEffect(() => {
    loadFromServer();
  }, []);

  const persistState = (next: TrackerState) => {
    setState(next);
    setSaveStatus("saving");
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      try {
        const res = await fetch("/api/qa-tracker", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ state: next }),
        });
        if (!res.ok) throw new Error("Save failed");
        const data = await res.json();
        setUpdatedAt(data.updatedAt || null);
        setSaveStatus("saved");
      } catch {
        setSaveStatus("error");
      }
    }, 350);
  };

  const getMod = (id: string): ModState =>
    state[id] || { status: "pending", checks: {}, comment: "" };

  const setModStatus = (id: string, status: Status) => {
    const cur = getMod(id);
    persistState({ ...state, [id]: { ...cur, status } });
  };

  const toggleCheck = (mod: ModuleSpec, idx: number, checked: boolean) => {
    const cur = getMod(mod.id);
    const nextChecks = { ...cur.checks, [idx]: checked };
    const doneCount = mod.tests.filter((_, i) => nextChecks[i]).length;
    let nextStatus = cur.status;
    if (doneCount === mod.tests.length && cur.status !== "failed" && cur.status !== "blocked") {
      nextStatus = "done";
    } else if (doneCount > 0 && cur.status === "pending") {
      nextStatus = "in_progress";
    }
    persistState({ ...state, [mod.id]: { ...cur, checks: nextChecks, status: nextStatus } });
  };

  const setComment = (id: string, comment: string) => {
    const cur = getMod(id);
    persistState({ ...state, [id]: { ...cur, comment } });
  };

  const exportJson = () => {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), site: window.location.origin, state }, null, 2)],
      { type: "application/json" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `kbdaftar-qa-report-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  // Compute progress
  let totalChecks = 0;
  let doneChecks = 0;
  const counts = { done: 0, in_progress: 0, pending: 0, failed: 0, blocked: 0 };
  ORDERED_MODULES.forEach((m) => {
    const ms = getMod(m.id);
    counts[ms.status]++;
    totalChecks += m.tests.length;
    doneChecks += m.tests.filter((_, i) => ms.checks[i]).length;
  });
  const pct = totalChecks ? Math.round((doneChecks / totalChecks) * 100) : 0;

  const filtered = ORDERED_MODULES.filter((m) => {
    const ms = getMod(m.id);
    if (statusFilter !== "all" && ms.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${m.step} ${m.name} ${m.phase} ${m.tests.join(" ")} ${ms.comment}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const phases = Array.from(new Set(filtered.map((m) => m.phase)));

  return (
    <div className="min-h-screen bg-[#f4faf7] text-[#0b1320]">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 border-b border-[#dceae3] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <img src="/kb-daftar-logo.webp" alt="KB Daftar" className="h-9 w-9 rounded-xl bg-white p-1 object-contain shadow-xs" />
            <div>
              <h1 className="text-base font-extrabold leading-tight text-[#0b1320]">
                KB Daftar — Live QA Testing Flow (Steps 1–{ORDERED_MODULES.length})
              </h1>
              <p className="text-[11.5px] font-medium text-[#475569]">
                Shared with collaborators • Auto-saved in PostgreSQL
                {updatedAt ? ` • Last saved ${new Date(updatedAt).toLocaleTimeString()}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e6f6ef] px-3 py-1 text-xs font-bold text-[#0e7c55]">
              <ShieldCheck size={14} />
              {saveStatus === "saving"
                ? "Saving..."
                : saveStatus === "error"
                  ? "Sync Error"
                  : "Saved to DB ✓"}
            </span>
            <button
              onClick={loadFromServer}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#dceae3] bg-white px-3 py-1.5 text-xs font-bold text-[#0b1320] hover:border-[#0e7c55] cursor-pointer"
            >
              <RefreshCw size={13} /> Refresh
            </button>
            <button
              onClick={() => {
                const all: Record<string, boolean> = {};
                ORDERED_MODULES.forEach((m) => (all[m.id] = true));
                setOpenIds(all);
              }}
              className="rounded-full border border-[#dceae3] bg-white px-3 py-1.5 text-xs font-bold hover:border-[#0e7c55] cursor-pointer"
            >
              Expand All
            </button>
            <button
              onClick={exportJson}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0e7c55] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#09593d] cursor-pointer"
            >
              <Download size={13} /> Export JSON
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 space-y-5">
        {/* Baseline Math Reference */}
        <div className="rounded-2xl bg-[#07261c] px-5 py-3.5 text-xs text-emerald-50 flex flex-wrap items-center gap-x-5 gap-y-2 shadow-sm">
          <span className="font-extrabold text-[#fcd34d]">Baseline Accounting Math:</span>
          <span>Opening Bank: <strong className="text-[#fcd34d]">1,000 SAR</strong></span>
          <span>Sale (15% VAT): <strong className="text-[#fcd34d]">500 + 75 = 575 SAR</strong></span>
          <span>Bill (15% VAT): <strong className="text-[#fcd34d]">200 + 30 = 230 SAR</strong></span>
          <span>Expected Bank: <strong className="text-[#6ee7b7]">1,345 SAR</strong></span>
          <span>Net Profit: <strong className="text-[#6ee7b7]">300 SAR</strong></span>
          <span>Net VAT: <strong className="text-[#6ee7b7]">45 SAR</strong></span>
        </div>

        {/* Stats + Progress */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-2xl border border-[#dceae3] bg-white p-3.5">
            <div className="text-[11px] font-bold uppercase text-slate-500">Total Steps</div>
            <div className="text-2xl font-black">{ORDERED_MODULES.length}</div>
          </div>
          <div className="rounded-2xl border border-[#dceae3] bg-white p-3.5">
            <div className="text-[11px] font-bold uppercase text-slate-500">Done (Pass)</div>
            <div className="text-2xl font-black text-[#0e7c55]">{counts.done}</div>
          </div>
          <div className="rounded-2xl border border-[#dceae3] bg-white p-3.5">
            <div className="text-[11px] font-bold uppercase text-slate-500">In Progress</div>
            <div className="text-2xl font-black text-blue-600">{counts.in_progress}</div>
          </div>
          <div className="rounded-2xl border border-[#dceae3] bg-white p-3.5">
            <div className="text-[11px] font-bold uppercase text-slate-500">Pending</div>
            <div className="text-2xl font-black text-slate-600">{counts.pending}</div>
          </div>
          <div className="rounded-2xl border border-[#dceae3] bg-white p-3.5">
            <div className="text-[11px] font-bold uppercase text-slate-500">Failed / Blocked</div>
            <div className="text-2xl font-black text-red-600">{counts.failed + counts.blocked}</div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#dceae3] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-bold mb-2">
            <span>Overall QA Completion</span>
            <span className="text-[#0e7c55]">{doneChecks} / {totalChecks} checks ({pct}%)</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#e2ede8] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0e7c55] to-[#10b981] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search step, module, or comment..."
              className="w-full rounded-full border border-[#dceae3] bg-white pl-9 pr-4 py-2 text-xs font-semibold outline-none focus:border-[#0e7c55]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-full border border-[#dceae3] bg-white px-4 py-2 text-xs font-bold outline-none focus:border-[#0e7c55]"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="done">Done (Pass)</option>
            <option value="failed">Failed</option>
            <option value="blocked">Blocked</option>
          </select>
        </div>

        {/* Ordered Phases & Steps */}
        {phases.map((phase) => (
          <div key={phase} className="space-y-2.5 pt-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#0e7c55]">{phase}</h2>
            {filtered
              .filter((m) => m.phase === phase)
              .map((m) => {
                const ms = getMod(m.id);
                const isOpen = Boolean(openIds[m.id]);
                const doneC = m.tests.filter((_, i) => ms.checks[i]).length;

                return (
                  <div
                    key={m.id}
                    className="rounded-2xl border border-[#dceae3] bg-white shadow-xs overflow-hidden"
                  >
                    <div
                      onClick={() => setOpenIds((p) => ({ ...p, [m.id]: !p[m.id] }))}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 cursor-pointer hover:bg-[#f9fdfb]"
                    >
                      <div className="flex items-center gap-3 min-w-[220px] flex-1">
                        {isOpen ? (
                          <ChevronDown size={16} className="text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight size={16} className="text-slate-400 shrink-0" />
                        )}
                        <span className="inline-flex h-6 min-w-[28px] items-center justify-center rounded-full bg-[#0e7c55] px-2 text-[11px] font-black text-white">
                          {ORDERED_MODULES.indexOf(m) + 1}
                        </span>
                        <h3 className="text-sm font-extrabold text-[#0b1320]">{m.name}</h3>
                        <a
                          href={m.path}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 rounded-full bg-[#e6f6ef] px-2.5 py-0.5 text-[11px] font-bold text-[#0e7c55] hover:bg-[#0e7c55] hover:text-white transition"
                        >
                          Open Live <ExternalLink size={11} />
                        </a>
                      </div>

                      <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                        <span className="text-xs font-bold text-slate-500">
                          {doneC}/{m.tests.length} checks
                        </span>
                        <select
                          value={ms.status}
                          onChange={(e) => setModStatus(m.id, e.target.value as Status)}
                          className={`rounded-full border px-3 py-1 text-xs font-extrabold outline-none cursor-pointer ${STATUS_STYLES[ms.status]}`}
                        >
                          <option value="pending">Pending</option>
                          <option value="in_progress">In Progress</option>
                          <option value="done">Done (Pass)</option>
                          <option value="failed">Failed</option>
                          <option value="blocked">Blocked</option>
                        </select>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="border-t border-[#eef5f1] bg-[#fcfefd] px-5 py-4 space-y-3">
                        <div className="space-y-2">
                          {m.tests.map((t, i) => {
                            const checked = Boolean(ms.checks[i]);
                            return (
                              <label
                                key={i}
                                className={`flex items-start gap-2.5 rounded-xl border border-[#e6f0eb] bg-white px-3.5 py-2.5 text-xs font-medium cursor-pointer ${
                                  checked ? "line-through text-slate-400" : "text-[#111827]"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => toggleCheck(m, i, e.target.checked)}
                                  className="mt-0.5 h-4 w-4 accent-[#0e7c55] cursor-pointer shrink-0"
                                />
                                <span>{t}</span>
                              </label>
                            );
                          })}
                        </div>

                        <div>
                          <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                            Comments / Bug Notes / Document IDs (Auto-saved for team):
                          </label>
                          <textarea
                            value={ms.comment || ""}
                            onChange={(e) => setComment(m.id, e.target.value)}
                            placeholder="Write test notes, invoice/journal IDs, or bugs found..."
                            className="w-full min-h-[64px] rounded-xl border border-[#dceae3] bg-white p-2.5 text-xs font-medium outline-none focus:border-[#0e7c55]"
                          />
                        </div>

                        <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#0e7c55]">
                          <CheckCircle2 size={14} />
                          <span>{m.nextHint}</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        ))}
      </main>
    </div>
  );
}
