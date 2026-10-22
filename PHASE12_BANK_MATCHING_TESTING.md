# Phase 12: Reviewed Bank Matching

## Scope and Existing Behavior

The CSV/XLSX importer, duplicate detection, exact one-to-one matching, ambiguous-candidate safeguards, manual reconciliation, and immutable adjustment reversals are retained.

New: reviewed matching groups, signed two-decimal allocations, one-to-many/many-to-one settlement, partial amounts, explicit fee journals, group unmatching with immutable fee reversal, and bank-account currency metadata.

Matching is reconciliation of posted bank movements, not a replacement for recording invoice/bill payments. It does not change receivables, payables, payment allocations or invoice status. Record those payments through the existing payment flow first.

## Deployment

1. Back up the database and test on a staging copy.
2. Apply after the existing bank import/reversal/approval migrations:

```powershell
node --env-file=.env artifacts/api-server/scripts/apply-bank-matching.mjs
pnpm exec tsc -b lib/db lib/platform-core
pnpm --filter @workspace/api-server build
pnpm --filter @workspace/saudi-accounting build
```

3. Restart the backend and deploy the frontend together. Do not use schema push as a substitute for the migration: SQL triggers enforce accounting invariants.

The migration is additive. Existing posted journals, matches and statement amounts are not rewritten. It has bounded lock/statement timeouts; retry during a quiet deployment window if locks prevent application.

## Manual Flow

Use an owner/admin/accountant in a Premium or Enterprise organization. Select one branch and an active SAR bank account at `/accounting/banking`. Under bank statements, open **Reviewed groups**.

1. One-to-many: import a +100.00 receipt and record posted bank movements +40.00/+60.00. Select the receipt and both movements. Enter a review reason; confirm only at a 0.00 difference. Verify one confirmed group, two reconciled lines, and GROUP_MATCHED in the statement filter.
2. Many-to-one: import +40.00/+60.00 and select one +100.00 bank movement. Confirm and inspect all members in group history.
3. Partial: allocate +40.00 of a +100.00 statement to +40.00 of a +100.00 movement. Both have 60.00 remaining. The statement appears under PARTIAL, the line remains incomplete, and the reconciliation summary includes the allocated 40.00. Confirm a second group for the remainder.
4. Unmatch the first partial group with a reason. Its history remains, the second group remains active, and only 40.00 becomes available again. Rematching requires a fresh request key and explicit review.
5. Fee: match statement +100.00 to posted movement +111.50. Enable the fee, enter net 10.00, recoverable VAT 1.50, an expense account, Input VAT Recoverable account 10400, supporting bank tax-invoice reference and an open posting date. Confirm only at zero difference. Verify Dr expense 10.00 / Dr input VAT 1.50 / Cr bank 11.50.
6. Payment-direction fee: statement -111.50 and ledger -100.00 use the same explicit 10.00+1.50 fee. No difference is automatically written off.
7. Unmatch the fee group with a reason and reversal date. Verify an equal opposite journal, preserved original postings, and both fee-bank lines reconciled as a zero-net offset pair. Original receipt/payment movements become available again.
8. Compare VAT return Box 6 before/after the fee and reversal. The aggregate follows journal posting dates: a later-period reversal offsets VAT in that later period, not by deleting earlier history.

## Validation Checklist

- Anonymous, foreign organization, wrong branch, read-only mutation and Plus-plan group API access must be denied.
- Duplicate items, >50 selections per side, zero amounts, over-allocation, mixed receipt/payment directions and fractional cents must fail.
- Repeat identical request key/payload returns the same group. Changed payload with that key conflicts.
- Two browser tabs trying to allocate more than the remaining amount must not both succeed.
- Existing auto-match, individual adjustment and manual reconciliation cannot consume partially allocated items.
- Group unmatch is atomic, reason-required and repeat-safe. It never clears unrelated group allocations.
- Fee VAT requires an explicit supported amount and tax-invoice reference; no VAT eligibility is inferred from a bank statement alone.
- Closed bank adjustment periods block fee creation/reversal, preserving all matching state on failure. Configure period locks before testing month-close behavior.
- Posted fee journals and allocation history cannot be edited/deleted; no reversal reposts the original adjustment.
- Pagination, search, loading, empty/error states, mobile scrolling, branch/account switching and selected-allocation removal work.
- SAR/USD/EUR/GBP/AED metadata is available. Currency changes after imports or posted activity fail. Foreign-currency imports, matching and bank postings remain disabled; no exchange-rate conversion is inferred.

## Automated Checks

```powershell
cd artifacts/api-server
node --env-file=../../.env node_modules/vitest/vitest.mjs run src/lib/bankMatchingAmounts.test.ts src/lib/bankMatchingGroups.test.ts src/lib/bankStatementService.test.ts src/lib/bankImportParser.test.ts src/routes/bankStatements.test.ts src/lib/planAccess.test.ts --fileParallelism=false
node scripts/bank-matching-ui-qa.mjs
```

The service tests use disposable isolated PostgreSQL tables and actual concurrent connections. UI QA uses the real component with synthetic API responses and no financial data. Screenshots are under `artifacts/api-server/output/bank-matching-qa`.

## Limits and Sign-Off

- Fees require full remaining allocations within that group; partial fee apportionment is intentionally rejected.
- Groups are reconciled sets, not a per-invoice settlement graph. Ambiguous advanced matches require human selection; no combinatorial auto-confirmation was added.
- Recoverable fee VAT supports explicit 15% or zero amounts only. Nonrecoverable VAT belongs in the expense amount, not account 10400. Retain supporting tax invoices and have an accountant confirm eligibility. See [ZATCA Input Tax Deduction guideline](https://www.zatca.gov.sa/en/HelpCenter/guidelines/Documents/Input%20Tax%20Deduction.pdf).
- Existing full-report scalability and tax-category behavior outside fee matching are not redesigned in this phase. Reconcile broader VAT/ledger reports during staging sign-off.
- No FX settlement, realized/unrealized exchange differences, automatic write-offs, cross-branch netting or invoice-payment creation is enabled.
- Successful builds and synthetic browser checks are not production certification. Obtain multi-user staging, bank-statement and accountant sign-off before live use.
