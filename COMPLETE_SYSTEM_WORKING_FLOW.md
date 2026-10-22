# Complete System Working and Acceptance Flow

Prepared from the current routes, module registry, plan policy and phase guides on 2026-10-04. This is a testing runbook, not a claim that all steps have passed in a real authenticated session.

## Read First

- A previous development reset was recorded; this does not mean the database is empty now. A new reset requires confirmation of the connected development database, Clerk test instance and backup choice. Schema remains; startup restores built-in module definitions.
- Use fresh test data. Never run the reset script again while testing unless you intentionally want to lose all results.
- Test Plus first, then temporarily assign Premium to cover its additional workflows. Enterprise planned features have no complete working flow yet.
- Use the actual seller VAT from the selected ZATCA certificate. Do not mix seller VAT, certificate, device key, branch or environment.
- A green toast, an HTTP 200, a QR code or a successful build is not proof of accounting correctness or ZATCA acceptance.
- Record each result as PASS, FAIL, BLOCKED or NOT IMPLEMENTED, with the organization, branch, user role, document ID and evidence. Never mark a locked feature as passed.

## Part 0: Start and Confirm Environment

1. Open the frontend at http://localhost:5176.
2. Check http://localhost:5000/api/healthz returns `status: ok`.
3. Confirm this is the development database and Clerk test instance. Production requires separately configured deployment and credentials.
4. After a confirmed reset, sign out of the old browser session and register a fresh user. Without a reset, keep existing identities and use a separate test organization.
5. Confirm new signup does not restore old invoices or organizations. Do not publish local `.env`, private keys, CSID secrets or exported test credentials.
6. Check browser console and network: no repeating unauthorized requests, 404 loops or unhandled page errors.

## Part 1: Public Pages and Authentication

1. Visit `/`, `/about`, `/contact`, `/pricing`, `/security` and `/zatca-guide`.
2. Check navigation, Arabic/English content, mobile layout and links. Marketing claims/prices must match approved product capabilities; existing seeded prices are not an approved billing contract.
3. Use `/sign-up`, complete the configured Clerk verification and then sign out/sign in at `/sign-in`.
4. Test invalid credentials, expired session, verification, logout and a protected direct URL while logged out.
5. Use Clerk's actual account controls for password/session/security behavior. Verify changes take effect, not just a toast.
6. At `/settings/security`, Refresh must reload the Clerk account/session list. Revoke Sessions must require confirmation and call the backend, not merely show a toast. The preserve-current-session checkbox defaults off: test both choices using disposable test sessions. With preservation off, expect sign-out and cleared frontend cache. With it on, verify the other session loses access after the provider's token validity window; do not assume instantaneous JWT invalidation. Record partial failures honestly.

## Part 2: Organization Onboarding

1. Complete `/onboarding` with a test company, legal name, business details and the correct owner identity.
2. Open `/settings/organization`; save English/Arabic legal names, seller VAT, CR and address using the fields actually available.
3. Reload to verify persistence. Enter invalid/missing values and confirm useful validation.
4. Check `/home`, `/dashboard` and `/finance`: the new organization is selected and only its information appears.
5. Later create a second test organization for isolation checks. Organization membership is application-managed in PostgreSQL, not proof of Clerk Organizations being enabled.

## Part 3: Platform Administration and Plans

1. Configure an email you control in `PLATFORM_ADMIN_EMAILS` privately, then register at `/sign-up` and verify that primary email through Clerk. There is no default admin password. Platform access requires the live verified Clerk identity and an active local platform-admin record bound to that user. An organization owner is not automatically a platform administrator. A suspended platform administrator must not be reactivated by the environment allowlist.
2. Open `/admin`. A normal organization owner must not gain platform-admin access automatically.
3. Select the test organization and assign Plus through the available plan controls. Confirm the organization's active plan and enabled modules at `/settings/modules`.
4. Seeded legacy Professional maps to Plus access. Verify the actual assigned plan rather than relying on a pricing-page label.
5. Test Starter, Plus and Premium assignments separately; record audit evidence. Return to Plus for the core run.
6. Explicit plan changes remove legacy exemptions. Onboarding new organizations must not silently acquire Premium access.
7. Limits: subscription billing, verified provider webhooks, checkout, quotas and grace periods are deferred. Use controlled manual plan assignment; do not claim payment completion or enforced quotas.

