# Phase B: Accurate and Scalable Reports

## Source of Truth

| Figure | Authoritative records | Recognition and sign |
| --- | --- | --- |
| Trial balance | Owned account lines of POSTED journals | Cumulative debit-minus-credit through cutoff; net balances on debit or credit side |
| Profit and loss | POSTED revenue/expense account lines | Period credit-minus-debit revenue; debit-minus-credit expenses; 50100/COST_OF_SALES is cost of sales |
| Balance sheet | Cumulative POSTED asset/liability/equity lines | Actual balances plus unclosed revenue-minus-expense earnings, never an equality plug |
| Account ledger | POSTED lines of the selected owned account | Opening before start; all-period totals; natural-sign running balance calculated before pagination |
| Customer/supplier statements | POSTED 10300/20100 control lines | Linked document movements and attributed non-document journals, including immutable reversals |
| VAT totals | POSTED 20200/10400 lines | Period output credit-minus-debit and input debit-minus-credit |
| VAT taxable categories | Details of uniquely linked posted invoices/bills/expenses and bank-fee groups | Signed credit notes; debit notes positive; immutable fee reversals negative |

Document headers are metadata, not an additional financial balance source.
Draft-only documents/journals do not affect totals. A posted journal survives a later document status change.
Payments count on journal entry date, not invoice date or today's PAID status.
Opening balances require real posted opening journals; the old invented SAR 25,000 cash/capital is removed.
Inactive accounts with surviving postings remain included.
No posted documents, journals or financial amounts were rewritten or repaired by this phase.

## Scope and Dates

- Membership, module/plan access and report roles are enforced server-side. Owners, admins, accountants and viewers can read reports.
- Account IDs must belong to the organization. Branch-restricted membership wins over client-provided branch selection.
- Active branch is resolved through existing branch preferences. Owners/admins may request `branchId=all`; other users cannot use this to bypass scope.
- Dates use Asia/Riyadh calendar boundaries: inclusive start, exclusive midnight after end.
- JSON and exports use the same filters and calculation functions.
- Default range is January 1 through today in Riyadh; explicit `asOfDate` controls trial balance and balance sheet.
- Currency selects `journal_entry_lines.statement_currency`. There is no implicit FX conversion or consolidation.
- Party source documents and journal lines must agree on currency. Mismatched issued documents are flagged for review rather than relabelled.
- Report totals and history diagnostics use one repeatable-read, read-only database transaction.

## API

GET under `/api/organizations/:organizationId`:

- `/accounting/trial-balance`
- `/reports/profit-and-loss`
- `/reports/balance-sheet`
- `/reports/zatca-vat-return`
- `/reports/account-ledger?accountId=<uuid>`
- `/reports/ledger-accounts` (bounded account picker)
- `/reports/customer-statement?customerId=<uuid>`
- `/reports/supplier-statement?supplierId=<uuid>`

Common filters: `startDate=YYYY-MM-DD`, `endDate=YYYY-MM-DD`, `currency=SAR`, `branchId=<uuid>`.
Balance sheet/trial balance also accept `asOfDate`.
Ledger/picker pagination: `page=1&pageSize=25`, max page size 100.
Exports: `format=csv|xlsx|pdf`; PDF requires `server_pdfs`.
Ledger and party exports include the whole filtered period, not just the visible page.
More than 5,000 transaction rows for CSV/XLSX or 1,000 for PDF returns 422 with no silent truncation.
Chart-based financial summaries are bounded at 5,000 accounts.
CSV cells are escaped and formula-neutralized; Excel is a real XLSX with exact monetary text; PDF uses the existing server engine/fonts.
Generic unsafe HTML/fake-XLS exports and browser-print-only report actions were replaced.

## Query Counts and Measured Plans

Financial data: one aggregate/ledger/VAT query plus one history-diagnostic query, independent of document count.
There is also a transaction SET, BEGIN/COMMIT and existing membership/plan/branch resolution work; these are not included in the two financial SELECT count.
Party statements: one ownership/party lookup plus one aggregated SQL snapshot; no per-transaction queries.
Account picker: one SQL snapshot for paginated rows and total.
React Query keys contain organization, branch, dates, currency, account and page. Filter edits apply explicitly; default report stale time is 60 seconds.
Refresh after posting if viewing a cached report; broad immediate mutation invalidation was not added in this phase.
Rows are calculated and paginated in SQL; only bounded account aggregates are assembled with exact BigInt arithmetic on the server.

EXPLAIN ANALYZE/BUFFERS on isolated temporary tables, 10,000 additional journals / 20,000 lines, measured run:

| Query | Planning | Execution | Local buffer hits |
| --- | --- | --- | --- |
| Aggregate | 0.769 ms | 28.890 ms | 423 |
| Ledger | 0.639 ms | 45.977 ms | 298 |

