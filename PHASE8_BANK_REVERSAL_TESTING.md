# Phase 8: Immutable Bank Adjustment Reversal

## Workflow
1. Use a Premium/Enterprise organization with banking enabled and an owner, admin, or accountant membership. Select the intended branch and bank account.
2. Import a small statement and post an adjustment for an unmatched fee or receipt. Record its journal ID and amount.
3. Filter ADJUSTED, select Reverse, enter a reason of 5-1000 characters and a valid posting date no earlier than the original, then confirm.
4. Verify the original journal and amounts remain unchanged. A separate POSTED journal contains exactly opposite postings. Its audit record stores the original journal, reversal journal, reason, actor and timestamp.
5. Verify the item returns to UNMATCHED with its previous matching link cleared. Original and opposite bank lines remain reconciled as a zero-net offset pair; neither can be matched again or manually detached.
6. Open History to inspect the linked journals. History is paginated.
7. To post a replacement, select a counter account and explicitly check the latest-reversal review box. This is a new journal, not an overwrite. Replaying an old request without the latest reversal ID must fail.

## API Contract
Base: `/api/organizations/:organizationId/banking/accounts/:bankAccountId`.
- `POST /transactions/:transactionId/reverse`: `{originalJournalId, reason, date}`. Identical retries return `alreadyReversed`; changed details return 409. A stale original ID cannot reverse a newer adjustment.
- `POST /transactions/:transactionId/adjustment`: `{counterAccountId, afterReversalId?}`. After a reversal, the latest `afterReversalId` is mandatory.
- `GET /transactions/:transactionId/events?page=1&pageSize=25`: paginated audit timeline with journal links and reversal details.
- Owner/admin only: `POST /period-locks` with `{startDate,endDate,reason}`; `GET /period-locks` is paginated. Dates are inclusive. Locks apply to bank adjustments in the selected branch, or organization-wide when no branch is active.

## Negative Checks
- Viewer, disabled banking, non-Premium plan, foreign organization or foreign branch: denied server-side.
- Empty/short reason, impossible date, reversal before original, wrong original journal: rejected without changes.
- Closing either the original date or reversal date prevents reversal. A closed original date also prevents replacement adjustment.
- Submit the same reversal twice: only one reversal journal/record. Different details on the second request: 409.
- Fail audit insertion: journal, reconciliation and statement changes all roll back.
- UPDATE/DELETE posted bank headers or monetary lines, append posted lines, modify/delete reversal history: database rejects.
- Positive receipt and negative fee: opposite postings cancel exactly, with no floating point arithmetic.
- Repeat adjustment/reversal cycles; ensure an old reversal retry does not change the newest adjustment.

## Verification Commands
From `artifacts/api-server`, run `node --env-file=../../.env node_modules/vitest/vitest.mjs run src/lib/bankStatementService.test.ts src/routes/bankStatements.test.ts src/lib/planAccess.test.ts --fileParallelism=false`.
From the workspace root, run `pnpm --filter @workspace/api-server build` and `pnpm --filter @workspace/saudi-accounting build`.
With Vite on 5176, run `node artifacts/api-server/scripts/bank-reversal-ui-qa.mjs`. Synthetic UI QA never posts business records.

## Deployment And Limits
Apply `lib/db/migrations/20261003_bank_adjustment_reversal.sql` before deploying the new API. It is additive and preserves existing journals. Duplicate historical bank source IDs cause the unique index to fail rather than silently rewriting history; investigate before retrying.
Period locks are immutable, bank-adjustment-specific, API-managed controls, not a full accounting-period closing/reopening module. Existing general journals and invoice posting are outside this phase. No business reversal has been posted by the automated tests, which use temporary tables and rollback.
Build success is not production certification. Validate membership/plan settings, migration deployment, backups and real staging workflows before release.
