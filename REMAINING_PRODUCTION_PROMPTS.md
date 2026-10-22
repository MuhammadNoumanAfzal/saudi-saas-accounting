# Remaining Production Implementation Prompts

Payment-provider integration, checkout and subscription collection are excluded. Existing invoice/bill payments still require correctness testing; customer refunds below are an accounting workflow, not a new checkout provider.

Use one phase per coding-agent request. Paste the shared requirements followed by that phase's prompt. Do not ask an agent to implement every phase at once. Inspect the existing code first: some capabilities may already be partially implemented.

## Shared Requirements: Paste Before Every Prompt

```text
Work within my existing Saudi accounting SaaS.
Inspect COMPLETE_SYSTEM_WORKING_FLOW.md, PRODUCTION_HARDENING.md, relevant phase guides, code, database migrations and tests first.
Identify what already works, what is missing and the exact scope of this phase.
Implement only this phase and preserve unrelated changes and financial history.

Enforce organization ownership, branch scope, roles and plan/module entitlements server-side on every read, write, export and worker action.
Use exact decimal accounting and explicit currency precision. No JavaScript floating-point financial arithmetic.
Use transactions, concurrency-safe locking, database constraints and scoped idempotency keys with payload conflict checks.
Never delete/overwrite posted financial entries. Correct them through linked immutable reversals/adjustments.
Use safe additive migrations; do not run resets, demo seeds or destructive cleanup against production.
Use paginated server-side queries, bounded exports, appropriate indexes and batched joins. Avoid N+1 queries and whole-dataset frontend filtering.
Use organization/branch-scoped React Query keys, request cancellation, sensible stale times and targeted invalidation.
Keep UI consistent, accessible, mobile-safe and Arabic/English-friendly, with loading, empty, error and retry states.
Keep secrets out of browser responses, logs, exports and source control.
Add focused unit, API, real-database transaction/concurrency and desktop/mobile UI tests proportional to risk.
Add a manual test guide including failure, authorization, historical date and duplicate-request cases.
Run relevant tests, type checks and frontend/backend production builds. Report exact results and existing unrelated failures.
Verify changing legal/tax/provider requirements against current official primary sources when relevant.
Do not invent pricing, tax policy, financial history, gateway acceptance or completed functionality.
Report verified behavior, limitations and remaining release gates. A successful build is not production certification.
Ask for genuinely missing business policy or credentials; never request secret values in chat.
```

## Phase A: Accounting Integrity Audit and Repairs

```text
Audit and repair the existing invoice, bill, expense, payment, note and manual-journal accounting flows.
Trace each source document into postings and party/bank balances before changing anything.
Define a server-enforced transition matrix with document, payment and ZATCA states kept separate.
Replace remaining floating-point monetary calculations in the affected posting paths with exact decimals.
Prevent duplicate issue/payment/post/reversal effects under retries and concurrent requests.
Validate account ownership/type/activity, party roles, branch, amounts, discounts and tax categories before posting.
Require balanced entries and immutable posted source amounts; do not retroactively rewrite existing history.
Make cancellation/correction behavior explicit, including accepted ZATCA documents and partial payments.
Provide a read-only discrepancy audit for existing data. Do not automatically repair historical mismatches without reviewed instructions.
Test partial/full payments, duplicate requests, two concurrent payments, overpayment policy, cancellation, rejected/uncertain ZATCA, note posting and rollback after failure.
Deliver an accounting invariant checklist and accountant sign-off cases.
```

## Phase B: Accurate and Scalable Reports

```text
Audit and improve trial balance, P&L, balance sheet, VAT return, account ledger and customer/supplier statements.
Document the authoritative source for each figure and prevent duplicate counting of source documents plus their journals.
Use exact server-side SQL aggregates and paginated transaction rows instead of loading whole datasets.
Support consistent organization, branch, currency and historical date cutoffs in queries and exports.
Handle drafts, payments, notes, immutable reversals and opening balances consistently.
Preserve surviving financial history; flag unreconstructable legacy cancellation/status history rather than guessing.
Test trial-balance equality, balance-sheet equality, payment-date cutoffs, VAT adjustments, page-to-page running balances and report/export agreement.
Inspect query plans using realistic test volumes, add targeted indexes and document measured query counts/performance.
Do not turn this into a new budgeting or consolidation module.
```

