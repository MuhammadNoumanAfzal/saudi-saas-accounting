# Phase 7: Plan Packaging

## Policy
Plans are cumulative. The shared source is `lib/platform-core/src/plan-access.ts`.
- Starter: invoices, customers/quotations, catalog, basic reports, single-invoice ZATCA, payments.
- Plus: Starter + purchases, bank accounts, reconciliation, enhanced customer/supplier statements and accounting workspace.
- Premium: Plus + advanced aging, linked credit/debit notes, server PDF downloads, bank statement import/matching.
- Enterprise: Premium + entitlement definitions for custom API, dedicated DB and advanced integrations.

Recurring invoices, bulk ZATCA and Enterprise infrastructure/integrations are marked Planned. Approval flows are a later phase. Entitlement definitions do not implement these services or provision a dedicated database.

Legacy `professional` maps to Plus. It remains selectable for existing contracts. Pricing is not imported from a competitor and no payment checkout is activated. New Plus/Premium plan seed prices are unconfigured/manual placeholders; set your own commercial prices before selling plans. Existing plan prices are not overwritten.

## Migration And Defaults
Apply `lib/db/migrations/20261003_plan_packaging.sql` before deploying the backend. Applied to the workspace database.
- Additive tables: `organization_feature_grants` and `organization_plan_legacy_access`.
- Organization primary keys/indexes make access lookups bounded; grants have a composite organization/feature primary key.
- One-time snapshots preserve previously enabled modules and implemented advanced workflows. Migration reruns do not grandfather new organizations.
- New organizations without a subscription receive Starter only.
- Explicit module disable/suspension still overrides inherited module access.
- Suspended/cancelled/inactive/unknown subscriptions cannot bypass policy through module or legacy grants.
- An explicit platform-admin plan change atomically updates subscription/module rows, removes legacy exemptions, and writes its audit log. Financial records remain intact.
- Back up and review migration snapshots before production rollout. Do not drop the snapshot tables and rerun migration to re-grant legacy access.

## Enforcement
`GET /api/organizations/:organizationId/plan-access` returns the effective plan/modules/features after authentication and membership checks.
- Backend resolves a parameterized access snapshot per protected request, without cross-request authorization caching.
- Scoped module guards protect only their own endpoints; locked Purchases cannot block Starter Reports.
- Feature checks cover bank CRUD/reconciliation/import APIs, note creation, invoice/statement PDFs, enhanced statements and advanced aging.
- Direct requests are denied with HTTP 403, `PLAN_ACCESS_DENIED`, `featureKey`, `requiredPlan`, and `upgradeRequired`.
- Case variants and trailing slashes resolve to identical authorization.
- Starter can read payment bank/cash selections but cannot create/manage bank accounts or reconcile movements.
- Plus statement JSON/CSV/Excel omit Premium aging buckets; explicit `includeAging=true` is denied. PDF exports require Premium.
- Existing note history and invoice records remain readable; note creation is Premium.
- Platform-admin manual module overrides affect base module access, not automatically all Premium features.
- UI caches access by organization for 30 seconds, checks direct routes, shows navigation/action locks, and offers an upgrade link to Settings > Modules > Plan access. Plan admin changes invalidate cached queries.

## Test Flow
Use a dedicated test organization, not a live tenant. Explicitly changing plans ends its legacy exemptions.
1. Sign in as a platform admin and open Platform Administration. Select the test organization.
2. Apply Starter and confirm. Sign into that organization in another tab; reload after plan changes if the tab has not refetched.
3. Verify invoices/customers/catalog/basic reports/ZATCA/payments work.
4. Open Banking or a customer/supplier statement directly: show a lock/upgrade CTA. Direct bank creation/reconciliation/import requests must return 403.
5. Request an invoice PDF or create a linked note: return 403, not a financial write.
6. Apply Plus. Purchases, banking and manual reconciliation should work; import/matching, notes and server PDFs remain locked.
7. Generate a Plus statement: opening/running balances and rows remain available; no advanced aging in JSON or CSV/Excel. Try `includeAging=true`: expect 403.
8. Apply Premium. Import/matching, linked notes, server PDFs and advanced aging should work.
9. Apply Enterprise: planned items stay labelled Planned; no implied custom API/dedicated DB deployment.
10. Test another organization's IDs and unauthenticated requests: 403/401 before protected handlers run.
11. Test viewer roles, inactive subscriptions, explicit disabled modules, uppercase/trailing-slash API paths, organization switching and upgrade CTA on desktop/mobile.
12. Review platform audit logs for plan changes. Verify existing financial history has not been changed/deleted.

## Automated Verification
```powershell
pnpm --filter @workspace/api-server exec vitest run src/lib/planAccess.test.ts src/routes/bankStatements.test.ts src/lib/partyStatementHandler.test.ts src/lib/invoicePdfHandler.test.ts --fileParallelism=false
pnpm --filter @workspace/api-server run build
pnpm --filter @workspace/saudi-accounting run build
node artifacts/api-server/scripts/plan-access-ui-qa.mjs
```
Browser QA uses the real gate/plan components with synthetic cached access, not a live authenticated checkout or organization session. Screenshots: `output/plan-qa/`.
Verification completed: 30 focused tests passed; frontend/backend production builds passed; migration tables and Plus/Premium records verified. Browser QA passed Starter/Plus locks, Premium access and upgrade CTA at desktop/mobile sizes without page errors or page-wide overflow.
Project-wide pre-existing typecheck errors remain outside the touched plan UI/backend modules. Production builds pass; do not treat builds as a complete system certification.
