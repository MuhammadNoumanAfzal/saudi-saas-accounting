# Phase C: Accounting Period Closing

## Policy

- Owners/accountants define periods. Only accountants review; only owners close/reopen. Admins cannot close/reopen.
- Reopening clears review and requires a new accountant review before another close.
- Definitions cannot be edited/deleted. Check scope and dates carefully before creation.
- Organization locks cover all branches. Branch locks cover that branch and conservatively block unscoped postings.
- Entry, posting and captured original dates must be open. Re-dating drafts cannot bypass locks.
- Reversals require both original and reversal dates open. Existing bank-specific locks still apply after general reopening.
- New current-period payments/notes may reference historical invoices; their own posting/origin dates are checked.
- Drafts, reporting/export and gateway processing of already posted invoices remain separate.
- Unreconciled balances, failed/uncertain ZATCA jobs, failed recurring runs, drafts and legacy statuses are advisory warnings requiring owner acknowledgement, not automatic blockers.

## Deployment

Apply `lib/db/migrations/20261004_accounting_periods.sql` before running the updated API. Do not replace SQL trigger installation with schema push.
The additive migration captures surviving document/journal dates without changing amounts or statuses. It cannot reconstruct date edits predating migration. Use a maintenance window for large datasets: initial capture scans existing documents.
An organization-scoped advisory lock plus mutex write serializes close/post transactions and rejects stale repeatable-read snapshots. HTTP 409 serialization conflicts require refreshing and retrying with the same key.

## API

Base: `/api/organizations/:organizationId/accounting/periods`.
- GET base: `branchId=all&page=1&pageSize=25`; current branch is also supported.
- GET `/:periodId`: checklist and paginated immutable history.
- POST base: name, startDate, endDate, reason.
- POST `/:periodId/review`, `/close`, `/reopen`: current version and reason; closing accepts acknowledgeWarnings.
- Mutations require UUID `Idempotency-Key`. Identical retries replay; altered details with the same key fail.
- Membership, accounting entitlement, branch ownership and roles are server-enforced.

## Manual Test Flow

1. Create owner and separate accountant memberships. Open Accounting > Accounting Periods.
2. Owner/accountant creates a test period with correct dates, reason and branch/organization scope.
3. Confirm owner cannot review and cannot close an unreviewed definition.
4. Accountant reviews; owner checks warnings, acknowledges them and closes with reason.
5. Attempt invoice/bill issuance, expenses, notes, customer/supplier payments, manual journals, bank adjustments and fees in the closed dates. Each must fail without partial postings, payment or reconciliation changes.
6. Re-date a draft from the closed range into an open range. Its captured origin must still block posting.
7. Create a new document in an open period: one balanced journal must post. Pay an older invoice in an open current period without changing its original posting.
8. Reverse an adjustment with original or reversal dates closed: fail atomically; preserve the original posted journal.
9. Verify another branch stays open, foreign scope is rejected and unscoped postings cannot bypass a branch closure.
10. Verify read/export and draft access. Recurring generation must remain draft-only.
11. Accountant/admin cannot reopen. Owner reopens with reason; audit shows actor, role, time, reason and version. Review again before reclose.
12. Replay the same request key: one transition. Stale versions or changed payloads must fail.
13. Race close against posting: posting committed first may survive; close committed first blocks posting. Never rewrite financial history.
14. Confirm reopening a general period does not remove an independent bank-specific lock.

## Automated Tests

Root: `node --env-file=.env artifacts/api-server/scripts/accounting-period-qa.mjs`.
API directory: `node --env-file=../../.env node_modules/vitest/vitest.mjs run src/lib/accountingPeriods.test.ts --fileParallelism=false --hookTimeout=120000`.
UI (frontend on 5176): `node scripts/accounting-period-ui-qa.mjs` from API directory.

Tests use isolated disposable schemas and synthetic UI data. Trigger coverage does not replace authenticated end-to-end acceptance of every posting route. No fiscal-year profit transfer or historical discrepancy repair is included.
Full repository type checking still has existing unrelated failures. Passing bundles are not accountant or production sign-off.
