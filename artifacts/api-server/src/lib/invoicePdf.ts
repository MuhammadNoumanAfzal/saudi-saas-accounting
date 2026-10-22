import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import puppeteer, { type Browser } from 'puppeteer';
import QRCode from 'qrcode';

export type PdfParty = { name: string; nameAr?: string | null; vatNumber?: string | null;
  crNumber?: string | null; address?: string | null };
export type InvoicePdfData = {
  organizationId: string; id: string; invoiceNumber: string; invoiceType: string;
  issueDate: string; dueDate?: string | null; currency: string; status: string;
  subtotal: string; discountAmount: string; taxAmount: string; totalAmount: string;
  paidAmount: string; creditedAmount: string; outstandingAmount: string;
  billingReference?: string | null; adjustmentReason?: string | null;
  notes?: string | null; terms?: string | null; seller: PdfParty; buyer: PdfParty;
  zatca?: { status: string; environment: string; uuid?: string | null } | null;
  qrCode: string;
  items: Array<{ description: string; descriptionAr?: string | null; quantity: string;
    unitPrice: string; discountAmount: string; taxCategory: string; taxRate: string;
    taxAmount: string; lineTotal: string }>;
};

const TEMPLATE_VERSION = 'invoice-pdf-v1';
const CACHE_BYTES = 16 * 1024 * 1024;
const cache = new Map<string, { buffer: Buffer; expires: number }>();
const pending = new Map<string, Promise<Buffer>>();
let cacheBytes = 0;
let browserPromise: Promise<Browser> | undefined;
let fontCss: string | undefined;
let active = 0;
const waiters: Array<() => void> = [];

const escape = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const money = (value: string | number) => Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const label = (en: string, ar: string) => `${escape(en)} <span class="ar" lang="ar" dir="rtl">${ar}</span>`;
const text = (value: unknown) => `<bdi dir="auto">${escape(value || '-')}</bdi>`;

export function pdfFontsCss() {
  if (!fontCss) {
    const directory = process.env.INVOICE_PDF_FONT_DIR || [resolve(import.meta.dirname, 'assets/fonts'),
      resolve(import.meta.dirname, '../../assets/fonts')].find((path) => existsSync(resolve(path, 'NotoSansArabic.ttf')));
    if (!directory) throw new Error('Invoice PDF fonts are missing from the deployment.');
    const latin = readFileSync(resolve(directory, 'NotoSans.ttf')).toString('base64');
    const arabic = readFileSync(resolve(directory, 'NotoSansArabic.ttf')).toString('base64');
    fontCss = `@font-face{font-family:Noto;src:url(data:font/ttf;base64,${latin}) format('truetype');font-weight:100 900}
      @font-face{font-family:NotoArabic;src:url(data:font/ttf;base64,${arabic}) format('truetype');font-weight:100 900}`;
  }
  return fontCss;
}

const titles: Record<string, [string, string]> = {
  STANDARD: ['Tax Invoice', 'فاتورة ضريبية'], SIMPLIFIED: ['Simplified Tax Invoice', 'فاتورة ضريبية مبسطة'],
  CREDIT_NOTE: ['Credit Note', 'إشعار دائن'], DEBIT_NOTE: ['Debit Note', 'إشعار مدين'],
};

export function invoicePdfFilename(invoiceNumber: string) {
  return `${invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'invoice'}.pdf`;
}