## Part 4: Users, Roles and Invitations

1. At `/settings/users`, invite or add test identities through the available controls. Have each invited user complete registration independently.
2. Test owner/admin, accountant and viewer; also test sales/purchasing roles where offered.
3. Viewer: read permitted records but cannot create, issue, pay, reconcile or post.
4. Accountant: test permitted accounting writes, but not platform-admin privileges. Sales and purchasing roles must stay within their respective permission boundaries.
5. Test wrong-organization URLs and direct API calls; they must be denied even if a frontend button is hidden.
6. Disable/remove a membership; verify access is withdrawn on the next protected request and that document history remains.

## Part 5: Branches, Units and Scope

1. Open the real `/settings/branches` page and create a second test branch using its available CRUD controls.
2. Verify main/default branch selection and any organization units/tags exposed in organization settings.
3. Switch branches before opening customers, invoices, purchases, banking and reports. Results and caches must not leak between scopes.
4. Assign a branch-restricted member. Attempt to access another branch using URL parameters/body/header changes; the backend must enforce the member's scope.
5. Test inactive branches and invalid branch IDs. Existing posted records must not disappear through destructive deletion.
6. Inventory-per-location and POS functionality are not implied by basic branch CRUD.

## Part 6: Language, Appearance and Settings

1. `/settings/language`: change language and inspect Arabic RTL, dates, numbers and persistence after reload.
2. `/settings/appearance`: exercise each available theme/layout preference; inspect readability on desktop and mobile.
3. `/settings/security`: test the embedded Clerk profile, actual two-factor status, paginated sessions, Refresh and confirmed session revocation as described in Part 1. Check loading/error states and mobile layout. Do not claim encryption, residency or compliance from a badge.
4. `/settings/modules`: inspect enabled, locked, beta and coming-soon modules. A module card must not imply a working feature where only a placeholder exists.

## Part 7: Chart of Accounts and Opening Balances

1. Open `/accounting/accounts` under Plus. Review existing accounts before adding codes; avoid duplicate bank/control mappings.
2. Create an appropriate active expense and opening-equity account if missing. Test duplicate codes, invalid types and protected system accounts.
3. Use `/accounting/journal-entries` for an accountant-approved balanced opening journal dated before the statement test period.
4. Cash opening example: Dr bank 1,000.00 / Cr opening equity 1,000.00. Verify posting creates equal debit/credit totals once.
5. Party opening balances need attributed control-account lines: customer Dr 10300 / Cr opening equity; supplier Cr 20100 / Dr opening equity.
6. Limit: the existing manual-journal editor does not expose a full party selector. Party attribution is supported through the journal API; do not assume an unattributed AR/AP line appears in a customer/supplier statement.
7. Never guess opening balances or use them to hide a report mismatch. Test general period controls in Part 33 before completing acceptance; bank-specific locks remain separate.

## Part 8: Customers

1. `/finance/customers`: create a customer with a distinctive test name, VAT/identification and available address/contact fields.
2. Open `/finance/customers/:id`; edit allowed details and verify persistence, search, pagination and document links.
3. Test malformed VAT/email, required fields and duplicate behavior. Record what the backend actually enforces.
4. Test an inactive customer and cross-organization customer ID in invoice creation. Protected references must not be accepted.

## Part 9: Suppliers

1. `/finance/suppliers`: create a test supplier, then inspect `/finance/suppliers/:id`.
2. Test contact/address/role fields, edits, search, pagination and inactive status where available.
3. Try a foreign-organization or non-supplier party in a purchase bill. The backend must reject it.
4. Supplier history and statements must agree with posted bills and payments.

## Part 10: Catalog

