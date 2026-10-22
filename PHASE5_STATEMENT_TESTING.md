# Advanced Party Statements

## Delivered
- Existing customer/supplier statement endpoints now accept startDate, endDate, currency, page, pageSize, overduePage, unappliedPage and format (json/csv/xlsx/pdf).
- Server-side posted AR/AP control-line balances, opening balances, deterministic running balances, five aging buckets and separate overdue/unallocated-credit sections.
- Every lookup is organization/branch scoped. Dates use Asia/Riyadh; the end date includes the entire day.
- Customer positive balance means receivable; supplier positive balance means payable. Supplier running balance is credits minus debits.
- Currencies are not combined or converted. Null due dates and future due dates are current. The oldest bucket is strictly greater than 90 days; day 90 belongs to 61-90.
- Linked posted credit notes reduce original document aging; debit notes retain their own due date. Draft journals and reversed/cancelled journals are excluded.
- Issued documents with missing postings are flagged rather than silently synthesized into the ledger.
- Transactions, overdue documents and credits are paginated independently. Exports contain the full selected period, not only the displayed page.
- Genuine XLSX files, formula-safe CSV and server PDFs with Arabic fonts. Exports are bounded: 1000 rows/section for PDF; 5000 for CSV/XLSX, otherwise 422 (never silently truncated).

## Migration
Apply lib/db/migrations/20261003_advanced_party_statements.sql before deploying the backend. It adds journal line party_id/statement_currency and reporting indexes without changing financial amounts. It was applied to this workspace's configured database.

For very large production tables, schedule index creation in a maintenance window or use reviewed concurrent CREATE INDEX commands outside a transaction.

## Opening Balances And Advances
Historical invoice/bill postings and receipts are inferred from source documents. Manual journal lines can additionally contain partyId and statementCurrency. Party ownership/role and control account mapping are validated; the journal is balanced exactly and saved atomically.

For an opening customer receivable, debit 10300 with the customer partyId and credit the approved opening-equity account before the statement start date. Supplier payable: credit 20100 with supplier partyId and debit the approved opening-equity account.

Party attribution is currently supported through the journal API; the existing manual-journal editor does not yet expose a party selector. Historical unattributed manual AR/AP lines cannot reliably be assigned to a party and are excluded. Do not guess or backfill them without accountant review.

Unallocated credits show document overpayments, unlinked credit notes, and net negative attributed manual control-account movements. Individual advance-payment allocation/refund workflows are not implemented in this phase. Manual opening balances have no document due date and therefore do not enter invoice aging; review closing balance alongside document aging and unallocated credits.

## Test Flow
1. Open Customer Statement or Supplier Statement. Search/select a party, set date range and currency, then Apply.
2. Verify opening balance against posted movements before startDate. Customer closing = opening + period debit - period credit; supplier closing = opening + period credit - period debit.
3. Record a partial payment. Refresh: balance and outstanding aging must decrease only as of its entry date.
4. Test due-date ages 0, 1, 30, 31, 60, 61, 90, 91. An invoice due today remains current.
5. Issue a linked credit note and debit note; verify posted credit reduces original aging and debit appears separately.
6. Set an end date before a receipt. The later receipt must not reduce historical aging or balance.
7. Page through all sections; totals remain unchanged and running balances continue across pages.
8. Switch branch, party, currency and organization. No rows or cached results from previous scopes should appear.
9. Download CSV/XLSX/PDF; compare totals and all period rows. Check Arabic, formulas entered in descriptions, long descriptions, and PDF pagination.
10. Test foreign party IDs (404), foreign organization (403), no auth (401), invalid/reversed dates and pagination (400), oversize export (422).

Automated tests use temporary PostgreSQL tables and roll back. No business records are modified:
```powershell
pnpm --filter @workspace/api-server exec vitest run src/lib/partyStatement.test.ts src/lib/partyStatementHandler.test.ts src/lib/invoicePdf.test.ts --fileParallelism=false
```

Remaining scope: dedicated advance-payment allocation/refunds, party selector in the manual journal editor, foreign-exchange conversion/revaluation, and historical document-status reconstruction when cancellation removes or changes journal postings. Statements reflect surviving posted journals; immutable reversal history is required for full historical audit reporting.