export async function buildInvoicePdfHtml(data: InvoicePdfData) {
  const title = titles[data.invoiceType];
  if (!title || !data.items.length || data.items.length > 500) throw new Error('Unsupported invoice type or invoice line count.');
  const qr = await QRCode.toDataURL(data.qrCode, { width: 280, margin: 4, errorCorrectionLevel: 'M' });
  const party = (heading: string, ar: string, value: PdfParty) => `<section class="party"><h3>${label(heading, ar)}</h3>
    <strong>${text(value.name)}</strong>${value.nameAr ? `<div class="ar party-name" dir="rtl" lang="ar">${text(value.nameAr)}</div>` : ''}
    <div class="address">${text(value.address)}</div><dl><dt>${label('VAT No.', 'الرقم الضريبي')}</dt><dd>${text(value.vatNumber)}</dd>
    <dt>${label('CR No.', 'السجل التجاري')}</dt><dd>${text(value.crNumber)}</dd></dl></section>`;
  const breakdown = new Map<string, { category: string; rate: string; net: number; tax: number }>();
  for (const item of data.items) {
    const key = `${item.taxCategory}:${item.taxRate}`;
    const group = breakdown.get(key) || { category: item.taxCategory, rate: item.taxRate, net: 0, tax: 0 };
    group.net += Math.round((Number(item.lineTotal) - Number(item.taxAmount)) * 100);
    group.tax += Math.round(Number(item.taxAmount) * 100);
    breakdown.set(key, group);
  }
  const row = (en: string, ar: string, value: string, className = '') => `<div class="total-row ${className}"><span>${label(en, ar)}</span><strong>${money(value)} ${escape(data.currency)}</strong></div>`;
  const paymentStatus = data.invoiceType === 'CREDIT_NOTE' ? 'Receivables credit' : Number(data.outstandingAmount) === 0 ? 'Settled' : Number(data.paidAmount) > 0 ? 'Partially paid' : 'Unpaid';
  const date = (value: string | null | undefined) => value ? new Date(value).toISOString().slice(0, 10) : '-';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(title[0])} ${escape(data.invoiceNumber)}</title><style>${pdfFontsCss()}
    *{box-sizing:border-box}body{margin:0;color:#192b29;font:11px Noto,NotoArabic,sans-serif;line-height:1.35}
    .ar,[lang=ar]{font-family:NotoArabic,Noto,sans-serif}.ar{display:inline-block;color:#566763;font-size:10px}
    h1,h2,h3,p{margin:0}h1{font-size:25px;font-weight:700}h2{font-size:19px;margin-top:4px}h3{font-size:11px;color:#087e60;margin-bottom:10px}
    h3 .ar{display:block;color:#087e60}header{display:flex;justify-content:space-between;gap:20px;border-bottom:3px solid #087e60;padding-bottom:18px}
    .document{flex:1;min-width:0}.title-ar{display:block;font-size:17px}.number{font-size:18px;margin-top:12px;font-weight:650;overflow-wrap:anywhere}
    .qr{width:108px;text-align:center;flex-shrink:0}.qr img{width:108px;height:108px}.qr span{font-size:9px;color:#566763}
    .statuses{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;font-size:10px}.status{border:1px solid #cbd8d4;padding:3px 7px;border-radius:3px}
    .metadata{display:grid;grid-template-columns:1fr 1fr;gap:8px 25px;padding:16px 0;border-bottom:1px solid #dce5e2}.metadata div{overflow-wrap:anywhere}
    .metadata span{display:block;color:#566763;font-size:9px}.uuid{grid-column:1/-1}.parties{display:grid;grid-template-columns:1fr 1fr;gap:25px;padding:18px 0}
    .party{min-width:0;overflow-wrap:anywhere}.party strong{font-size:13px}.party-name{display:block;font-size:12px}.address{color:#566763;white-space:pre-wrap;margin:6px 0}
    dl{display:grid;grid-template-columns:auto 1fr;gap:4px 10px;margin:10px 0 0}dt{color:#566763;font-size:9px}dd{margin:0;text-align:right;overflow-wrap:anywhere}
    .reference{background:#f2f7f5;border-left:3px solid #087e60;padding:10px;margin-bottom:16px;overflow-wrap:anywhere;white-space:pre-wrap}
    table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:10px}thead{display:table-header-group}th{background:#edf4f1;text-align:left;color:#304842;font-weight:600}
    th .ar{display:block;font-size:9px}th,td{padding:9px 6px;border-bottom:1px solid #dce5e2;vertical-align:top;overflow-wrap:anywhere}
    tr{break-inside:avoid}.num{text-align:right;font-variant-numeric:tabular-nums}.description-ar{display:block;text-align:right;margin-top:3px;font-size:10px}
    .summary{display:flex;justify-content:space-between;gap:22px;margin-top:20px;break-inside:avoid}.vat{width:46%}.vat th,.vat td{padding:7px 5px;font-size:9px}
    .totals{width:50%;min-width:0}.total-row{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid #e4ebe8;font-size:10px}
    .total-row .ar{display:block;font-size:9px}.total-row strong{white-space:nowrap;font-variant-numeric:tabular-nums}.grand{font-size:14px;color:#087e60;border-top:2px solid #087e60;margin-top:6px}
    .grand .ar{color:#087e60}.notes{padding-top:20px;white-space:pre-wrap;overflow-wrap:anywhere}.notes h3{margin:0 0 5px}.notes section{margin-bottom:12px;break-inside:avoid}
    footer{margin-top:14px;padding-top:8px;border-top:1px solid #dce5e2;color:#566763;font-size:9px;break-inside:avoid}
    header{padding-bottom:12px}.metadata{padding:10px 0;gap:5px 25px}.parties{padding:12px 0}
    .party h3{margin-bottom:6px}.summary{margin-top:12px}.total-row{padding:4px 0}
    .notes{padding-top:12px}.notes section{margin-bottom:8px}.reference{padding:7px;margin-bottom:10px}
    h3 .ar{display:inline-block;float:right}.notes h3{white-space:normal}.metadata .ar{display:inline}
  </style></head><body><header><div class="document"><h1>${title[0]}</h1><h2 class="ar title-ar" lang="ar" dir="rtl">${title[1]}</h2>
    <div class="number">${text(data.invoiceNumber)}</div><div class="statuses"><span class="status">${escape(data.status.replaceAll('_', ' '))}</span><span class="status">${escape(paymentStatus)}</span>
    <span class="status">ZATCA: ${escape(data.zatca?.status || 'Not submitted')}${data.zatca ? ` (${escape(data.zatca.environment)})` : ''}</span></div></div>
    <div class="qr"><img src="${qr}" alt="Invoice QR code"><span>${label('Invoice QR', 'رمز الفاتورة')}</span></div></header>
    <div class="metadata"><div><span>${label('Issue date', 'تاريخ الإصدار')}</span>${date(data.issueDate)}</div><div><span>${label('Due date', 'تاريخ الاستحقاق')}</span>${date(data.dueDate)}</div>
    <div class="uuid"><span>${label('Invoice UUID', 'معرف الفاتورة')}</span>${text(data.zatca?.uuid || data.id)}</div></div>
    <div class="parties">${party('Seller', 'المورد', data.seller)}${party('Buyer', 'المشتري', data.buyer)}</div>
    ${data.billingReference ? `<div class="reference"><strong>${label('Original invoice', 'الفاتورة الأصلية')}:</strong> ${text(data.billingReference)}<br><strong>${label('Adjustment reason', 'سبب التعديل')}:</strong> ${text(data.adjustmentReason)}</div>` : ''}
    <table aria-label="Invoice items"><colgroup><col style="width:4%"><col style="width:30%"><col style="width:8%"><col style="width:14%"><col style="width:10%"><col style="width:14%"><col style="width:20%"></colgroup><thead><tr>
    <th>#</th><th>${label('Description', 'الوصف')}</th><th class="num">${label('Qty', 'الكمية')}</th><th class="num">${label('Unit price', 'سعر الوحدة')}</th><th class="num">${label('VAT %', 'الضريبة')}</th><th class="num">${label('VAT', 'الضريبة')}</th><th class="num">${label('Total', 'الإجمالي')}</th></tr></thead><tbody>
    ${data.items.map((item, index) => `<tr><td>${index + 1}</td><td>${text(item.description)}${item.descriptionAr ? `<span class="ar description-ar" lang="ar" dir="rtl">${text(item.descriptionAr)}</span>` : ''}${Number(item.discountAmount) > 0 ? `<small>Discount: ${money(item.discountAmount)}</small>` : ''}</td>
      <td class="num">${Number(item.quantity).toLocaleString('en-US', { maximumFractionDigits: 4 })}</td><td class="num">${money(item.unitPrice)}</td><td class="num">${Number(item.taxRate)}%</td><td class="num">${money(item.taxAmount)}</td><td class="num"><strong>${money(item.lineTotal)}</strong></td></tr>`).join('')}
    </tbody></table><div class="summary"><section class="vat"><h3>${label('VAT breakdown', 'تفصيل الضريبة')}</h3><table><thead><tr><th>${label('Category', 'الفئة')}</th><th class="num">${label('Net', 'الصافي')}</th><th class="num">${label('VAT', 'الضريبة')}</th></tr></thead><tbody>${[...breakdown.values()].map((group) => `<tr><td>${escape(group.category.replaceAll('_', ' '))}<br>${Number(group.rate)}%</td><td class="num">${money(group.net / 100)}</td><td class="num">${money(group.tax / 100)}</td></tr>`).join('')}</tbody></table></section>
    <section class="totals">${row('Net subtotal', 'الصافي قبل الضريبة', data.subtotal)}${Number(data.discountAmount) > 0 ? row('Discount included', 'الخصم المحتسب', data.discountAmount) : ''}${row('VAT', 'ضريبة القيمة المضافة', data.taxAmount)}${row('Total', 'الإجمالي', data.totalAmount, 'grand')}
    ${data.invoiceType === 'CREDIT_NOTE' ? '' : `${row('Paid', 'المدفوع', data.paidAmount)}${Number(data.creditedAmount) > 0 ? row('Credits applied', 'الإشعارات الدائنة', data.creditedAmount) : ''}${row('Amount due', 'المبلغ المستحق', data.outstandingAmount)}`}</section></div>
    <div class="notes">${data.notes ? `<section><h3>${label('Notes', 'ملاحظات')}</h3>${text(data.notes)}</section>` : ''}${data.terms ? `<section><h3>${label('Terms', 'الشروط')}</h3>${text(data.terms)}</section>` : ''}</div>
    <footer>${text(data.seller.name)} | ${text(data.invoiceNumber)} | ${escape(data.currency)}</footer></body></html>`;
}

async function browser() {
  if (!browserPromise) {
    browserPromise = puppeteer.launch({ headless: true, executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
      timeout: 30000, args: process.env.PDF_CHROMIUM_NO_SANDBOX === 'true' ? ['--no-sandbox', '--disable-setuid-sandbox'] : [] })
      .then((instance) => { instance.once('disconnected', () => { browserPromise = undefined; }); return instance; })
      .catch((error) => { browserPromise = undefined; throw error; });
  }
  return browserPromise;
}

async function render(html: string): Promise<Buffer> {
  if (active >= 2) await new Promise<void>((done) => waiters.push(done)); else active++;
  let context;
  try {
    context = await (await browser()).createBrowserContext();
    const page = await context.newPage();
    await page.setJavaScriptEnabled(false);
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      void (request.url().startsWith('data:') || request.url() === 'about:blank' ? request.continue() : request.abort()).catch(() => undefined);
    });
    await page.setContent(html, { waitUntil: 'load', timeout: 30000 });
    return Buffer.from(await page.pdf({ format: 'A4', printBackground: true, waitForFonts: true, tagged: true,
      margin: { top: '14mm', right: '14mm', bottom: '18mm', left: '14mm' }, timeout: 30000,
      displayHeaderFooter: true, headerTemplate: '<span></span>',
      footerTemplate: '<div style="font-size:9px;color:#697973;width:100%;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>' }));
  } finally {
    if (context) await context.close().catch(() => undefined);
    const next = waiters.shift();
    if (next) next(); else active--;
  }
}

export function generateInvoicePdf(data: InvoicePdfData): Promise<Buffer> {
  const key = createHash('sha256').update(TEMPLATE_VERSION).update(JSON.stringify(data)).digest('hex');
  return cachedPdf(key, () => buildInvoicePdfHtml(data));
}

export function generateReportPdf(html: string): Promise<Buffer> {
  return cachedPdf(createHash('sha256').update('report-v1').update(html).digest('hex'), async () => html);
}

function cachedPdf(key: string, html: () => Promise<string>): Promise<Buffer> {
  for (const [id, entry] of cache) if (entry.expires < Date.now()) { cache.delete(id); cacheBytes -= entry.buffer.length; }
  const cached = cache.get(key);
  if (cached) { cache.delete(key); cache.set(key, cached); return Promise.resolve(cached.buffer); }
  const existing = pending.get(key);
  if (existing) return existing;
  if (pending.size >= 10) return Promise.reject(Object.assign(new Error('PDF service is busy. Try again shortly.'), { statusCode: 503 }));
  const promise = html().then(render).then((buffer) => {
    if (buffer.length <= CACHE_BYTES) {
      while (cacheBytes + buffer.length > CACHE_BYTES || cache.size >= 64) {
        const oldest = cache.keys().next().value;
        if (!oldest) break;
        cacheBytes -= cache.get(oldest)!.buffer.length; cache.delete(oldest);
      }
      cache.set(key, { buffer, expires: Date.now() + 300000 }); cacheBytes += buffer.length;
    }
    return buffer;
  }).finally(() => pending.delete(key));
  pending.set(key, promise);
  return promise;
}

export async function invoicePdfAttachment(data: InvoicePdfData) {
  return { filename: invoicePdfFilename(data.invoiceNumber), contentType: 'application/pdf', content: await generateInvoicePdf(data) };
}

export async function closeInvoicePdfBrowser() {
  const current = browserPromise;
  browserPromise = undefined;
  if (current) await (await current).close();
  cache.clear(); cacheBytes = 0;
}