1. `/finance/items`: create a service priced at 500.00 SAR with standard 15% VAT.
2. Inspect `/finance/items/:id`; test unit, code, description, price, VAT category and active state as available.
3. Create a second item to test discounts and non-standard tax categories with valid supporting settings.
4. Use items in quotations, invoices and bills; verify copied prices/tax details and later document immutability.
5. Catalog availability does not prove stock valuation, warehouse movements or inventory COGS are implemented.

## Part 11: Quotations

1. `/finance/quotations`: create a quotation for the customer with one service, quantity 1, net 500.00, VAT 75.00 and total 575.00.
2. Open `/finance/quotations/:quotationId`; inspect available edit, status, print/export and conversion actions.
3. Test every visible command. If conversion is offered, create an invoice and verify customer, branch, lines, tax and totals are retained without duplicate financial postings.
4. A quotation alone must not create revenue, VAT liability, receivables or a ZATCA submission.
5. Do not count email/delivery as working unless the message is actually delivered and its status is verifiable.

## Part 12: Standard and Simplified Invoices

1. `/finance/invoices`: create one standard and one simplified draft using valid seller/buyer details.
2. Test quantities, decimal prices, discounts, multiple lines, tax categories, dates and currency validation. Save/reload a draft.
3. Issue the 500.00 + 75.00 invoice. Verify total 575.00 and one balanced posting: Dr receivables 575.00 / Cr revenue 500.00 / Cr output VAT 75.00, subject to the configured account mapping.
4. Open `/finance/invoices/:invoiceId`; verify English/Arabic layout, seller/buyer details, invoice number, totals, due date, UUID/QR where applicable, and history.
5. Attempt repeated issue/post requests; no duplicate journal should appear.
6. Test permitted draft cancellation separately. Do not cancel or edit an accepted/posted invoice to correct financial data; use the supported note/adjustment flow.
7. Accounting/document, payment and ZATCA states are separate. Paid is not proof of clearance; queued/submitted is not proof of acceptance.

## Part 13: Customer Payments

1. On the 575.00 invoice, record a 200.00 payment into the selected SAR bank/cash account. Remaining balance must be 375.00.
2. Record the remaining 375.00. Outstanding becomes zero; the payment state becomes paid without losing ZATCA evidence.
3. Verify bank Dr / receivables Cr, correct dates, selected account and party statement movements.
4. Test duplicate clicks, retry after a network failure, zero/negative amounts, excess payment and inactive/foreign account selections. Record the actual accepted overpayment policy; never assume automatic allocation/refund support.
5. Reopen and reload the invoice and banking page. No double posting or stale outstanding amount is acceptable.

## Part 14: Purchase Bills and Supplier Payments

1. `/finance/bills`: create a draft for the test supplier, net 200.00, VAT 30.00, total 230.00.
2. Open `/finance/bills/:billId`; inspect lines, dates, supplier and tax. Post through the allowed action; account mapping determines expense/COGS.
3. Expected economics: Dr expense/COGS 200.00 / Dr recoverable input VAT 30.00 / Cr supplier payable 230.00, where VAT is eligible.
4. Pay 100.00 from the chosen bank/cash account, then 130.00. Supplier outstanding must be 130.00 then zero.
5. Verify payable Dr / bank Cr, unique posting and statement dates. Test duplicate payment/posting and forbidden edits to posted financial details.
6. In Premium, repeat under an approval rule; Plus has no Premium approval requirement unless access/policy configuration actually enables it.

## Part 15: Expenses

1. `/finance/expenses`: enter a test expense with category/account, date, amount, VAT treatment and payment method as available.
2. Verify the posting and bank/cash impact; test validation, search and any supported attachments/exports.
3. Do not enter the same cost as both a bill and an expense. Compare expense totals with P&L and input VAT only when recoverable.
4. Legacy private attachment reads are intentionally denied and unscoped upload URL creation is disabled pending an ownership registry. Test the controlled error, not a successful upload. Never infer a reimbursement workflow from a visible icon.

## Part 16: Manual Journals