## Phase C: General Accounting Period Closing

```text
Implement organization/branch-aware general-ledger period controls, extending existing bank-specific locks without breaking them.
Support accountant-reviewed period definitions, close/reopen actions, required reason, authorized actors and immutable audit history.
Define and enforce which roles can close and reopen periods; do not silently choose a permissive default.
Enforce posting-date locks centrally for invoice/bill issuance, payments, expenses, notes, manual journals and all adjustment/reversal workers.
Keep drafts and read/export access separate from posting permissions.
Prevent changing a posting date to bypass a lock; validate both original and reversal dates according to approved policy.
Use transactional locking so close-versus-post races have one valid outcome.
Add a close checklist showing unreconciled balances and failed/uncertain jobs without claiming all must always block closing.
Test every posting entry point, concurrent close/post, reopening authorization, branch locks and retries.
Never backdate or delete entries to make a closed period balance.
```

## Phase D: Security Controls and Authorization

```text
Complete the existing security settings and audit API authorization across the application.
Replace toast-only Security Refresh/Revoke Sessions actions with real supported Clerk actions, or remove/disable misleading controls.
Use current official Clerk documentation and the installed SDK; preserve the active session only when the user explicitly chooses that behavior.
Remove unsupported static encryption/compliance assurances or label them accurately.
Test role, organization, branch and plan boundaries on direct APIs, exports, attachment access and worker actions.
Verify inactive membership and entitlement changes revoke access without trusting stale frontend caches.
Review CSRF/origin handling where needed, upload/download validation, rate limits, secret redaction and production error responses.
Add audit evidence for privileged changes without logging credentials or sensitive financial payloads unnecessarily.
Keep platform-admin privileges separate from organization ownership.
Do not change authentication providers or remove existing users.
```

## Phase E: Advances, Allocation and Refunds

```text
Implement customer and supplier advance-payment allocation and refunds on top of the existing payment/journal pipeline.
Add a proper party selector to eligible manual control-account journal lines.
First establish the accountant-approved treatment of customer credits and supplier advances, including control-account mappings.
Support unapplied receipts/payments, partial allocations across eligible documents, remaining balances and allocation history.
Support explicit unallocation/refund with required reason and linked immutable postings; never silently alter a posted receipt.
Validate same organization/branch/party/currency, document eligibility, available amount and closed periods.
Prevent concurrent over-allocation and duplicate refunds using exact totals, row locks and database constraints.
Keep payment accounting separate from payment-provider checkout; no new billing provider is required.
Update statements, aging and outstanding balances without double counting.
Test credit-note balances, partial refunds, allocation after period close, duplicate requests, historical cutoffs and rollback.
```

## Phase F: Recurring Schedule Editing and History

```text
Extend existing Plus recurring invoices with safe versioned edits to future runs.
Allow permitted template, frequency, date, customer, lines and due-term changes without altering generated invoices or completed runs.
Preview the effective date, next occurrences and missed-run handling before confirmation.
Specify month-end and Asia/Riyadh semantics explicitly. Preserve unique schedule/run identity across versions.
Invalidate stale edit submissions and prevent editing-versus-worker races with locks/version checks.
Preserve durable draft-only generation, cancellation and pause/resume behavior.
Store immutable schedule-version events and per-attempt history where operationally useful.
Test edited month-end anchors, backlog, concurrent worker/edit, cancellation, restarts and duplicate draft prevention.
Do not enable auto-issue, auto-email or automatic ZATCA submission in this phase.
```

## Phase G: Explicit Document Delivery and Optional Automation

