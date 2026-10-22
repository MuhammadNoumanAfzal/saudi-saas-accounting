# Premium Bulk ZATCA

## Implementation

- Select 1-50 distinct issued invoices/notes in one organization, branch and environment.
- Durable jobs reuse the existing single-invoice signer/transport. Exact UUID/hash/XML, attempts, gateway results and cleared XML are retained.
- Premium/Enterprise bulk access is enforced by the API and UI; membership, branch, roles and certificate compatibility are checked again by the worker.
- Actual certificate UID/VAT, validity and secp256k1 key must match the current seller/device. Official HTTPS host and environment paths are enforced.
- Accepted evidence and completed attempts are immutable. Protected invoice headers/lines cannot be overwritten or cancelled; payment status updates remain possible.
- Single-invoice submission now uses the same durable acceptance policy. HTTP 202 means queued, not accepted.

## Deployment

1. Back up PostgreSQL and apply `lib/db/migrations/20261003_bulk_zatca.sql`. It is repeatable and does not rewrite invoice amounts or journals.
2. Deploy frontend/backend together. Do not replace the SQL migration with an unrestricted schema push: database history triggers are required.
3. Configure encrypted CSID storage and its matching device key. Install OpenSSL for directoryName UID inspection when needed; `OPENSSL_PATH` can specify the executable.
4. Supervise the API process. The worker starts with it; multiple replicas coordinate through database leases and shared rate gates.
5. `ZATCA_SUBMISSION_WORKER_ENABLED=false` disables the background worker, not explicit single-invoice dispatch. Never log device keys or CSID secrets.

## Manual Test Flow

1. Use a test organization with Premium and the ZATCA module. Select its branch and a sandbox production-type CSID with the correct certificate VAT/key.
2. Create and issue one standard and one simplified invoice. Draft/cancelled invoices must not be selectable.
3. Open **ZATCA Settings > Bulk Submissions**, choose **sandbox**, select the invoices and queue them.
4. Open **Submission Jobs**, record the job ID, refresh and check per-invoice progress, validation messages and attempt logs.
5. Standard acceptance requires explicit CLEARED plus matching returned XML, or documented clearance duplicate evidence with matching XML.
6. Simplified acceptance requires explicit REPORTED or the narrowly recognized duplicate-reporting response. HTTP success alone must never show acceptance.
7. Download stored XML from the attempt dialog. Verify UUID/seller VAT and, for clearance, the returned stamped artifact/QR.
8. Refresh invoice details: standard becomes CLEARED, simplified becomes SUBMITTED. Paid/partially-paid status must remain intact.
9. Resubmit an accepted invoice through the single button: return cached evidence with no new gateway call. No second bulk job is allowed for the same invoice/environment.
10. Switch environment/branch/organization: selection and cache identity must reset. Attempt a foreign-branch ID directly: reject it.
11. Starter/Plus, disabled modules and foreign organizations must be denied by direct bulk API requests as well as the UI. Viewers cannot queue/retry.
12. Validate all invoice and linked note types with the official SDK, then real simulation credentials before live deployment. Automated tests do not call the real gateway.

## Recovery Rules

- REJECTED is a definitive validation failure; correct the cause and provide a retry reason.
- BLOCKED is a signing/preflight/access failure or exhausted safe rate-limit retries; correct configuration before retrying.
- RETRY handles HTTP 429 using the exact saved payload, exponential backoff/Retry-After, a one-hour delay cap and five automatic attempts per item.
- UNCERTAIN covers lost responses, expired outbound leases, ambiguous server responses, conflicting acceptance/error evidence or unverifiable historical logs. Never generate a fresh signature for it.
- Owner/admin recovery requires a reason, acknowledgement, original payload and a first dispatch within a conservative 23-hour window. The worker rechecks the window before replay.
- Changed certificates and failed uncertain recovery remain UNCERTAIN; they cannot turn into permission to regenerate XML. Older/unverifiable outcomes require ZATCA/support reconciliation.
- Preparation crashes can retry safely; outbound crashes cannot retry blindly. A durably RECEIVED response finalizes without another HTTP call. Late accepted evidence is adopted from the log.
- Shared two-second spacing is application policy, not a claimed official ZATCA quota. No undocumented status-lookup API is assumed.

## APIs

Base: `/api/organizations/:organizationId/zatca/bulk`. Pages contain at most 25 rows.

- `GET /candidates?envMode=sandbox&page=1&search=...`
- `POST /jobs` with `invoiceIds`, `envMode`, UUID `creationKey`; reuse the same key/selection after a lost response.
- `GET /jobs?envMode=sandbox&page=1` and `GET /jobs/:jobId?page=1`
- `GET /items/:itemId/logs?page=1` and `GET /items/:itemId/artifact`
- `POST /items/:itemId/retry` with `action`, required `reason`, and `acknowledge:true` for recovery.

Basic single-mode retry: `POST /api/organizations/:organizationId/zatca/invoices/:invoiceId/retry` with `envMode`, `action`, and `reason`. Uncertain recovery also requires owner/admin acknowledgement. Bulk-mode recovery cannot bypass the Premium screen/API through this endpoint.

## Automated Verification

From `artifacts/api-server`:

```powershell
node --env-file=../../.env node_modules/vitest/vitest.mjs run src/lib/zatcaSubmission.test.ts src/lib/zatcaAcceptance.test.ts src/lib/zatcaCertificate.test.ts src/lib/zatcaSigner.test.ts src/routes/zatcaBulk.test.ts --fileParallelism=false
node scripts/zatca-bulk-ui-qa.mjs
```

Database tests use only an isolated `zatca_bulk_qa_*` schema and mock the gateway. Certificate tests generate disposable temporary keys, not your device key.
Browser QA renders the real component with synthetic responses, checks desktop/mobile overflow, selection, progress, logs and recovery guards; screenshots are under `artifacts/api-server/output/zatca-bulk-qa`.
Build commands: `pnpm --filter @workspace/api-server build` and `pnpm --filter @workspace/saudi-accounting build`.

## Official References / Release Gates

- [Developer Portal Manual](https://www.zatca.gov.sa/en/E-Invoicing/SystemsDevelopers/ComplianceEnablementToolbox/Documents/Developer%20Portal%20User%20Manual.pdf): gateway response handling.
- [Detailed Technical Guideline](https://zatca.gov.sa/en/E-Invoicing/Introduction/Guidelines/Documents/E-invoicing-Detailed-Technical-Guideline.pdf): standard clearance before sharing, simplified reporting within 24 hours and stamped clearance output.
- [Fatoora Development Team duplicate-response deployment notice](https://zatca1.discourse.group/t/deployment-notification-duplication-check-response-codes-208-and-409/7954): clearance 208, reporting 409 and a 24-hour duplicate-hash cache. Arbitrary conflicts are not acceptance.

A build or validator upload alone is not proof of live acceptance. Still required:

- Real simulation tests for standard/simplified invoices and linked credit/debit notes, including preserved cleared XML and QR.
- Official SDK verification of the inherited signer: canonicalization/XAdES, hash-chain/counter behavior, Phase 2 QR and nonstandard VAT categories were not certified by this queue phase.
- Separate per-device key custody/rotation and multi-device hash-chain work: the inherited signer uses one configured device key.
- Historical acceptance without original XML cannot be safely reconstructed. Existing invoice seller data is not a complete immutable seller snapshot.
- Full-project TypeScript errors outside this phase, security/backup review, taxpayer onboarding and operational monitoring remain deployment gates.
