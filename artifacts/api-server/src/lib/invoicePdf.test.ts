import { afterAll, describe, expect, it } from 'vitest';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { buildInvoicePdfHtml, generateInvoicePdf, closeInvoicePdfBrowser, invoicePdfFilename, invoicePdfAttachment } from './invoicePdf';
import { sampleInvoicePdf } from './invoicePdf.fixtures';

afterAll(closeInvoicePdfBrowser);
describe('Server invoice PDFs', () => {
  it('escapes user content, embeds Arabic/English fonts, and does not invent acceptance', async () => {
    const html = await buildInvoicePdfHtml({ ...sampleInvoicePdf, zatca: null,
      notes: '<script>fetch("https://evil.test")</script>', buyer: { name: 'Buyer <img src="http://127.0.0.1">' } });
    expect(html).toContain('ZATCA: Not submitted');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src="http:');
    expect(html).toContain('font-family:NotoArabic');
    expect(html).toContain('lang="ar" dir="rtl"');
    expect(invoicePdfFilename('../bad\r\nfilename')).not.toMatch(/[\r\n/]/);
  });

  it.each(['STANDARD', 'SIMPLIFIED', 'CREDIT_NOTE', 'DEBIT_NOTE'])('renders %s with readable Arabic and correct reference metadata', async (invoiceType) => {
    const notes = invoiceType.includes('NOTE');
    const data = { ...sampleInvoicePdf, invoiceType, invoiceNumber: `${invoiceType}-00124`,
      billingReference: notes ? 'INV-00100' : null, adjustmentReason: notes ? 'Returned services / تعديل الخدمات' : null };
    const pdf = await generateInvoicePdf(data);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdfjs.getDocument({ data: new Uint8Array(pdf), useSystemFonts: false });
    const document = await task.promise;
    try {
      const page = await document.getPage(1);
      const content = await page.getTextContent();
      const extracted = content.items.map((item) => 'str' in item ? item.str : '').join(' ');
      expect(extracted).toContain(data.invoiceNumber);
      expect(extracted).toContain('2,300.00');
      expect(extracted).toContain('310998877600003');
      expect(extracted).toMatch(/[\u0600-\u06ff]/);
      if (notes) expect(extracted).toContain('INV-00100');
      if (process.env.PDF_WRITE_QA === 'true') {
        const directory = resolve(process.cwd(), '../../output/pdf');
        await mkdir(directory, { recursive: true });
        await writeFile(resolve(directory, `${invoiceType.toLowerCase()}-sample.pdf`), pdf);
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
        await page.render({ canvas: canvas as never, canvasContext: canvas.getContext('2d') as never, viewport }).promise;
        await writeFile(resolve(directory, `${invoiceType.toLowerCase()}-sample.png`), canvas.toBuffer('image/png'));
      }
      expect(document.numPages).toBe(1);
    } finally { await task.destroy(); }
  }, 60000);

  it('deduplicates concurrent renders, invalidates on payment changes and supports attachments', async () => {
    const data = { ...sampleInvoicePdf, invoiceNumber: 'CACHE-TEST' };
    const [a, b] = await Promise.all([generateInvoicePdf(data), generateInvoicePdf(data)]);
    expect(a).toBe(b);
    const changed = await generateInvoicePdf({ ...data, paidAmount: '700.00', outstandingAmount: '1600.00' });
    expect(changed.equals(a)).toBe(false);
    const attachment = await invoicePdfAttachment(data);
    expect(attachment.filename).toBe('CACHE-TEST.pdf');
    expect(attachment.contentType).toBe('application/pdf');
    expect(attachment.content).toBe(a);
  }, 60000);

  it('paginates long invoices without missing lines or totals', async () => {
    const items = Array.from({ length: 80 }, (_, i) => ({ ...sampleInvoicePdf.items[0],
      description: `ITEM-${i + 1}: ${'Long detailed description with English and Arabic text. '.repeat(3)}` }));
    const pdf = await generateInvoicePdf({ ...sampleInvoicePdf, items });
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdfjs.getDocument({ data: new Uint8Array(pdf) });
    const document = await task.promise;
    try {
      expect(document.numPages).toBeGreaterThan(2);
      const text = [];
      for (let i = 1; i <= document.numPages; i++) {
        const page = await document.getPage(i), content = await page.getTextContent();
        text.push(content.items.map((item) => 'str' in item ? item.str : '').join(' '));
      }
      expect(text.join(' ')).toContain('ITEM-80:');
      expect(text.at(-1)).toContain('2,300.00');
    } finally { await task.destroy(); }
  }, 60000);
});
