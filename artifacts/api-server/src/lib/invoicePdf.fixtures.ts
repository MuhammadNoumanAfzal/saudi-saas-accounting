import type { InvoicePdfData } from './invoicePdf';

export const sampleInvoicePdf: InvoicePdfData = {
  organizationId: '10000000-0000-4000-8000-000000000001', id: '20000000-0000-4000-8000-000000000001',
  invoiceNumber: 'INV-00124', invoiceType: 'STANDARD', issueDate: '2026-10-03T09:30:00Z',
  dueDate: '2026-10-18T09:30:00Z', currency: 'SAR', status: 'CLEARED', subtotal: '2000.00',
  discountAmount: '100.00', taxAmount: '300.00', totalAmount: '2300.00', paidAmount: '500.00',
  creditedAmount: '0.00', outstandingAmount: '1800.00',
  seller: { name: 'Example Saudi Logistics & Supply Co.', nameAr: 'شركة المثال للخدمات اللوجستية',
    vatNumber: '310998877600003', crNumber: '1010889922', address: '123 King Fahd Road, Al Olaya, Riyadh, 12211, Saudi Arabia' },
  buyer: { name: 'Riyadh Trading Company', nameAr: 'شركة الرياض التجارية', vatNumber: '318123456700003',
    crNumber: '1010123456', address: '456 Prince Sultan Street, Riyadh, 11564, Saudi Arabia' },
  zatca: { status: 'CLEARED', environment: 'sandbox', uuid: '20000000-0000-4000-8000-000000000001' },
  qrCode: 'AQZTaW1wbGUCDzMxMDk5ODg3NzYwMDAwMw==',
  notes: 'Services supplied under agreement 2026-105.\nالخدمات مقدمة وفقاً للاتفاقية.',
  terms: 'Payment within 15 days. Bank transfer reference: INV-00124.',
  items: [
    { description: 'Accounting and bookkeeping services - October 2026', descriptionAr: 'خدمات المحاسبة ومسك الدفاتر - أكتوبر ٢٠٢٦',
      quantity: '1', unitPrice: '1100.00', discountAmount: '100.00', taxCategory: 'STANDARD', taxRate: '15', taxAmount: '150.00', lineTotal: '1150.00' },
    { description: 'Monthly VAT reporting and reconciliation', descriptionAr: 'إعداد تقارير ضريبة القيمة المضافة والتسوية الشهرية',
      quantity: '2', unitPrice: '500.00', discountAmount: '0.00', taxCategory: 'STANDARD', taxRate: '15', taxAmount: '150.00', lineTotal: '1150.00' },
  ],
};