1. `/accounting/journal-entries`: create a balanced draft and open `/accounting/journal-entries/:entryId`.
2. Test inactive/foreign accounts, excessive precision, negative values, zero journals and unbalanced totals.
3. Post once; repeat the request and confirm one posted entry only.
4. Validate posted financial fields cannot be overwritten through draft update endpoints. Reconciliation metadata changes must not change journal amounts.
5. Under Premium approval policy, test submit/approve/reject/resubmit before posting (Part 25).
6. Select `10300 Accounts Receivable` or `20100 Accounts Payable`: choose the required Customer or Supplier on that line. Missing, wrong-role, foreign-organization and foreign-branch parties must be rejected. Compare the posted movement with the matching party statement.
7. Use `30300 Opening Balance Equity` or check **Opening balance entry**. Credit asset openings or debit liability openings must show a soft warning requiring confirmation. Ordinary AP settlements remain allowed.
8. Add four or more lines (cash, AR, AP and opening equity). Verify exact totals, a one-cent difference after editing/removing a line, and rejection of all-zero lines. Each line must have exactly one positive debit or credit.
9. An open/reviewed period must cover both entry and posting dates. No period, an uncovered year, or a closed scope blocks posting. Define the actual financial year at `/accounting/periods`; do not assume the current calendar year is the organization's fiscal year.
10. On a posted manual voucher, use **Reverse Journal Entry**, specify the reversal date and reason, and open the linked opposite voucher. Original status, amounts and attribution remain unchanged; repeated reversal is rejected. Approval policies apply to the reversal, and both original and reversal dates must be open. An exact reversal can cancel legacy unattributed history without inventing party attribution.

## Part 17: Bank Accounts

1. `/accounting/banking`: create an active SAR bank account mapped to an active non-control asset account code; optionally create a cash account.
2. Test create/edit/deactivate, duplicate codes, invalid mappings and branch access. Select these accounts when recording receipts/payments.
3. Compare each balance with its posted ledger movements; drafts must not affect it.
4. Currency metadata includes SAR/USD/EUR/GBP/AED, but foreign-currency bank imports/matching/posting are disabled. Do not treat metadata as FX accounting support.
5. Currency cannot change after financial activity. Deactivation must preserve historical movements.

## Part 18: Plus Manual Reconciliation

1. Select the SAR bank account; filter all, reconciled and unreconciled movements.
2. Reconcile an eligible posted movement using its checkbox/action and note. Verify date, actor and note persist.
3. Unreconcile through the allowed workflow; summary and filters must update.
4. Verify ledger balance, reconciled balance, unreconciled difference and movement count against known postings.
5. Try a foreign-organization/branch line, viewer mutation, duplicate requests and a statement-allocated line. Unauthorized/manual conflicting changes must be rejected.
6. Paginate rather than loading all movements. CSV/XLSX statement import is Premium, not required to test Plus reconciliation.

## Part 19: Recurring Invoices (Plus)

1. `/finance/recurring-invoices`: create a schedule from a reviewed draft/template and select frequency, start/end date and due terms.
2. Use a short test range and verify Asia/Riyadh scheduled dates and execution history.
3. Generated documents must be drafts: no automatic posting, email or ZATCA submission.
4. Pause/resume; test bounded missed-run catch-up and terminal cancellation. Existing generated drafts remain.
5. Test month-end dates and worker restart/concurrent workers: one schedule/run key creates one invoice only.
6. Review the generated draft, then use ordinary invoice issue/payment/ZATCA flows.
7. Existing template/date/frequency edits are not exposed after creation; cancel and replace the schedule carefully.

## Part 20: Customer, Supplier and Account Statements (Plus)

1. `/reports/customer-statement`: select the customer, branch, currency and date range; verify opening, period movements, running and closing balance.
2. `/reports/supplier-statement`: repeat for bills/payments; supplier balance uses the appropriate payable sign convention.
3. `/reports/account-ledger`: inspect bank, receivables, payables, revenue, input/output VAT and expense accounts.
4. Choose an end date before a later payment; that payment must not reduce historical balances. Pagination must not reset running balance or alter totals.
5. Export supported CSV/XLSX and compare with the on-screen totals. Full PDF statements/advanced aging are Premium.
6. Limits: dedicated advance-payment allocation/refund workflows and complete historical reconstruction for changed/cancelled documents remain gaps. Unattributed manual AR/AP cannot reliably populate a party statement.