```text
Implement actual invoice/quotation email delivery and optional reviewed recurring automation as separate opt-in capabilities.
First ask which email provider to use and obtain approved sender/automation policy; do not invent delivery configuration.
Use durable outbox jobs, verified provider callbacks where supported, scoped idempotency and bounded retries.
Track queued, delivered, failed and uncertain delivery accurately; a frontend toast is not proof of delivery.
Reuse secure PDF generation and existing invoice/ZATCA pipeline; never expose credentials in links/attachments.
Define whether recurring auto-issue or auto-submit is allowed for each invoice type/environment, with explicit owner configuration and permissions.
Enforce approvals, closed periods, certificate compatibility and plan access at execution time.
Never email a standard invoice as cleared before actual clearance acceptance; handle uncertain outcomes conservatively.
Default all automatic financial/submission actions off. Test opt-out, duplicate jobs, revoked access, provider failures and restarts.
```

## Phase H: Foreign-Currency Accounting

```text
Design and implement foreign-currency accounting before enabling foreign-currency bank imports/posting.
Ask for the approved exchange-rate source and rate policy; do not invent rates or infer them from bank statements.
Separate transaction currency, bank-account currency and SAR functional/base amounts with exact precision and immutable rates.
Support reviewed foreign-currency invoice/bill settlement, realized exchange differences and period-end revaluation only within explicitly approved scope.
Integrate ZATCA tax-currency requirements using current official guidance.
Keep bank reconciliation allocations in account currency and exchange accounting in explicit balanced journals.
Preserve existing SAR history and reject unsupported mixed-currency allocation groups.
Enable FX imports only after account-currency validation, rate handling and reporting tests pass.
Test rate-date boundaries, partial settlements, reversals, rounding, missing rates, closed periods and double posting.
Do not claim multi-currency support from a currency dropdown alone.
```

## Phase I: Partial Bank Fees

```text
Extend the existing reviewed matching groups to support explicitly reviewed partial fee apportionment.
Define exact fee net/VAT totals and allocation rounding with an accountant-approved remainder policy.
Do not prorate recoverable VAT from a bank statement alone; preserve supporting tax-invoice reference/evidence and eligibility decisions.
Store explicit per-group fee allocations and remaining fee capacity so the same fee cannot be charged twice.
Keep statement and ledger allocation totals balanced; do not silently write off differences.
Group unmatch must release only its allocation and post the correct immutable linked reversal without affecting other groups.
Integrate period locks and historical VAT reporting.
Test concurrent partial groups, one-cent rounding, remainder exhaustion, unmatch/rematch, posted history and rollback.
Keep FX support disabled unless Phase H is completed.
```

## Phase J: Inventory, Warehouses and COGS

```text
Turn the existing Inventory beta into a real inventory module, not just Catalog navigation.
First ask for valuation method, negative-stock policy, warehouse/branch rules and opening-stock treatment.
Implement warehouse CRUD, immutable stock movement ledger, opening quantities/values, receipts, sales issues, returns, transfers and reviewed adjustments.
Integrate issued invoices, posted purchase bills and notes using explicit document linkage and idempotent stock events.
Use exact quantity/unit-cost precision, concurrency-safe stock checks and balanced inventory/COGS postings.
Prevent double stock movement from retries and preserve posted financial/stock history through reversals.
Expose paginated stock cards, on-hand/available quantities and valuation as of date.
Test overselling races, returns, transfers, cancelled drafts, closed periods, opening stock and reconciliation to inventory GL accounts.
Do not enable payroll, manufacturing, fleet or POS integrations in this phase.
```

## Phase K: Purchase Orders and Delivery Notes

```text
Implement purchase orders and delivery notes with explicit reference links to existing suppliers/customers and bills/invoices.
Separate non-posting commercial documents from accounting documents and inventory movements.
Support partial order fulfillment, remaining quantities, cancellation of eligible drafts and immutable issued history.
Define conversion/linking rules and ensure retries do not create duplicate bills, invoices or stock movements.
Reuse inventory receipts/dispatch only if Phase J is available; otherwise clearly exclude inventory effects.
Add document statuses, line-level validation, PDFs using the existing engine and audit timeline.
Test cross-organization references, partial conversion, over-fulfillment, duplicate requests and document changes.
Do not imply email delivery or warehouse support if those dependencies are not implemented.
```

