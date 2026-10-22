# Phase 11: Purchase Bill And Manual Journal Approvals

## Scope And Rules

- Premium/Enterprise feature: `approval_workflows`, with the accounting module enabled. Explicit feature grants are supported.
- Rules are scoped to the selected organization, exact branch, document kind and currency. There is no organization-wide fallback or currency conversion.
- Configure one threshold per document kind/currency. Amounts equal to or above the threshold require approval. All configured approvers must approve.
- No rules are enabled automatically. Without a rule, existing creation/posting behavior is preserved. You may explicitly create a draft through the API.
- Once a branch/kind has enabled rules, missing currency rules block posting; changing currency cannot bypass approval.
- Owners/admins configure rules. Active owners/admins/accountants can approve. Purchasing staff can submit/receive bills, not approve them or manage manual journals.
- Self-approval prevention checks both creator and submitter. Legacy drafts without a stored creator use the submitter as the creator; older authorship cannot be reconstructed.
- Approval state is separate from `DRAFT`, `RECEIVED` and `POSTED`. Approval never posts automatically.
- Posting checks current policy version, document fingerprint, approver membership and entitlement again. Downgraded organizations cannot bypass an enabled rule.
- Material changes invalidate pending/approved requests. Rejected/invalidated documents can be resubmitted with a new request ID. Stale browser approval decisions cannot act on another round.
- Posted bills and manual journals cannot be financially edited/deleted. Journal reconciliation metadata remains editable. Posted bill cancellation needs a separate reversal, outside this phase.

## Deployment

Back up the target database and apply to staging first. This migration is additive and transactional; it does not rewrite posted documents or activate policies. Lock acquisition is bounded to five seconds, with a sixty-second statement timeout. If busy, the migration rolls back; retry during a quieter window. Do not use `drizzle-kit push` to deploy this phase: SQL trigger protections are part of the migration.

From `artifacts/api-server`:

```powershell
node --env-file=../../.env scripts/apply-document-approvals.mjs
```

Deploy/restart the built API after the migration, and refresh the frontend. No worker is required for approval workflows.

## Manual Flow

1. Use a staging Premium organization. Create two active approvers (accountant/admin) and one different accountant document creator, all with access to the same branch.
2. Open Accounting > Approvals > Rules. Choose Purchase bills, SAR, threshold `100.00`, both approvers, Prevent self-approval, Enabled. Save. Configure the same rule for Manual journals.
3. Create a SAR bill totalling `115.00`. It must remain Draft with no purchase-bill journal or payable movement. Record Payment must not be available.
4. Open the bill and Submit for approval. Approval must show Pending; accounting status stays Draft. Repeat submission: only one live request should exist.
5. Sign in as the first approver. Open the inbox, Review, Approve. Status stays Pending until the second approver approves.
6. Sign in as the second approver and Approve. Return to the bill as the creator and Receive & post. The bill becomes Received and exactly one balanced purchase-bill journal is posted.
7. Double-click/retry posting from two tabs. Confirm only one journal and one POST event exist. The existing invoice/bill payment flow can now be used.
8. Repeat with a balanced manual journal above the threshold. It stays Draft until approved and explicitly posted. A posted journal cannot be edited or deleted.
9. Reject another draft with a reason. A blank/short reason must fail. Edit the draft, resubmit, and verify a fresh request and preserved prior decisions on the timeline.
10. Approve a draft, then change bill quantity/price/VAT/date/currency, or a manual journal's amounts/accounts/party/currency/dates through its draft editor/API. The approval must become Invalidated and posting must fail until resubmitted/approved.
11. Change a rule while a draft is approved. Its approval must become Invalidated. Disable a rule deliberately as admin: the policy change is audited and affected approvals are invalidated.
12. Test a below-threshold document: no approval is needed. At exactly the threshold, approval is required. Test another currency without a rule: posting is blocked.
13. Switch branch/organization. Inbox, rules and document timelines must change scope; direct requests for a foreign document must return 403/404.
14. Remove/suspend an approver after approval. Posting must fail. Configure valid approvers and resubmit. Attempt self-approval as creator/submitter and expect 403.
15. Downgrade to Plus while a governed draft is pending/approved. Approval APIs are locked and the ordinary document posting endpoints still cannot bypass approval.
16. Test page changes, empty inbox, failed API calls, mobile width, keyboard focus, rejection form validation and refresh. Timeline, inbox, rules and approver lists are paginated.

## APIs

All paths below are prefixed with `/api/organizations/:organizationId`. Branch is resolved server-side; administrators may send `X-Branch-Id` for an accessible branch.

- `GET /approvals?status=PENDING&page=1&pageSize=25&search=...`: scoped inbox.
- `GET /approvals/policies` and `/approvals/approvers`: paginated rule/member lists.
- `PUT /approvals/policies`: `{kind,currency,threshold,approverIds,preventSelf,enabled}`; owner/admin only.
- `GET /approvals/:kind/:documentId?page=1`: current requirement/request and paginated immutable timeline.
- `POST /approvals/:kind/:documentId/submit`: submit/resubmit.
- `POST /approvals/:kind/:documentId/approve` or `/reject`: `{requestId,reason}`; rejection reason required.
- `POST /approvals/:kind/:documentId/post`: explicit idempotent posting.
- `PUT` or `PATCH /purchase-bills/:billId`: edit draft financial lines, dates and currency. Changing supplier requires a new bill.
- `PATCH /purchase-bills/:billId/status` with `RECEIVED`: same server approval gate and posting transaction. Paid status cannot be manually assigned.
- `PUT /accounting/journal-entries/:entryId`: replace draft lines with exact validated amounts and ownership checks.
- `POST /accounting/journal-entries/:entryId/post`: same server approval gate, available through the normal accounting entitlement.

Kinds are `BILL` and `JOURNAL`. Decimal amounts must be strings with at most two places; bill quantities allow four places. A journal must balance exactly and use one currency.

## Automated Checks

From `artifacts/api-server`:

```powershell
node --env-file=../../.env node_modules/vitest/vitest.mjs run src/lib/documentApprovals.test.ts src/lib/approvalAmounts.test.ts src/routes/approvals.test.ts src/lib/planAccess.test.ts src/lib/bankStatementService.test.ts --fileParallelism=false
node scripts/approval-ui-qa.mjs
```

Database approval tests use isolated schemas and real concurrent transactions. Banking regression tests use temporary tables. Neither test suite posts business documents. UI QA renders the real approval workspace with intercepted fixture APIs and writes screenshots under `artifacts/api-server/output/approval-qa`.

## Limits And Release Checks

- This is an all-approvers, single-threshold workflow, not sequential escalation, substitute approvers, notifications or approval SLAs.
- Bill draft editing keeps the supplier fixed. Manual journal UI editing preserves its accounts, party links and currency; the API supports replacing validated draft lines.
- General accounting-period close/reopen workflows and full manual journal/bill reversal UX remain separate work. Bank adjustment period locks are not a global accounting close.
- Existing supplier-payment implementation is outside this approval phase; a full payment idempotency/concurrency audit is still required for system-wide production sign-off.
- Whole-repository TypeScript checks still have unrelated baseline errors. A successful production build or a passing approval test suite is not whole-system production certification.
- Perform real authenticated multi-user staging tests, accountant review, database backup/restore verification, migration rehearsal and operational monitoring before release.