## Part 21: Trial Balance and Core Reports

1. `/accounting/trial-balance`: posted debit totals equal posted credit totals for each tested scope/date range.
2. `/reports/profit-and-loss`: sales and expense figures agree with the ledger and the selected period, not payment timing alone.
3. `/reports/balance-sheet`: assets equal liabilities plus equity with appropriate period profit handling.
4. `/reports/zatca-vat-return`: compare taxable sales/purchases and input/output VAT with source documents and journals; test notes and fee reversals under Premium.
5. `/reports`, `/accounting`, `/finance`, `/dashboard` and `/home`: verify navigation/overview totals agree with detailed records, and empty states do not invent results.
6. Test dates, branches, organizations, inactive/draft/cancelled documents and large datasets. Report accuracy/scalability remains a release gate; the current broader reports are not certified merely because a page loads.

## Part 22: Single-Invoice ZATCA (Starter/Plus)

1. `/settings/zatca`: choose sandbox first. Verify certificate and compliance status correspond to that environment, branch and seller/device identity.
2. Issue a compliance CSID using the environment's appropriate OTP and CSR/device configuration. Do not type invented request IDs or reuse a mismatched key.
3. Generate/submit the supported compliance tests. Inspect actual gateway validation, not just the popup. Complete the test set required for the device before requesting a production-type CSID.
4. Request the production-type CSID for that same environment using the real compliance request ID. A sandbox production-type certificate is still not live production onboarding.
5. Open a newly issued standard invoice, download XML and submit. Require explicit CLEARED evidence and preserved returned cleared XML.
6. Test a simplified invoice through reporting. Require explicit REPORTED evidence; its document status can differ from standard clearance.
7. Inspect available submission logs/validation messages and retain UUID/hash/XML. A queue response or HTTP success alone must not show acceptance.
8. Retry an accepted document: reuse stored evidence rather than calling the gateway/posting again. Uncertain outcomes require the documented recovery path, not blind resubmission.
9. Test VAT/certificate mismatch, expired certificate, invalid tax details and foreign scope. Errors should name the actual issue without exposing secrets.
10. Live production requires real authorized credentials, device onboarding, official validation and accountant/business sign-off. Do not use test VAT or sandbox credentials for live invoices.

## Part 23: Credit and Debit Notes (Premium)

1. Assign Premium for this section. From an issued invoice, create a linked credit-note draft with a reason and a fresh idempotency key.
2. Example: credit 50% of a 575.00 invoice = net 250.00, VAT 37.50, gross 287.50. Check remaining credit reservations and prevent over-crediting.
3. Issue once: revenue/VAT reversal and receivables adjustment must be balanced. Original invoice/history remain unchanged.
4. Create a debit note for a legitimate additional charge; verify its own number, reference, posting and original-invoice timeline.
5. Validate UBL BillingReference, note reason and the note's own clearance/reporting route; standard and simplified notes follow their respective flows.
6. Test foreign original invoice, concurrent credits, duplicate keys, changed payload, cancelled draft reservation release and rejected gateway response.
7. Limits: refunds/advance allocations are not automatically handled by issuing a credit note. Plus note creation is currently locked; resolve the commercial correction-policy decision before selling Plus.

## Part 24: Server PDFs and Advanced Aging (Premium)

1. Download backend-generated PDFs for standard invoice, simplified invoice, credit note and debit note. Browser print remains a separate action.
2. Check Arabic font/shaping, buyer/seller VAT, CR, UUID, actual ZATCA state, QR, line items, totals and payment state.
3. Test long text, multipage lines, missing records, foreign organization and unavailable PDF runtime/fonts. No credential material may appear.
4. In party statements, test current, 1-30, 31-60, 61-90 and 90+ due-age boundaries, overdue lists and available unallocated-credit sections.
5. Compare CSV/XLSX/PDF statements with the server calculation and historical cutoff. An unapplied-credit display is not a completed refund/allocation workflow.

## Part 25: Bill and Manual-Journal Approvals (Premium)