## Phase L: Projects and Profitability

```text
Implement the currently coming-soon Projects module with scoped project CRUD and explicit document/journal attribution.
Define approved revenue/cost recognition basis before calculating profitability.
Support customer, branch, dates, budget fields where approved and links to invoice/bill/expense/journal lines.
Calculate project revenue, cost and margin server-side from authoritative posted data, including notes/reversals.
Add paginated transaction drill-down, filters and bounded exports.
Preserve historical project attribution on posted entries; use audited corrections instead of rewriting amounts.
Test mixed projects within one document, partial allocation totals, closed periods, foreign references and report/GL agreement.
Do not include revenue-recognition schedules or timesheet billing unless separately scoped and approved.
```

## Phase M: Fixed Assets and Depreciation

```text
Implement the coming-soon Assets module using existing journal and approval controls.
Ask for approved capitalization, useful-life, depreciation, residual-value and tax/book policy; do not invent asset accounting rules.
Support asset register, acquisition linkage, opening balances, locations, depreciation schedules and disposal.
Use a durable worker with unique asset/period posting keys and exact balanced journals.
Support reviewed impairment/adjustment/reversal only within approved scope, preserving original history.
Enforce period locks, actor permissions and approvals where configured.
Test partial periods, month ends, fully depreciated assets, residual value, disposal, restarts and duplicate posting attempts.
Provide asset/GL reconciliation and paginated register/export.
Do not call this tax-compliant solely because the depreciation calculation works.
```

## Phase N: Fleet Operations

```text
Implement only an explicitly scoped first release of the coming-soon Fleet module.
Ask which workflows are required: vehicles, drivers, trips, maintenance, fuel and expense attribution.
Add scoped registers and operational records linked to existing projects/assets/expenses where those dependencies exist.
Do not create a second inconsistent accounting ledger or infer payroll/asset postings from operational records.
Keep financial postings in the existing reviewed expense/bill/journal flows.
Use appropriate permissions for personal driver data, paginated queries and immutable audit events for financial links.
Test branch isolation, inactive vehicles, duplicate records, costs and reports.
Mark unsupported telematics/GPS integrations as unavailable rather than simulated.
```

## Phase O: AI Receipt/Invoice Capture

```text
Implement the coming-soon Intelligence receipt/invoice capture as a reviewed draft workflow.
First ask for the OCR/AI provider, data residency/privacy requirements, retention policy and approved document limits.
Use safe file limits, MIME/content validation, secure object storage, malware-handling policy and organization-scoped downloads.
Extract Arabic/English supplier/date/reference/lines/VAT with confidence and validation flags.
Show original document beside editable extracted values; require explicit human review before creating a bill/expense draft.
Never post accounting, accept VAT or submit to ZATCA based on AI output alone.
Detect duplicate file hashes/document references and make draft creation idempotent.
Use durable jobs, bounded retries and usage telemetry without claiming enforced commercial quotas.
Test malformed files, prompt injection in documents, low confidence, duplicate uploads, foreign-file access and failed providers.
```

## Phase P: Approval-Safe General Automation

```text
Implement a bounded first release of the coming-soon Automate module.
Ask which events/actions and roles are approved; do not invent arbitrary workflow powers.
Start with notifications/reminders or draft creation using existing services, not unrestricted financial writes.
Use durable event/outbox processing, per-event/action idempotency, versioned rules and loop prevention.
Enforce organization/branch/plan/role permissions at execution time, not just rule creation.
Provide dry-run preview, explicit enable/disable, immutable execution logs and safe retry/recovery classification.
Financial actions must reuse approval, period-lock and accounting invariants; do not bypass ZATCA acceptance rules.
Test duplicate events, recursive rules, revoked permissions, stale rules and worker restarts.
Keep recurring invoice automation in its existing schedule pipeline rather than building a competing engine.
```

## Phase Q: Payroll and Expense Claims

