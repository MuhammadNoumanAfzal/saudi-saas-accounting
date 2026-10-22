# Bank Statement Import And Matching

## Deployment
Apply `lib/db/migrations/20261003_bank_statement_import.sql` before deploying the backend. It was applied to the configured workspace database. Migration is additive/rerunnable; no existing journal amounts are changed. Run `pnpm install --frozen-lockfile` and build the API/frontend normally.

Tables: `bank_import_batches`, `bank_statement_transactions`, `bank_statement_events`. Unique constraints protect the bank fingerprint and one-to-one journal-line assignment. Matched lines have restrictive foreign keys so financial workflows cannot silently delete them.

## UI Flow
1. Open Banking and select an active cash/bank account in the current branch.
2. Click Import statement. Select a UTF-8 CSV or XLSX (2 MB maximum).
3. Choose CSV delimiter before upload: comma, semicolon or tab. XLSX uses the first worksheet and requires plain values, not formulas/rich text/hyperlinks.
4. Map date, optional description/reference and either signed amount OR bank debit/credit columns. Choose an explicit date format.
5. Bank debit means withdrawal (negative); bank credit means deposit (positive). Signed amount means positive inflow/negative outflow. Amount decimals use dots; comma thousands separators are supported.
6. Validate mapping. Page through the server preview. Fix invalid source rows and upload again. The import rejects the entire batch if any row is invalid; it never partially imports valid rows from an invalid file.
7. Confirm import. Duplicate rows are skipped and reported; repeated confirmation does not import twice. A revision check prevents confirming a preview remapped in another session.
8. Run Auto-match. Inspect the unmatched queue; ambiguous candidates remain unmatched. Auto-match requires exact signed amount, same bank/branch, a date within three days, and exact normalized reference. Without a reference, only an exact date is eligible. Both the transaction and the journal line must have one eligible counterpart. Each call processes up to 200 safe matches; repeat for larger batches.
9. Use the link icon to select an eligible posted journal line. Candidate search returns up to 100 nearby movements. For a deliberate match outside three days, paste the known journal line ID; ownership, branch, signed amount and reconciliation state are still checked server-side.
10. Unmatch a normal match with the unlink icon. Reconciliation flags clear and the event remains in history. Existing reconciliation checkboxes cannot detach a statement-linked line.
11. For an unmatched bank fee/interest/simple adjustment, choose the plus icon, search/select an active counter account and confirm. The journal posts and matches in one transaction. Repeat requests cannot post a second adjustment.
12. Review Import batch logs for file, status, counts, duplicates and upload date. History icons show matching/unmatching actor/time/line events.

## Bounds And Security
- Limits: 2 MB file, 2000 data rows, 50 columns, 4000 characters per source cell; 1000-character descriptions and 200-character references.
- XLSX ZIP contents are inspected and streamed to verify declared and actual expansion sizes; total expansion limited to 20 MB / 200 ZIP entries. Encrypted archives and suspicious compression ratios are rejected.
- Frontend uploads the File directly, without parsing/loading workbook rows. Preview, transactions, batch logs and counter-account search are paginated on the server and cached with scope-specific React Query keys.
- Only owners/admins/accountants may mutate imports/matches. Organization membership and active bank/branch ownership are checked server-side.
- Imports, matching and journal adjustments use transactions and accounting advisory locks. Unique fingerprints and matched-line indexes remain the final race protection.
- Raw staging rows are cleared on successful commit. Preview/batch metadata and normalized rows remain for audit. Set a reviewed retention policy for abandoned previews and bank financial data before large-scale deployment.

