import { generateKeyPairSync } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { buildSignedZatcaInvoice } from './zatcaSigner';

const oldKey = process.env.ZATCA_PRIVATE_KEY_PEM;
afterAll(() => { if (oldKey === undefined) delete process.env.ZATCA_PRIVATE_KEY_PEM; else process.env.ZATCA_PRIVATE_KEY_PEM = oldKey; });
describe('ZATCA linked note XML', () => {
  const input = { invoiceNumber: 'CN-00001', invoiceType: 'CREDIT_NOTE', originalInvoiceType: 'STANDARD',
    billingReference: 'INV-00001 & original', adjustmentReason: 'Returned <goods>', issueDate: '2026-10-03T10:00:00Z',
    subtotal: '100.00', taxAmount: '15.00', totalAmount: '115.00',
    seller: { name: 'Seller', vatNumber: '399999999900003' }, buyer: { name: 'Buyer', vatNumber: '399999999800003' },
    lines: [{ description: 'Service', quantity: 1, unitPrice: 100, taxAmount: 15, lineTotal: 115 }] };
  it.each([['CREDIT_NOTE', '381'], ['DEBIT_NOTE', '383']])('sets %s type, billing reference and adjustment reason', (invoiceType, code) => {
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'secp256k1', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
    process.env.ZATCA_PRIVATE_KEY_PEM = privateKey;
    const payload = buildSignedZatcaInvoice({ ...input, invoiceType });
    expect(payload.signedXml).toContain(`<cbc:InvoiceTypeCode name="0100000">${code}</cbc:InvoiceTypeCode>`);
    expect(payload.signedXml).toContain('<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>INV-00001 &amp; original</cbc:ID>');
    expect(payload.signedXml).toContain('<cbc:InstructionNote>Returned &lt;goods&gt;</cbc:InstructionNote>');
    expect(Buffer.from(payload.invoice, 'base64').toString()).toBe(payload.signedXml);
    const simplified = buildSignedZatcaInvoice({ ...input, invoiceType, originalInvoiceType: 'SIMPLIFIED' });
    expect(simplified.signedXml).toContain(`<cbc:InvoiceTypeCode name="0200000">${code}</cbc:InvoiceTypeCode>`);
  });
  it('rejects notes without their reference/reason', () => {
    expect(() => buildSignedZatcaInvoice({ ...input, billingReference: null })).toThrow('original invoice reference');
    expect(() => buildSignedZatcaInvoice({ ...input, adjustmentReason: '' })).toThrow('adjustment reason');
  });
});
