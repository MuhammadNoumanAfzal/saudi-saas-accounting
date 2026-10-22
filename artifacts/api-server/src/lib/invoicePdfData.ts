import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db, invoicesTable, invoiceItemsTable, organizationsTable, organizationBranchesTable,
  businessPartiesTable, partyAddressesTable, zatcaSubmissionLogsTable } from '@workspace/db';
import { XMLParser } from 'fast-xml-parser';
import { generateZatcaTlvQrCode } from './zatca';
import { getPostedAmount } from './accountingPost';
import type { InvoicePdfData } from './invoicePdf';

export function clearedInvoiceQr(response: unknown): string | null {
  const encoded = (response as { clearedInvoice?: unknown } | null)?.clearedInvoice;
  if (typeof encoded !== 'string' || encoded.length > 3 * 1024 * 1024) return null;
  try {
    const xml = Buffer.from(encoded, 'base64').toString('utf8');
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) return null;
    const parsed = new XMLParser({ removeNSPrefix: true, parseTagValue: false, processEntities: false }).parse(xml);
    const references = parsed.Invoice?.AdditionalDocumentReference;
    const qr = (Array.isArray(references) ? references : [references]).find((item) => item?.ID === 'QR');
    const value = qr?.Attachment?.EmbeddedDocumentBinaryObject;
    return typeof value === 'string' && value.length <= 16384 ? value : null;
  } catch { return null; }
}

export async function loadInvoicePdfData(organizationId: string, invoiceId: string, branchId: string | null): Promise<InvoicePdfData | null> {
  const [invoice] = await db.select().from(invoicesTable).where(and(eq(invoicesTable.organizationId, organizationId),
    eq(invoicesTable.id, invoiceId), ...(branchId ? [eq(invoicesTable.branchId, branchId)] : []))).limit(1);
  if (!invoice) return null;
  const [sellerRows, branchRows, buyerRows, addressRows, items, submissions, paidAmount, creditRows] = await Promise.all([
    db.select().from(organizationsTable).where(eq(organizationsTable.id, organizationId)).limit(1),
    invoice.branchId ? db.select().from(organizationBranchesTable).where(and(eq(organizationBranchesTable.organizationId, organizationId), eq(organizationBranchesTable.id, invoice.branchId))).limit(1) : Promise.resolve([]),
    db.select().from(businessPartiesTable).where(and(eq(businessPartiesTable.organizationId, organizationId), eq(businessPartiesTable.id, invoice.customerId))).limit(1),
    db.select().from(partyAddressesTable).where(and(eq(partyAddressesTable.organizationId, organizationId), eq(partyAddressesTable.partyId, invoice.customerId)))
      .orderBy(desc(partyAddressesTable.isDefaultBilling), desc(partyAddressesTable.updatedAt), partyAddressesTable.id).limit(1),
    db.select().from(invoiceItemsTable).where(eq(invoiceItemsTable.invoiceId, invoiceId)).orderBy(invoiceItemsTable.sortOrder, invoiceItemsTable.id).limit(501),
    db.select({ uuid: zatcaSubmissionLogsTable.uuid, status: zatcaSubmissionLogsTable.zatcaStatus,
      result: zatcaSubmissionLogsTable.status, environment: zatcaSubmissionLogsTable.environment,
      response: zatcaSubmissionLogsTable.responsePayload }).from(zatcaSubmissionLogsTable)
      .where(and(eq(zatcaSubmissionLogsTable.organizationId, organizationId), eq(zatcaSubmissionLogsTable.invoiceId, invoiceId),
        inArray(zatcaSubmissionLogsTable.status, ['ACCEPTED', 'ACCEPTED_WITH_WARNINGS'])))
      .orderBy(desc(zatcaSubmissionLogsTable.submittedAt), desc(zatcaSubmissionLogsTable.id)).limit(1),
    getPostedAmount(organizationId, 'CUSTOMER_PAYMENT', invoiceId, '10300', 'credit'),
    db.select({ total: sql<string>`coalesce(sum(${invoicesTable.totalAmount}),0)` }).from(invoicesTable).where(and(
      eq(invoicesTable.organizationId, organizationId), eq(invoicesTable.originalInvoiceId, invoiceId),
      eq(invoicesTable.invoiceType, 'CREDIT_NOTE'), sql`${invoicesTable.status} not in ('DRAFT','CANCELLED')`)),
  ]);
  const seller = sellerRows[0];
  if (!seller) return null;
  const branch = branchRows[0], buyer = buyerRows[0], address = addressRows[0], submission = submissions[0];
  const sellerVat = branch?.vatNumber || seller.vatNumber;
  const sellerName = seller.legalNameEnglish;
  const credited = Number(creditRows[0].total);
  const joinAddress = (...fields: Array<string | null | undefined>) => fields.filter(Boolean).join(', ');
  const qrCode = clearedInvoiceQr(submission?.response) || (submission ? invoice.zatcaQrCode : null) || generateZatcaTlvQrCode({
    sellerName, vatNumber: sellerVat || '', timestamp: invoice.issueDate.toISOString(),
    totalAmount: invoice.totalAmount, taxAmount: invoice.taxAmount,
  });
  return {
    organizationId, id: invoice.id, invoiceNumber: invoice.invoiceNumber, invoiceType: invoice.invoiceType,
    issueDate: invoice.issueDate.toISOString(), dueDate: invoice.dueDate?.toISOString(), currency: invoice.currency,
    status: invoice.status, subtotal: invoice.subtotal, discountAmount: invoice.discountAmount,
    taxAmount: invoice.taxAmount, totalAmount: invoice.totalAmount, paidAmount: paidAmount.toFixed(2),
    creditedAmount: credited.toFixed(2), outstandingAmount: (invoice.invoiceType === 'CREDIT_NOTE' ? 0 : Math.max(0, Number(invoice.totalAmount) - paidAmount - credited)).toFixed(2),
    billingReference: invoice.billingReference, adjustmentReason: invoice.adjustmentReason, notes: invoice.notes, terms: invoice.terms,
    seller: { name: sellerName, nameAr: seller.legalNameArabic, vatNumber: sellerVat,
      crNumber: branch?.commercialRegistrationNumber || seller.commercialRegistrationNumber,
      address: branch ? joinAddress(branch.buildingNumber, branch.street, branch.district, branch.city, branch.postalCode, branch.country) :
        joinAddress(seller.address || joinAddress(seller.buildingNumber, seller.streetName, seller.district), seller.city, seller.postalCode, seller.country) },
    buyer: { name: invoice.customerName, nameAr: buyer?.businessNameArabic || buyer?.legalNameArabic || buyer?.arabicName,
      vatNumber: invoice.customerVatNumber, crNumber: buyer?.commercialRegistrationNumber,
      address: address ? joinAddress(address.buildingNumber, address.street, address.district, address.city, address.postalCode, address.country) : buyer?.city },
    zatca: submission ? { status: submission.status || submission.result, environment: submission.environment, uuid: submission.uuid } : null,
    qrCode, items: items.map(({ description, descriptionAr, quantity, unitPrice, discountAmount, taxCategory, taxRate, taxAmount, lineTotal }) =>
      ({ description, descriptionAr, quantity, unitPrice, discountAmount, taxCategory, taxRate, taxAmount, lineTotal })),
  };
}