1. `/accounting/approvals`: configure a branch/currency/threshold policy and authorized approvers, including self-approval restrictions where needed.
2. Create an above-threshold draft bill/manual journal. Submit; it must appear in the correct approval inbox and remain unposted.
3. Approve from the configured identities; posting remains blocked until the required approvals are satisfied.
4. Reject with a reason, edit allowed draft financial fields and resubmit a new round. Old/stale approvals cannot authorize changed amounts.
5. Test concurrent approval and posting attempts; audit events remain immutable and one posting exists.
6. Test below-threshold, disabled policy, wrong organization/branch, self-approval and plan downgrade. Approval state must remain separate from accounting status.

## Part 26: Bank CSV/XLSX Import and Exact Matching (Premium)

1. From the SAR bank statement workspace, upload a CSV/XLSX within the 2 MB limit.
2. Map date, description, reference and amount or debit/credit. Preview and validate every row before confirming import.
3. Test bad dates, contradictory amounts, duplicates, stale preview revisions and a repeated import. Failed validation must not partially commit.
4. Auto-match unique amount/date/reference candidates only; ambiguous results remain unconfirmed.
5. Manually confirm an exact one-to-one match. Check reconciled line and statement audit event; then safely unmatch.
6. Test search, status filters, transaction pagination and import-batch history.

## Part 27: Bank Adjustments, Reversals and Period Locks (Premium)

1. From an unmatched item, explicitly select a valid non-bank/non-control counter account and post an adjustment. Do not use this to bypass invoice/bill settlement flows.
2. Verify posted bank/counter lines balance and the statement becomes ADJUSTED.
3. Reverse with reason and date. Original journal remains; an equal opposite journal is linked and the statement returns to eligible unmatched state.
4. Repeated reversal must not create another journal. Replacement adjustment requires explicit acknowledgement of the latest reversal.
5. Close a bank adjustment period with authorized owner/admin controls. Creation/reversal in closed dates fails atomically.
6. These bank-specific locks remain enforced alongside general-ledger period controls in Part 33. Test both independently; reopening one must not bypass the other.

## Part 28: Advanced Bank Matching (Premium)

1. Open Reviewed groups. Select +100.00 statement against +40.00/+60.00 ledger movements, then test +40.00/+60.00 statements against one +100.00 line.
2. Allocate 40.00 of a 100.00 movement; the remaining 60.00 stays available and partial status is visible. Finish in a second reviewed group.
3. Confirm only with exact allocation totals and a review reason. Mixed directions, over-allocation, duplicate selections and excess precision fail.
4. Unmatch the first group: only its allocations are released; the second group's history/state remains.
5. Explicit fee example: statement +100.00 vs ledger +111.50, fee net 10.00 + recoverable VAT 1.50, selected expense/input VAT accounts and supporting tax-invoice reference.
6. Unmatching a fee group creates its immutable fee reversal. Verify bank offset pairs and VAT-return impact in each posting period.
7. Matching reconciles bank ledger movements; it does not create invoice payments or change receivables. Record real payments first.
8. Limits: partial fee apportionment, FX imports/postings and silent write-offs are disabled.

## Part 29: Bulk ZATCA (Premium)

1. `/settings/zatca/bulk`: select 1-50 eligible issued invoices/notes in one branch/environment.
2. Queue a durable job; inspect per-invoice progress, validation messages, attempts and stored XML.
3. Verify standard clearance/simplified reporting evidence. Queue completion or HTTP 200 alone must not mark every invoice accepted.
4. Test duplicate selections, already accepted invoices, mismatched certificate/VAT, disabled plan/module and restricted roles.
5. Test worker restart, safe 429 backoff and uncertain-response recovery using the phase guide. Never regenerate a new payload to bypass an uncertain original outcome.

## Part 30: All Registry Modules, Including Unfinished Ones

