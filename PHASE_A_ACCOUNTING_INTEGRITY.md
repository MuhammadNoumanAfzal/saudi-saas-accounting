# Phase A: Accounting Integrity Verification

## Scope and Findings

The existing system already had exact bill/manual-journal calculations, approval-controlled
bill/journal posting, linked credit/debit notes, durable ZATCA evidence, and immutable bank reversals.

This audit found and repaired:
- Receipt/payment balances checked outside the posting transaction.
- Supplier payments counted only default cash/bank codes.
- Invoice issue posting and status changes committed separately.
- Draft invoice header/line edits committed separately.
- Floating-point invoice/note/payment arithmetic.
- Expense headers surviving failed postings; financial edits replacing posted journals.
- Missing durable retry identity for receipts, supplier payments and posted expense creation.
- Missing general deferred journal balance and posted-history database safeguards.

Existing financial amounts were not rewritten, deleted, backfilled or automatically attributed.

## Posting Trace

| Source | Debit | Credit | Attribution |
| --- | --- | --- | --- |
| Issued invoice / debit note | 10300 receivable | 40100 revenue + 20200 output VAT | Customer on 10300 |
| Credit note | 40100 revenue + 20200 output VAT | 10300 receivable | Original customer on 10300 |
| Customer receipt | Selected owned cash/bank asset | 10300 receivable | Customer on 10300 |
| Received bill | 50500 expense + 10400 input VAT | 20100 payable | Supplier on 20100 |
| Supplier payment | 20100 payable | Selected owned cash/bank asset | Supplier on 20100 |
| Paid expense | 50500 expense + 10400 input VAT | Selected cash/bank asset | Immediate expense, not an AP payment |
| Manual journal | Explicit validated accounts | Explicit validated accounts | Party allowed only on matching AR/AP role |
| Bank correction/reversal | Existing reviewed opposite-posting flow | Existing reviewed opposite-posting flow | Original history retained |

Cash and bank balances come from posted lines, not a mutable account balance field.
Automatic invoice/note/bill/expense/payment postings are SAR-only; no implicit FX conversion.

## Transition Matrix

| Action | Allowed precondition | Result |
| --- | --- | --- |
| Edit invoice/note financial fields | Unposted draft, locked in transaction | Draft remains draft |
| Issue invoice/note | Draft; valid exact lines, totals and party | One posted source journal + Issued atomically |
| Cancel invoice/note | Draft only | Cancelled, no posted journal deletion |
| Receive bill | Draft; required approvals satisfied | One journal + Received atomically |
| Cancel/delete bill | Unposted draft; approval-history restrictions apply | No deletion of posted history |
| Record payment | Issued/received unpaid document, consistent source posting | Partial/Paid from exact posted control-account movements |
| Submit/clear/report ZATCA | Existing durable submission pipeline | Gateway/queue evidence; not an arbitrary manual status |
| Edit/delete paid expense | Not allowed | Reviewed opposite journal and separate corrected expense required |
| Change posted journal/financial lines | Not allowed | Separate reversal/adjustment journal |
| Reconciliation metadata | Existing authorized reconciliation workflow | Financial amounts unchanged |

Legacy invoice status strings are retained for API compatibility. Invoice detail additionally
returns documentStatus and paymentStatus. ZATCA identity, acceptance and uncertain outcomes
remain separate durable submission records; payment must not be interpreted as gateway acceptance.
Cleared/accepted invoices cannot be cancelled or financially edited. Use linked notes.
Rejected/uncertain gateway outcomes do not authorize deleting or replacing the source journal.

## API Retry Contract

Customer receipt:
POST /api/organizations/:organizationId/invoices/:invoiceId/payments

Supplier payment:
POST /api/organizations/:organizationId/purchase-bills/:billId/payments

Send a UUID Idempotency-Key header (or idempotencyKey in the body).
Reuse the same key AND payload after a timeout or uncertain response.
A successful replay returns the existing effect, including after the document becomes Paid.
Changed details using the same key return a conflict.

Example JSON:
{
  "amount": "40.00",
  "accountCode": "10200",
  "paymentDate": "2026-10-04",
  "referenceNumber": "TRANSFER-001"
}

The invoice/bill UI retains a payment attempt key across failures; a different payload creates
a different attempt. Posted expense creation also requires a UUID retry key, sent by its UI.
These UI keys survive in-component retries, not browser reloads. API callers must persist them
for recovery across sessions; invoice/bill journal history must be checked before a new attempt.

Bank/cash account must be active, asset type, SAR and owned by the organization/branch.
Historical standard 10100/10200 accounts are supported if no bank-account record exists.
Overpayments are rejected; advances/refunds require their own later workflow.

## Read-Only Discrepancy Audit

Owner/admin/accountant only, through normal authentication, module/plan and branch middleware:

GET /api/organizations/:organizationId/accounting/integrity-audit?scope=documents&page=1&pageSize=25
GET /api/organizations/:organizationId/accounting/integrity-audit?scope=journals&page=1&pageSize=25