These are database execution measurements on a synthetic fixture, not end-to-end latency or a production SLA.
Existing branch/status/date and account indexes are retained. Additive organization/status/date and account/currency/journal indexes support organization-wide cutoffs and currency-scoped account scans.
Migration: `lib/db/migrations/20261004_reporting_indexes.sql`, applied to the connected development database without financial-row changes.
For a large production database, deploy equivalent CREATE INDEX CONCURRENTLY statements outside a transaction during a reviewed maintenance rollout.
Deep offset pagination and full-history openings still require database work. Benchmark your real distribution/retention before setting an SLA.

## Automated Verification

From repository root:

```powershell
pnpm --filter @workspace/api-server build
pnpm --filter @workspace/saudi-accounting build
```

From `artifacts/api-server`:

```powershell
node --env-file=../../.env node_modules/vitest/vitest.mjs run src/lib/financialReports.test.ts src/lib/financialReportHandler.test.ts src/lib/partyStatement.test.ts src/lib/partyStatementHandler.test.ts --fileParallelism=false --hookTimeout=60000 --disableConsoleIntercept
node scripts/report-ui-qa.mjs
```

Tests use temporary tables inside rollback transactions, not live financial history.
Coverage: exact large decimals, no invented balances/equality plug, balanced trial/balance sheet, draft exclusion, future payments, credit/debit notes, VAT categories/fees/reversals, manual unclassified VAT, branch/currency/organization isolation, stable page running balances, bounded exports, CSV escaping, real XLSX and readable server PDF.
UI QA renders the real report component with synthetic API responses at desktop 1366px and mobile 390px. It checks pagination requests, runtime errors and page overflow.
Screenshots: `artifacts/api-server/output/report-qa/`.

## Manual Accountant Sign-Off

1. In a test organization/branch, post a real opening journal: bank debit 100, capital credit 100.
2. Issue a standard invoice: net 100, VAT 15, receivables 115. Confirm a draft copy has no report impact.
3. Record a payment of 40 with a later date. Before that date AR must still be 115; afterward AR is 75 and bank is 140.
4. Post a linked credit note: net 20, VAT 3. AR becomes 52, revenue 80, output VAT 12.
5. Post a debit note: net 10, VAT 1.50. AR becomes 63.50, revenue 90, output VAT 13.50.
6. With no other entries, bank 140 + AR 63.50 = assets 203.50; output VAT liability 13.50 + capital 100 + unclosed earnings 90 = 203.50.
7. Post a purchase bill and supplier payment on different dates. Check supplier control movement, historical payable balance and input VAT against the journal, not current bill status.
8. Post a fee adjustment and its immutable reversal on different dates. Before reversal its amounts remain; afterward opposite postings cancel. Neither posted journal is deleted.
9. Add a manual VAT journal. Confirm control VAT changes and unclassified VAT is visible for review.
10. Post zero-rated/exempt lines. Confirm they do not inflate standard-rated taxable bases.
11. Enter a start date after an opening/payment movement. Confirm opening balance carries forward and the first displayed balance includes it.
12. Create more than 25 movements. Compare the next page's running balance to a complete CSV export and the last row to closing balance.
13. Compare CSV, XLSX and PDF totals to JSON with identical branch/date/currency scope. Narrow ranges when export limits are exceeded.
14. Switch branch and currency. Confirm no stale rows or totals from another scope. Try another organization's account ID: 404.
15. Test viewer read access and disallowed roles/module/plan locks. PDF without its entitlement must be denied by the backend.
16. Review `historyDiagnostics`, party warnings and Phase A's read-only integrity audit. Obtain reviewed instructions before repairing old discrepancies.
17. Ask an accountant to sign off account classification, tax categories, posted openings and reconciled party balances before release.

## Limitations and Release Gates

The connected development database was checked read-only: zero posted journals and zero legacy reversed/cancelled journals. No real tenant financial history could be validated; the automated fixtures are not a substitute for live accountant sign-off.

- Deleted legacy postings and original cancellation timing cannot be reconstructed from current statuses. Diagnostics are conservative review flags, not automatic repairs or proof of complete historical correctness.
- Legacy REVERSED/CANCELLED journal rows are not treated as currently posted; historical ambiguity is flagged.
- VAT is an accrual-style posted-entry reconciliation. Cash-basis returns, domestic/export/import distinctions, reverse-charge classification, prior-period corrections and VAT credit carry-forward are not fully modelled.
- Duplicate linked source journals are excluded from taxable-base classification while actual ledger VAT remains included and a warning is raised.
- VAT `filingReady` remains false. Accountant review is mandatory; missing statutory boxes are not fabricated as zero.
- Form categories were checked against the [official ZATCA Return Filing Manual](https://www.zatca.gov.sa/en/HelpCenter/guidelines/Documents/Return%20Filing%20Manual.pdf). The software's category metadata alone does not establish every statutory box.
- Financial mappings depend on existing account types/subtypes and 10300/20100/10400/20200 control codes. Historical chart classification changes require review.
- Full-repository TypeScript checks still fail in unrelated existing files; changed reporting files have no reported type errors.
- Production builds have an existing frontend bundle-size warning.
- Full tenant-history audit, real-volume deployment benchmarking and accountant sign-off remain required. Passing tests/builds alone is not production certification.