| Registry module | Coverage/status |
| --- | --- |
| Finance | Onboarding/overview, sales, purchases and accounting parts above |
| Sales | Customers, quotations, invoices, payments and recurring drafts |
| Purchases | Suppliers, purchase bills, supplier payments and expenses |
| Catalog | Items/services and document line selection |
| Accounting | Accounts, manual/source journals, reconciliation and trial balance |
| Reports | P&L, balance sheet, VAT, account and party statements |
| ZATCA | Device onboarding, compliance, single submission and Premium bulk |
| Banking | Accounts, Plus manual reconciliation and Premium statement workflows |
| Users | Signup, invitations, memberships and role access |
| Branches | Real branch settings and organization/branch isolation |
| Inventory | Registry BETA; route points to Catalog. No complete inventory/warehouse/valuation acceptance flow is established by this guide |
| Fleet | COMING_SOON; no completed working flow |
| Projects | COMING_SOON; no completed working flow |
| Assets | COMING_SOON; no completed fixed-asset/depreciation flow |
| Intelligence | COMING_SOON; no completed AI/receipt-scanning flow |
| Automate | COMING_SOON; not a completed general automation engine. Recurring invoices are covered separately |

Enterprise custom API, dedicated database and advanced integrations are explicitly planned in the entitlement policy. Billing/quotas are skipped. Payroll, purchase orders, delivery notes, project profitability, bank-provider connections, POS integrations and full warehouse accounting have no established end-to-end module flow in this inspected route set. Do not advertise them as working.

## Part 31: Complete Negative and Operational Tests

1. Repeat each write with a viewer, wrong organization, wrong branch and insufficient plan. Test APIs directly, not only navigation locks.
2. Double click, retry after timeout and use two browser sessions on payments, posting, notes, matching and approval actions. Check one financial effect.
3. Test offline/slow requests, expired login, invalid input, empty lists, search/pagination, stale caches and mobile/RTL layouts.
4. Inspect audit and gateway history using available UI/APIs; lack of a visible audit screen is a gap, not evidence that auditing works.
5. Restart the backend during durable draft/ZATCA workflows and verify documented recovery. Monitor overdue recurring runs, failed jobs and uncertain gateway outcomes.
6. Before live use: production authentication/HTTPS/secrets, reviewed migrations, monitored services, backups and a proven restore drill. The no-backup development reset is not a production operating practice.
7. Run focused tests and production builds using phase guides. Existing repository-wide TypeScript failures still need resolution. Phase A/B repairs are not blanket certification: compare actual test figures and obtain accounting sign-off.
8. Security is partially hardened, not finished. Application-wide role/branch/origin enforcement changes await explicit approval and full regression testing. Private attachment ownership, production rate-limit failure policy, remaining error/log redaction and real multi-user Clerk tests remain release gates. A passing build does not clear them.

## Part 32: Final End-to-End Acceptance and Daily Routine

1. Fresh registration -> organization -> authorized plan -> users/branches -> catalog/customer/supplier -> opening balances.
2. Quote -> draft invoice -> issue -> actual ZATCA acceptance -> customer payment -> bank movement -> reconciliation -> customer statement -> reports.
3. Supplier bill -> approval if Premium policy requires -> post -> supplier payment -> bank movement -> reconciliation -> supplier statement -> reports.
4. Expense -> correct posting -> bank/cash movement -> reports, without duplicate entry as a bill.
5. Recurring run -> review generated draft -> ordinary issue/ZATCA/payment flow.
6. Premium correction -> linked note -> issue/ZATCA -> adjusted statements -> separate refund processing if needed.
7. Premium bank import -> reviewed matching/adjustment -> explicit reversal when necessary -> retained audit history.
8. End of day: review unpaid/overdue documents, failed/uncertain ZATCA jobs, recurring failures and unreconciled bank movements.
9. End of period: reconcile balances with accountant-approved trial balance, bank statement, receivables/payables and VAT evidence. Run the review/close/reopen and concurrent posting checks in Part 33.
10. Release only when core flows and negative tests have evidence, reports agree and an accountant signs off. Plus can be manually administered without billing, but that is not automated commercial subscription readiness.

## Part 33: General Accounting Period Closing

