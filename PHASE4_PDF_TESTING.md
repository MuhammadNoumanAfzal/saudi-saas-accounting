# Server Invoice PDFs

## Implemented

GET /api/organizations/:organizationId/invoices/:invoiceId/pdf

- Server-side Puppeteer/Chromium PDF generation; browser Print is not used.
- Tax invoice, simplified tax invoice, credit note and debit note titles.
- Embedded Noto Sans and Noto Sans Arabic with OFL license files.
- Arabic shaping/RTL text and English labels, including bilingual descriptions.
- Seller and buyer VAT/CR numbers and available addresses; absent details show a dash.
- Invoice UUID, document status, payment status and accepted ZATCA status/environment.
- Cleared XML QR when available. Otherwise accepted stored QR or a Phase 1 TLV
  generated from the actual invoice/seller details. A QR alone does not establish Phase 2 compliance.
- Line items, discounts, VAT breakdown, totals, receipts, applied credits and outstanding amount.
- Original invoice reference and adjustment reason on credit/debit notes.
- A4 pagination, repeating item headers and page numbers.
- Frontend Download PDF button uses the protected backend endpoint with loading/error states.
- Internal email attachment helper returns filename, application/pdf and a Buffer. No emails are sent.

## Access and Cache

The existing authentication and sales entitlement middleware verifies organization membership.
The data lookup then verifies invoice organization and active branch before loading other data.
The template uses an explicit public DTO; no credentials table, private key or CSID secrets are read.
Cleared XML is parsed only to select its QR value; no gateway response is embedded in a PDF.

Customer text is HTML escaped. JavaScript is disabled, external/file requests are blocked,
and each render uses a new isolated browser context. Fonts and QR images are embedded.

Two renders can run concurrently, with a bounded queue. Identical requests share rendering.
The process cache has a five-minute TTL, a 16 MB limit and a 64-document limit.
Its hash includes organization, invoice, current public seller/buyer data, items, balances,
notes, accepted ZATCA data, QR and template version. Changes regenerate automatically.
Ownership is checked on every request before cache access. HTTP responses are private/no-store.

## Deployment

```powershell
pnpm install --frozen-lockfile
pnpm --filter @workspace/api-server exec puppeteer browsers install chrome
pnpm --filter @workspace/api-server run build
```

The build copies assets/fonts into dist/assets/fonts, including font licenses.
Ship the complete dist directory and install the production dependencies.
Chromium must be installed for the runtime user or configure PUPPETEER_EXECUTABLE_PATH.
Linux deployments also need Chromium system dependencies. Provision these in the container image.
Keep Chromium's sandbox enabled. PDF_CHROMIUM_NO_SANDBOX=true is available only for deployments
whose container isolation requires it. INVOICE_PDF_FONT_DIR can override the bundled font directory.

The engine does not require ZATCA private keys or working gateway connectivity to generate a PDF.
No database migration is needed for this phase.

## Tests

```powershell
pnpm --filter @workspace/api-server exec vitest run src/lib/invoicePdf.test.ts src/lib/invoicePdfHandler.test.ts src/lib/invoicePdfData.test.ts --fileParallelism=false
```

Tests cover all four templates, embedded Arabic text, multiple pages, attachment metadata,
cache invalidation, concurrent duplicates, escaped content, missing invoices, unauthorized
users/organizations, SQL organization/branch scoping, cleared QR extraction and sanitized errors.
They use synthetic fixture data and do not modify the database or send gateway requests.

Manual test flow:

1. Open a test invoice and click Download PDF. It should download without a print dialog.
2. Open the file offline and verify Arabic names/descriptions, seller/buyer VAT/CR, dates and UUID.
3. Compare every line, VAT category, discount, total and payment balance with the invoice ledger.
4. Record a payment, then download again. Paid/outstanding amounts should change.
5. Create linked credit/debit notes. Download each and verify its own title, number and original reference.
6. Submit a document in sandbox. Download it again and verify its accepted status and sandbox label.
7. Test an invoice with long descriptions and many rows; confirm repeated headings, final totals and page numbers.
8. Request the endpoint without authentication or with another organization's ID. Expect 401/403; a foreign invoice in an allowed organization returns 404.
9. Temporarily stop Chromium or set an invalid executable path in a test deployment. Expect a friendly 503 without private paths/secrets.

PDF QA samples and their rendered pages are in output/pdf when PDF_WRITE_QA=true is set during the tests.
The full application still has pre-existing TypeScript errors outside this phase.

References:
- https://pptr.dev/guides/pdf-generation
- https://github.com/google/fonts/tree/main/ofl/notosansarabic
