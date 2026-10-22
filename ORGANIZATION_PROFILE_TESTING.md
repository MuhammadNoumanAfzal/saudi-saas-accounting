# Organization Profile Checks

1. Open `/settings/organization` as an active organization owner/admin. Other roles must not save or upload a logo, including by direct PATCH request.
2. Clear the legal name and try Save: no write; inline error. Repeat with malformed VAT, CR, email, website, postal/building/additional numbers. Blank optional fields are allowed; validation checks format, not official registration.
3. Set valid details, save, reload and confirm persistence. Repeat for every fiscal start month. Unsupported currency/timezone/document-format changes must fail through direct API requests.
4. Choose a PNG/JPG/WebP logo from the computer (up to 2 MB). Confirm preview; Save and reload. Remove logo, Save and reload. The server persists a decoded PNG up to 200 KB and 512 x 512 in the organization's existing logo field; this is not a public upload URL.
5. Try SVG, corrupted content, excessive size and unsupported MIME. No invalid logo should be saved. New remote logo URLs are rejected; unchanged legacy values are retained.
6. Attempt another organization's ID and inactive membership: API must deny changes. Confirm original organization remains unchanged.
7. Test desktop/mobile, keyboard access, disabled states and inline errors. No dummy VAT/city or verification claims should appear.

Automated: `organizationProfile.test.ts`, `organizationSettings.test.ts`, and `scripts/org-settings-ui-qa.mjs` (mocked API; not proof of live tenant integration).

Limitations: this phase adds profile logo persistence/preview, not logo placement in every invoice/PDF template. Application-wide attachment ownership remains separate. Fiscal-month setting does not auto-close periods or rewrite existing journals. Production release still requires the broader authorization and accounting checks in the complete runbook.