```text
Implement payroll and expense claims only after agreeing the intended Saudi employment/payroll scope.
Ask for approved salary components, deductions, benefits, GOSI treatment, payroll approval and payment-export requirements.
Verify applicable current rules against official sources; do not invent statutory calculations.
Keep employee personal data access restricted and auditable.
Use draft payroll runs, review/approval, exact calculations, unique employee/run postings and immutable corrections.
Expense claims must become reviewed bills/expenses through existing accounting, with secure receipt attachments.
Separate payroll journal posting from bank/payment-provider execution; do not mark employees paid from an export alone.
Test concurrent runs, reruns, leavers, partial periods, rejected claims, closed periods and payroll/GL reconciliation.
Do not advertise WPS/bank-file compliance without validating an actual supported specification.
```

## Phase R: Enterprise Integrations

```text
Implement one specifically selected Enterprise integration, not all integrations at once.
First ask whether the target is public ERP API, bank connection, Foodics/POS or another provider, and obtain authorized official documentation/test access.
Add scoped integration credentials, rotation/revocation, least-privilege permissions, verified callbacks and durable synchronization logs.
Use external IDs and idempotency to prevent duplicate invoices, payments, purchases and journal postings.
Map external branches/accounts/tax categories through explicit reviewed configuration; never guess mappings.
Use reconciliation reports, bounded backfills, retries and uncertain-outcome handling.
Dedicated database isolation is a separate architecture phase requiring migration, routing, backup and tenant-isolation tests, not just an Enterprise badge.
No live provider mutations until the user approves the exact provider/environment and test plan.
```

## Phase S: Type Safety, Performance and Deployment

```text
Close release-engineering gaps without adding new business modules.
Inventory existing TypeScript failures and fix them in scoped groups while preserving behavior; do not silence errors with blanket any or disabled checks.
Run all focused financial/security suites and add missing smoke coverage for real authenticated role/plan/branch flows.
Profile representative list/report paths and reduce redundant API calls, full-table scans and oversized frontend bundles with measured evidence.
Configure supervised API/workers, structured redacted logs, health/readiness checks, error alerts and overdue-job monitoring.
Validate production Clerk keys, HTTPS/origins, secure configuration, distributed rate limiting and reviewed migration deployment.
Document actual backup retention and perform a restore drill on isolated staging; never test restoration by overwriting production.
Add rollback/compatibility instructions for frontend/backend/migration deployments without deleting financial history.
Report measured test/build/typecheck/performance outcomes and all remaining release blockers.
Do not integrate subscription payment providers in this phase.
```

## Phase T: Final Accountant and ZATCA Acceptance

```text
Execute COMPLETE_SYSTEM_WORKING_FLOW.md on a dedicated staging organization using real authenticated owner/admin/accountant/viewer identities.
Test Plus first, then Premium-only features separately; record PASS/FAIL/BLOCKED/NOT IMPLEMENTED with evidence for every current module.
Reconcile invoice/bill/payment/note/expense/bank/party/report balances with an accountant-approved expected ledger.
Validate supported invoice/note types with current official ZATCA tooling and the real authorized simulation gateway.
Check certificate/VAT/key/environment compatibility, actual clearance/reporting evidence, stored XML and conservative uncertain-outcome recovery.
Do not submit live production documents without explicit authorization and production onboarding.
Test two-worker restarts, duplicate writes, concurrent allocations/postings and access revocation.
Publish a release checklist listing open issues and accepted limitations; do not label unfinished registry modules as complete.
Obtain accountant/business/security operational sign-off. Builds, green toasts and synthetic UI responses alone are not acceptance evidence.
```

## Recommended Order and Scope

- For Plus launch: A, B, C, D, E (as required for promised credits/refunds), F, S, T. Do not delay Plus solely to build unrelated coming-soon modules.
- Delivery automation: G only after provider/business policy is approved.
- Premium enhancements: H and I where promised; keep unsupported FX/partial fees disabled until complete.
- New product modules: J before stock-integrated K; L/M/N/O/P/Q are separate releases with their own policies and acceptance.
- Enterprise: R for one approved integration at a time.
- Excluded for now: payment-provider subscription billing, checkout, verified billing webhooks, commercial quotas and automated subscription collection. No prompt above silently implements those.
