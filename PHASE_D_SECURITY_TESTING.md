# Phase D: Security Controls And Authorization

## Delivered Scoped Controls

- Security Refresh reloads the Clerk profile and the paginated session list instead of displaying a fake success toast.
- Revocation uses the installed Clerk SDK (Express 2.1.69) and the authenticated user id only. A caller cannot select another user.
- Keeping the current session is an explicit unchecked option. All-session revocation processes the current session last.
- A bounded snapshot (maximum 500 active sessions) prevents offset pagination from skipping sessions during revocation. Larger accounts require reviewed support handling.
- Session actions enforce allowed origins and reject cross-site or origin-less cookie mutations. Bearer-authenticated non-browser clients remain supported.
- Account security evidence is append-only: request/outcome, actor, count, current-session choice and timestamp; no credentials or financial payloads.
- Partial provider failures are not reported as complete success. Refresh before retrying.
- Legacy private downloads are fail-closed, and unscoped presigned uploads are disabled. Existing objects are not deleted.
- Unsafe legacy membership mutations return 410; use the validated users/invitations APIs. Member reads require active owner/admin membership and the users module.
- Duplicate legacy audit URL delegates to the paginated, role/plan-aware route. Branch-assigned non-admin users cannot read organization-wide audit history.
- Organization read/update rejects inactive memberships. Platform administration requires live verified Clerk primary email, active platform record and correct user binding. Environment bootstrap cannot reactivate an existing suspended record.
- Audit responses/new common audit writes redact nested credential fields without rewriting historical records. Structured error logging omits raw exception payloads.
- Unsupported security, encryption, residency, backup, availability and certification assurances were removed from the security pages.

## Official Sources

Implementation checked against [Clerk session listing](https://clerk.com/docs/reference/backend/sessions/get-session-list), [session revocation](https://clerk.com/docs/reference/backend/sessions/revoke-session), and [Clerk token lifetime](https://clerk.com/docs/guides/how-clerk-works/overview).
Clerk session JWTs are short-lived; provider revocation is not an instantaneous invalidation of an already-issued JWT. Confirm this behavior in staging. No claim of instant JWT revocation is made.

## Deployment And Manual Tests

1. Apply `lib/db/migrations/20261004_security_events.sql` before deploying the API. It creates a new evidence table/index/immutability trigger only.
2. Open `/settings/security` in two test-device sessions. Refresh and compare with Clerk Dashboard.
3. Select Keep this session, confirm revocation, and verify other devices cannot refresh their sessions. Current device remains signed in.
4. Sign in twice again. Leave the checkbox unchecked and revoke. Verify this device is signed out too. Do not test against accounts other than your own test accounts.
5. Simulate provider failure: response must describe partial/unverified outcome, not show complete success. Evidence must retain the request and outcome.
6. Direct anonymous private-object requests must return 401. Signed-in requests to unregistered objects must return 403. Unscoped uploads must not mint write URLs.
7. Test legacy members POST/PATCH/DELETE: 410 with no changes. Test foreign/inactive/insufficient-role reads: denied. Use supported users/invitations routes for normal administration.
8. Revoke membership or module entitlement, then repeat direct API/export requests with stale frontend state. They must fail at existing backend guards; the frontend cache is not authority.
9. Test audit URL with sales/purchasing or branch-assigned accountant: denied. Verify invalid pagination is rejected and credentials are redacted.
10. Verify an organization owner is not automatically a platform admin. Unverified email, mismatched bound user and suspended platform records must be denied.
11. Suspend the creator of a pending recurring/ZATCA job or remove its entitlement. Workers must block new financial generation/dispatch; already received gateway results remain preservable.
12. Test direct PDF/CSV/XLSX export ownership/branch boundaries and errors; do not expose renderer paths, SQL or signing credentials.

## Automated Checks

- `node --env-file=.env artifacts/api-server/scripts/security-migration-qa.mjs` from root: isolated additive migration and immutable audit/FK checks.
- From API directory: `node --env-file=../../.env node_modules/vitest/vitest.mjs run src/routes/security.test.ts src/routes/security-boundaries.test.ts src/lib/securityRedaction.test.ts src/lib/planAccess.test.ts src/routes/recurringInvoices.test.ts src/routes/zatcaBulk.test.ts src/lib/invoicePdfHandler.test.ts src/lib/partyStatementHandler.test.ts --fileParallelism=false`.
- UI: `node scripts/security-ui-qa.mjs` from API directory with frontend on 5176. Synthetic session data only; no real Clerk sessions modified.

## Remaining Release Gates

Verified in this development workspace: 59 focused tests passed; isolated migration immutability checks passed; synthetic desktop/mobile session refresh and revocation UI passed; frontend/backend production bundles passed; running health returns 200 and anonymous session/private-object requests return 401. No live Clerk sessions were revoked during verification. Existing unrelated TypeScript errors remain.

The approval reviewer blocked the proposed application-wide authorization/origin middleware because of its broad access-policy blast radius. User approval is required before proceeding with that global policy. This phase is therefore not a complete application-wide security certification.

- Audit and enforce all remaining legacy roles, organization reads, aliases and explicit branch parameters across every API, not only the scoped endpoints above.
- Apply reviewed global CSRF/origin and Clerk authorized-party policy. Existing global CORS still permits localhost in production and is not a complete CSRF defense; only the new session actions were hardened in this change.
- Add a tenant/branch/document/module-bound attachment registry, verified upload finalization, actual content/size validation and malware scanning before enabling private storage. Anonymous public paths must contain only deliberately public assets.
- Confirm multi-instance rate limiting: current Redis implementation refreshes its expiry on every hit and falls back to per-process memory. Review/fix atomic fixed-window behavior and production outage policy before relying on it commercially.
- Review remaining direct console/error-response paths for SQL/provider payload disclosure. Common structured logs are hardened, but this is not an assurance covering every legacy catch block.
- Run real multi-user staging and Clerk revocation tests, production TLS/backups/residency verification and external security review.
- Existing unrelated repository TypeScript failures and frontend bundle warnings remain. Passing builds alone do not establish production readiness.
