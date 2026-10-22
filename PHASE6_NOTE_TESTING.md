# Credit/Debit Notes: Implementation and Test Flow

## Implemented

- Create linked drafts from an issued invoice using Credit Note or Debit Note.
- Store original_invoice_id, billing_reference and a mandatory adjustment reason.
- Preserve original customer, currency and branch. References must belong to the same organization.
- Reserve credit amounts for drafts; cancelled drafts release their reservation.
- Validate gross amount, revenue and VAT against remaining original amounts under a database row lock.
- Require a UUID idempotency key; retries return the same document and changed requests conflict.
- Issue notes and their journals in one transaction. Repeated issuance posts once.
- Credit: debit revenue/VAT, credit receivables. Debit: debit receivables, credit revenue/VAT.
- Issued documents cannot be edited or cancelled. Create an adjustment instead.
- Show linked documents, original reference and reason. Print/Save PDF uses the note's own document.
- XML uses 381/383, the original invoice subtype, BillingReference and PaymentMeans/InstructionNote.
- Standard notes use clearance; simplified notes use reporting by default.
- Preserve payment status after accepted ZATCA submission.
- Customer statements credit credit notes; account ledgers do not duplicate posted invoice/note rows.

## API and Database

POST /api/organizations/:organizationId/invoices/:invoiceId/notes

```json
{
  "noteType": "CREDIT_NOTE",
  "percentage": 50,
  "reason": "Returned goods",
  "idempotencyKey": "a6345a9e-d54c-4fd8-8e3e-410b16809a88"
}
```

Optional items use the invoice item input shape for individual adjustments.
The percentage applies to copied original line quantities and discounts.
Debit notes are not limited by the credit reservation budget.

Existing detail, draft update, status, payment, signed XML and ZATCA submission routes handle the notes.
Invoice detail includes linkedNotes, originalInvoice, paidAmount, creditedAmount,
remainingCreditAmount and outstandingAmount. History returns the latest 100 notes.

Migrations applied to the configured database during implementation:

- lib/db/migrations/20261003_plus_banking_reconciliation.sql
- lib/db/migrations/20261003_credit_debit_note_linking.sql

The banking migration was required because the existing journal line schema includes reconciliation columns.
Apply both additive migrations to any other deployment before restarting its server.

## Manual Test Checklist

1. Create and issue a SAR 1,000 + SAR 150 VAT invoice in a test organization.
2. Open its detail. Create a 50% credit with a reason. Confirm CN number, Draft status,
   original reference, SAR 500 subtotal, SAR 75 VAT and SAR 575 total.
3. Confirm the original's linked document history and remaining credit of SAR 575.
4. Submit another 60% credit. Expect a conflict; verify that no partial document or journal remains.
5. Issue the 50% credit twice. Verify only one journal: Dr revenue 500, Dr VAT 75, Cr receivables 575.
6. Check customer/account ledgers: the credit reduces the balance and drafts do not affect balances.
7. Try editing/cancelling the issued credit or recording a customer receipt against it. All must fail.
8. Cancel a draft credit, then confirm its reservation is available again.
9. Create and issue a 40% debit. Verify Dr receivables 460, Cr revenue 400, Cr VAT 60.
10. Print both notes separately. Verify document titles, original reference, reason and totals.
11. Download signed XML. Verify 381/383, BillingReference ID and escaped adjustment reason.
12. Using matching sandbox VAT/certificate credentials, submit a standard note and verify CLEARANCE/CLEARED.
    Repeat with a simplified original and verify REPORTING/REPORTED. Inspect submission logs and gateway errors.
13. Repeat a create request with the same idempotencyKey and identical body. It must return the same ID.
    Changing the request body under the same key must conflict.
14. Try another organization's original invoice ID and a Draft/Cancelled original. References must fail.
15. Start two simultaneous credits whose combined amount exceeds the original. Only the allowed reservation succeeds.
16. Record payment on the original after issuing a credit. Amount above the adjusted outstanding balance must fail.

## Automated Checks and Limits

```powershell
pnpm --filter @workspace/api-server exec vitest run src/routes/invoice-notes.test.ts src/lib/zatcaSigner.test.ts --fileParallelism=false
pnpm --filter @workspace/api-server run build
pnpm --filter @workspace/saudi-accounting run build
```

Database integration tests create isolated test organizations and remove their own fixtures.
Run them against a test database. The XML tests use a generated test key and make no gateway calls.

Local tests do not establish ZATCA approval. Live note clearance/reporting still needs the sandbox tests above.
PDF output remains browser Print/Save PDF. Full application TypeScript checks have existing errors outside this phase.
The browser automation runtime could not connect in this environment, so manual UI/mobile/print checks remain.

ZATCA reference: https://www.zatca.gov.sa/ar/E-Invoicing/SystemsDevelopers/Documents/20230519_ZATCA_Electronic_Invoice_XML_Implementation_Standard_%20vF.pdf
