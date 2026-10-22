# Production Hardening Notes

## Phase A Accounting Integrity
- Posting trace, transition matrix, retry contract, read-only audit endpoints and accountant sign-off: [PHASE_A_ACCOUNTING_INTEGRITY.md](PHASE_A_ACCOUNTING_INTEGRITY.md).
- Additive migration: `lib/db/migrations/20261004_accounting_integrity.sql`.
- Historical amounts are not automatically repaired. Remaining release gates are explicitly listed in that guide.

## Required environment variables
- `DATABASE_URL`
- `CLERK_SECRET_KEY`
- `CLERK_PUBLISHABLE_KEY`
- `FRONTEND_URL`
- `REQUEST_BODY_LIMIT` optional, defaults to `1mb`
- `RATE_LIMIT_WINDOW_MS` optional, defaults to `60000`
- `RATE_LIMIT_MAX` optional, defaults to `300`
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` recommended for Railway production distributed rate limits
- `ZATCA_ENV`, `ZATCA_CSR_BASE64`, `ZATCA_PRIVATE_KEY_PEM` required when real ZATCA production mode is enabled

## Permissions
- Backend enforces organization membership for every finance module route using `requireModule("finance")`.
- Viewer role is read-only for module routes.
- Mutating writes must stay behind role/membership middleware even when UI buttons are hidden.

## Rate limits
- API routes are rate limited per signed-in Clerk user where available, otherwise per IP.
- If `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set, rate limits are shared across Railway instances.
- If Redis is not configured or temporarily fails, the API falls back to in-memory limits so requests are still protected in development/single-instance mode.

## Logging and monitoring
- API errors are logged with Pino.
- Production responses do not expose raw exception messages.
- Railway production should connect one log drain/provider:
  - Axiom: create dataset, add Railway log drain or token-based collector.
  - Datadog: enable Railway Datadog log drain/agent and set the Datadog API key in Railway.
  - Sentry: set `SENTRY_DSN`; install and initialize `@sentry/node` if stack-trace issue tracking is required beyond logs.

## Database backup and restore
- Enable Supabase automatic backups before real customer use.
- Supabase Dashboard path: Project Settings -> Database -> Backups.
- Test restore on a staging Supabase project before restoring production.
- Keep a recurring manual restore test checklist: backup available, restore to staging, run app smoke tests, verify latest invoices/reports.
- Never run destructive cleanup scripts against production unless an explicit `ALLOW_PRODUCTION_DB_RESET=true` style guard is added and reviewed.
- Keep migrations/schema files in version control; do not edit historical migrations to fix live data.

## Migration and seed safety

- Bank statement imports/matching, the additive migration and end-to-end checklist are documented in [PHASE3_BANK_IMPORT_TESTING.md](PHASE3_BANK_IMPORT_TESTING.md).
- Production deployments should run reviewed migrations only.
- Seed/demo scripts must not run automatically in production.
- Any one-off data repair should be committed as a named migration or a reviewed operational script.

## Linked credit/debit notes
- Implementation, API shape, migrations and the manual sandbox checklist are in [PHASE6_NOTE_TESTING.md](PHASE6_NOTE_TESTING.md).
- Run the focused note tests against a test database before deployment; gateway acceptance must be verified separately.

## Server-side invoice PDFs

Advanced customer/supplier statements and their limitations are documented in [PHASE5_STATEMENT_TESTING.md](PHASE5_STATEMENT_TESTING.md). Apply the additive statement migration before deploying its backend.
- Deployment and test instructions are in [PHASE4_PDF_TESTING.md](PHASE4_PDF_TESTING.md).
- Install Chromium for the runtime user and deploy the complete dist/assets/fonts directory.
- Verify all four templates and Arabic output before deployment. No browser print dialog is needed.
# Phase 7 Plan Packaging
Implementation and validation flow: [PHASE7_PLAN_PACKAGING_TESTING.md](./PHASE7_PLAN_PACKAGING_TESTING.md).

## Phase 8 Bank Adjustment Reversals
Migration, immutable history rules, replacement eligibility and manual tests: [PHASE8_BANK_REVERSAL_TESTING.md](./PHASE8_BANK_REVERSAL_TESTING.md).
Bank-specific period locks do not replace general-ledger period closing controls.

## Plus Recurring Invoices
Draft-only worker, additive migration, retry/month-end rules and full test flow: [PHASE9_RECURRING_INVOICE_TESTING.md](./PHASE9_RECURRING_INVOICE_TESTING.md).

## Premium Bulk ZATCA
Durable jobs, certificate checks, immutable artifacts and guarded recovery: [PHASE10_BULK_ZATCA_TESTING.md](./PHASE10_BULK_ZATCA_TESTING.md).
Official SDK validation and real simulation gateway acceptance remain release gates.

## Premium Document Approvals
Purchase-bill and manual-journal rules, posting guards, immutable timelines and test flow: [PHASE11_APPROVAL_WORKFLOWS_TESTING.md](./PHASE11_APPROVAL_WORKFLOWS_TESTING.md).
Rules are opt-in and branch/currency scoped. Real authenticated multi-user staging acceptance and a system-wide accounting/payment audit remain release gates.

## Premium Reviewed Bank Matching
Exact partial/group allocations, explicit fee/VAT postings, immutable fee reversals and currency safeguards: [PHASE12_BANK_MATCHING_TESTING.md](./PHASE12_BANK_MATCHING_TESTING.md).
Foreign-currency imports/posting and partial fee apportionment remain disabled. Accountant review of supporting tax documents, month-close behavior and real bank statement staging acceptance remain release gates.

## Phase B Reporting Integrity
Posted-journal sources, exact SQL totals, historical cutoffs, paginated ledgers, bounded exports and measured query plans: [PHASE_B_REPORTING_TESTING.md](./PHASE_B_REPORTING_TESTING.md).
Legacy history reconstruction, statutory VAT classification, full-repository type errors and accountant sign-off remain release gates.

## Phase C General Accounting Periods
Organization/branch closing, restrictive review/close roles, immutable history, captured original dates and transactional posting guards: [PHASE_C_PERIOD_CLOSING_TESTING.md](./PHASE_C_PERIOD_CLOSING_TESTING.md).
Authenticated acceptance of every posting path, pre-migration date-history review and accountant sign-off remain release gates. General reopening does not remove bank-specific locks.

## Phase D Scoped Security Controls
Real Clerk session controls, truthful security pages, fail-closed legacy storage, guarded membership/audit access and verified platform identity: [PHASE_D_SECURITY_TESTING.md](./PHASE_D_SECURITY_TESTING.md).
Application-wide authorization/origin policy requires approval; attachment ownership registration, remaining legacy error-path review and distributed rate-limit hardening remain release gates.