## Accounting Limits
- This phase is SAR-only; bank accounts currently do not have a currency field. Do not import foreign-currency statements into SAR ledgers.
- Fingerprint is SHA-256 of bank account + date + exact signed amount + normalized reference. Identical legitimate same-day transactions without distinct references collide by design; add a stable distinguishing reference in the source rather than forcing duplicate insertion.
- No many-to-one, one-to-many, amount tolerances, FX conversion or automatic fee differences. These need explicit later workflows.
- Adjustment journals reject bank and control accounts (including AR/AP). Invoice/bill payments must be posted through their payment allocation workflow.
- Simple adjustments do not calculate VAT or split tax automatically. Use the accounting workflow for VAT-bearing/multi-line adjustments.
- An adjusted row cannot be unlinked as if it were an ordinary match. A dedicated immutable journal-reversal workflow is still needed for reversing bank adjustments; do not delete/detach and repost them.
- Matching never changes invoice/bill payment status. It reconciles existing posted movements only.

## Validation Checklist
- CSV quoting, BOM, Arabic descriptions, selected delimiters; XLSX date cells and first worksheet.
- Empty/malformed files, encrypted/corrupt/formula XLSX, oversized/compression-expansion files, over 2000 rows, invalid/leap dates and decimal precision.
- All-or-nothing invalid import; rollback when inserting/committing fails; stale preview revision; duplicate within file and across repeated/overlapping imports.
- Correct bank withdrawal/deposit direction. Zero amounts and simultaneous debit/credit are rejected.
- Auto-match unique candidate, duplicate amount ambiguity, shared candidate ambiguity, missing references, dates outside three days, already-reconciled lines.
- Cross-organization/bank/branch IDs, unauthenticated and read-only users; manual match wrong signed amount or already linked line.
- Match -> unmatch -> rematch events; checkbox detachment blocked.
- Negative fee adjustment debits expense/credits bank; positive interest debits bank/credits income. Repeat adjustment creates one journal only; invalid control/bank counter accounts rejected.
- Page/filter/search queues and batch logs; switch organization/branch/bank and confirm cached rows never cross scopes.
- Test two browser sessions confirming/matching the same row; unique constraints or locks must prevent duplicate posts/matches.

Automated tests use temporary PostgreSQL tables and roll back without changing business records:
```powershell
pnpm --filter @workspace/api-server exec vitest run src/lib/bankImportParser.test.ts src/lib/bankStatementService.test.ts src/routes/bankStatements.test.ts --fileParallelism=false
```

## Verification Completed
- Focused automated suite: 16 tests passed across parser, PostgreSQL service, and HTTP routes.
- Frontend and backend production builds passed. Existing project-wide typecheck issues outside this module remain.
- Real import-preview component tested with synthetic API responses at desktop 1366x900 and mobile 390x844: mapping/validation enabled confirmation, no page errors, no page-wide overflow. This is not an authenticated live bank import test.
- Re-run browser QA with the frontend on port 5176: `node artifacts/api-server/scripts/bank-import-ui-qa.mjs`. Screenshots are in `output/bank-qa/`.
- Start with `output/bank-import-sample.csv` in a test organization/bank only. Create a matching posted receipt first to exercise auto-match; the sample alone does not create a customer payment.

## API Routes
All routes below are under `/api/organizations/:organizationId/banking/accounts/:bankAccountId`:
- POST `/imports`: raw file, Content-Type application/octet-stream; URL-encoded X-File-Name header; optional delimiter query.
- GET `/imports`: paginated batch logs.
- GET `/imports/:batchId`: paginated raw/mapped preview with revision.
- PATCH `/imports/:batchId/mapping`: `{mapping:{date:0,reference:1,amount:2,dateFormat:"YYYY-MM-DD"}}` (zero-based column indices).
- POST `/imports/:batchId/commit`: `{revision:1}`.
- GET `/transactions`: status ALL/UNMATCHED/MATCHED/ADJUSTED, search, page/pageSize.
- POST `/auto-match`.
- GET `/transactions/:transactionId/candidates`: up to 100 candidates.
- POST `/transactions/:transactionId/match`: `{lineId:"uuid"}`.
- POST `/transactions/:transactionId/unmatch`.
- GET `/adjustment-accounts`: paginated search.
- POST `/transactions/:transactionId/adjustment`: `{counterAccountId:"uuid"}`.
- GET `/transactions/:transactionId/events`: paginated audit events.