1. Open `/accounting/periods`. Use separate owner and accountant identities. Owner/accountant can define a period; only accountant reviews; only owner closes/reopens. Organization admin alone is not sufficient.
2. Define one organization-wide and one branch-specific period using current test dates. Definition dates/scope must remain immutable. Record required reason and actor evidence.
3. Follow OPEN -> REVIEWED -> CLOSED. Read the close checklist and explicitly acknowledge advisory findings; unreconciled movements are not automatically all blocking conditions.
4. In a closed scope/date, attempt invoice/bill issuance, payment, expense, note, manual journal, bank adjustment, fee and reversal posting. Each affected write must fail without a partial journal or changed balance. Draft/read/export access must remain separate.
5. Attempt to move an existing draft's posting date outside the lock. Verify original posting-date validation prevents bypass. Reversals require both original and reversal dates to be open; a new payment against an older invoice follows its own posting-date policy.
6. Race a close request against posting in two sessions. One transaction wins; no posting is allowed to commit against a period already closed under the lock. Retry safely.
7. Owner reopens with a reason; verify audit history and that review is required again. A different organization's period or a locked branch must never be bypassed.
8. Follow the detailed Phase C guide for every worker and posting entry point. Never delete, rewrite or backdate history to pass a close.

## Part 34: Controlled Test Fixtures and Evidence

1. Use one main test organization, two branches and a second organization for isolation. Create separate owner, accountant, viewer and branch-restricted identities. Keep platform-admin identity/access distinct.
2. Begin with Plus and SAR. Use one customer, supplier, 500.00 + 75.00 sales service and 200.00 + 30.00 bill. Record the actual generated document IDs; do not reuse sample IDs in API requests.
3. With only a 1,000.00 bank opening, fully collected 575.00 sale and fully paid 230.00 bill, the expected bank balance is 1,345.00, AR/AP are zero, output VAT is 75.00 and eligible input VAT is 30.00. If the bill uses an expense account, net operating profit is 300.00. Stock/COGS mapping changes that profit expectation. Compare before adding any other expense, note, fee or adjustment.
4. Preserve this baseline, then add one edge case at a time: partial payment, historical cutoff, rejected/uncertain ZATCA, closed period and concurrent retry. Recompute expected effects rather than comparing against the unchanged baseline.
5. Temporarily assign Starter to test blocked access, then Premium for Parts 23-29. Restore Plus afterwards. Do not treat locked or coming-soon modules as successful tests.
6. Record each test in this format: part/step, organization, branch, role, plan, document/run ID, expected figures/status, actual figures/status, PASS/FAIL/BLOCKED/NOT IMPLEMENTED and evidence location. Never put private keys, tokens or full sensitive payloads in evidence.
7. Complete all numbered parts. Part 30 accounts for every registry module, including placeholders; those modules require an honest NOT IMPLEMENTED result, not invented workflows. Failures in tenant isolation, duplicate postings, report equality, period locks or acceptance evidence block release.

## Detailed Phase Guides

- [Plan access and legacy exemptions](PHASE7_PLAN_PACKAGING_TESTING.md)
- [Recurring drafts](PHASE9_RECURRING_INVOICE_TESTING.md)
- [Customer/supplier statements](PHASE5_STATEMENT_TESTING.md)
- [Linked credit/debit notes](PHASE6_NOTE_TESTING.md)
- [Server-side PDFs](PHASE4_PDF_TESTING.md)
- [Bank import and matching](PHASE3_BANK_IMPORT_TESTING.md)
- [Bank adjustment reversal](PHASE8_BANK_REVERSAL_TESTING.md)
- [Advanced matching groups](PHASE12_BANK_MATCHING_TESTING.md)
- [Approvals](PHASE11_APPROVAL_WORKFLOWS_TESTING.md)
- [Bulk and durable single ZATCA submission](PHASE10_BULK_ZATCA_TESTING.md)
- [Deployment hardening](PRODUCTION_HARDENING.md)
- [Accounting integrity and invariant checks](PHASE_A_ACCOUNTING_INTEGRITY.md)
- [Accurate reports and historical cutoffs](PHASE_B_REPORTING_TESTING.md)
- [General accounting periods](PHASE_C_PERIOD_CLOSING_TESTING.md)
- [Security controls and remaining release gates](PHASE_D_SECURITY_TESTING.md)