Continue while hasMore is true. pageSize maximum is 100.
Documents: missing/unexpected/duplicate postings, totals, malformed journals and unattributed AR/AP.
Journals: manual/source/payment/reversal balance checks, foreign party ownership and orphan sources.
One primary issue is returned per row; review underlying lines for additional discrepancies.

The endpoint never writes or repairs. It is not a complete trial-balance certification,
payment-allocation audit, historical aging reconstruction, or automatic audit sign-off.
No audit UI screen has been added in this phase.

## Automated Verification

Verified in this implementation run: 60 unique focused/regression cases passed across
the suites below. The added journal-audit assertion also passed on a targeted rerun.
Both backend and frontend production builds passed. Filtered TypeScript checks reported
no errors in the affected files; this is not a claim that repository-wide type checking is clean.
Frontend builds retain existing sourcemap and bundle-size warnings.
Updated backend health returned ok; frontend returned HTTP 200 at http://localhost:5176.
No signed-in browser acceptance or live taxpayer gateway certification was performed.

Focused files:
- src/lib/accountingMoney.test.ts
- src/lib/accountingPayments.test.ts
- src/routes/invoice-notes.test.ts
- src/lib/documentApprovals.test.ts
- src/lib/bankMatchingGroups.test.ts
- src/lib/zatcaAcceptance.test.ts
- src/lib/zatcaSubmission.test.ts

Database integration fixtures use disposable isolated schemas. Tests do not delete posted public history.
Payment coverage includes partial/full settlement, exact custom-bank supplier totals, retry replay,
changed-key conflicts, concurrent overpayments, ownership, inactive accounts, injected rollback,
deferred balance constraints, posted invoice/journal immutability and issued credit deductions.

Commands, from artifacts/api-server:
node --env-file=../../.env node_modules/vitest/vitest.mjs run src/lib/accountingMoney.test.ts src/lib/accountingPayments.test.ts src/routes/invoice-notes.test.ts --fileParallelism=false

Production builds, from repository root:
pnpm --filter @workspace/api-server build
pnpm --filter @workspace/saudi-accounting build

Migration: lib/db/migrations/20261004_accounting_integrity.sql.
Applied additively to the connected development database. Apply through the reviewed deployment
migration process before deploying this backend to another environment; never use a destructive reset.

## Accountant Sign-Off Checklist

1. Create a 100.00 net / 15.00 VAT invoice. Issue twice concurrently: exactly one 115.00 journal.
2. Confirm customer receivable 115.00, revenue 100.00 and output VAT 15.00.
3. Receive 40.00, then 75.00 through different cash/bank accounts. Confirm Partial then Paid.
4. Retry the first payment with its original key: no added receipt or bank movement.
5. Try two concurrent 80.00 receipts against a fresh 115.00 invoice: only one succeeds.
6. Reject 0, negative, fractional cents, invalid dates, wrong branch/org and inactive accounts.
7. Repeat the settlement checks on a supplier bill using a custom mapped bank account.
8. Issue a linked credit note. Check opposite revenue/VAT/AR postings and the reduced payable receipt amount.
9. Try to change/cancel/delete an issued, partially paid or accepted invoice: financial history remains unchanged.
10. Save an expense and retry it. Confirm one source, one journal, exact VAT and the selected bank credit.
11. Inject a failure after journal insertion: document/payment status and all financial rows roll back.
12. Review manual-journal account/party attribution; verify deferred total checks and approval requirements.
13. Confirm approval edits invalidate approval and duplicate posting does not create a second journal.
14. Confirm bank adjustment reversal retains original and equal-opposite history and reconciliation state.
15. Confirm rejected/uncertain ZATCA submissions retain payload and evidence, never show false acceptance.
16. Run both audit scopes for every authorized branch. Review findings before any accountant-approved repair.
17. Compare customer/supplier statements and bank movements to these exact journals and a trial balance.
18. Complete official ZATCA environment acceptance separately; unit tests/build success is not certification.

## Remaining Release Gates

- General fiscal-period closing/reopening is Phase C; existing bank period locks are not a general ledger close.
- Posted expense corrections currently require reviewed manual opposite entries; no linked expense reversal UI.
- Manual-journal and purchase-bill creation still need a durable creation-request retry contract; posting an existing
  document is protected, but a client retry creating a new document can create a second distinct document.
- UI retry persistence across browser reloads and a searchable payment-attempt recovery view remain.
- Comprehensive historical payment/source-control-account discrepancy reconciliation and accountant sign-off remain.
- Advance allocations, refunds, unapplied balances and manual party-selector polish belong to Phase E.
- Complete report/PDF decimal rendering and large historical/reporting query review belong to Phase B.
- Existing repository-wide TypeScript issues and frontend chunk-size warnings need the separate stabilization phase.
- Live ZATCA and signed-in browser/end-to-end acceptance must be performed with the correct taxpayer credentials.

This is a verified set of accounting integrity repairs, not a declaration that every production release gate is closed.
