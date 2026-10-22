import {and,eq} from 'drizzle-orm';
import {db,invoicesTable,invoiceItemsTable,businessPartiesTable,organizationBranchesTable,organizationsTable} from '@workspace/db';
import {buildSignedZatcaInvoice} from './zatcaSigner';

export async function loadOrganizationContext(organizationId: string, branchId?: string | null) {
  const [organization] = await db
    .select()
    .from(organizationsTable)
    .where(eq(organizationsTable.id, organizationId))
    .limit(1);
  if (!organization) throw Object.assign(new Error("Organization was not found."), { statusCode: 404 });

  const branches = branchId
    ? await db.select().from(organizationBranchesTable).where(and(eq(organizationBranchesTable.organizationId, organizationId), eq(organizationBranchesTable.id, branchId))).limit(1)
    : await db.select().from(organizationBranchesTable).where(and(eq(organizationBranchesTable.organizationId, organizationId), eq(organizationBranchesTable.isMain, true))).limit(1);

  return { organization, branch: branches[0] || null };
}

export function sellerFromContext(context: Awaited<ReturnType<typeof loadOrganizationContext>>) {
  const { organization, branch } = context;
  return {
    name: organization.legalNameEnglish || organization.tradingNameEnglish || organization.legalNameArabic || "Saudi Seller",
    vatNumber: organization.vatNumber || branch?.vatNumber,
    crNumber: branch?.commercialRegistrationNumber || organization.commercialRegistrationNumber,
    buildingNumber: branch?.buildingNumber || organization.buildingNumber,
    streetName: branch?.street || organization.streetName || organization.address,
    district: branch?.district || organization.district,
    city: branch?.city || organization.city || "Riyadh",
    postalCode: branch?.postalCode || organization.postalCode,
    country: "SA",
  };
}

export async function buildSignedPayloadForInvoice(organizationId: string, invoiceId: string) {
  const invoiceRows = await db
    .select()
    .from(invoicesTable)
    .where(and(eq(invoicesTable.organizationId, organizationId), eq(invoicesTable.id, invoiceId)))
    .limit(1);
  const invoice = invoiceRows[0];
  if (!invoice) throw Object.assign(new Error("Invoice was not found in this organization."), { statusCode: 404 });

  const original = invoice.originalInvoiceId ? (await db.select().from(invoicesTable).where(and(
    eq(invoicesTable.organizationId, organizationId), eq(invoicesTable.id, invoice.originalInvoiceId))).limit(1))[0] : null;
  if (['CREDIT_NOTE', 'DEBIT_NOTE'].includes(invoice.invoiceType) && !original) {
    throw Object.assign(new Error('Create this note from an original invoice before ZATCA submission.'), { statusCode: 409 });
  }

  const [items, customerRows] = await Promise.all([
    db.select().from(invoiceItemsTable).where(eq(invoiceItemsTable.invoiceId, invoiceId)).orderBy(invoiceItemsTable.sortOrder).limit(1001),
    db.select().from(businessPartiesTable).where(and(eq(businessPartiesTable.organizationId, organizationId), eq(businessPartiesTable.id, invoice.customerId))).limit(1),
  ]);
  if(!items.length||items.length>1000)throw Object.assign(new Error('Submission requires 1-1000 invoice lines.'),{statusCode:409});
  const customer = customerRows[0];
  const context = await loadOrganizationContext(organizationId, invoice.branchId);

  return buildSignedZatcaInvoice({
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    invoiceType: invoice.invoiceType,
    originalInvoiceType: original?.invoiceType,
    billingReference: original?.invoiceNumber,
    adjustmentReason: invoice.adjustmentReason,
    issueDate: invoice.issueDate,
    currency: invoice.currency,
    subtotal: invoice.subtotal,
    discountAmount: invoice.discountAmount,
    taxAmount: invoice.taxAmount,
    totalAmount: invoice.totalAmount,
    seller: sellerFromContext(context),
    buyer: {
      name: invoice.customerName || customer?.displayName || "Customer",
      vatNumber: invoice.customerVatNumber || customer?.vatNumber,
      crNumber: customer?.commercialRegistrationNumber,
      city: customer?.city || context.organization.city || "Riyadh",
      country: "SA",
    },
    lines: items.map((item) => ({
      id: item.id,
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discountAmount: item.discountAmount,
      taxRate: item.taxRate,
      taxAmount: item.taxAmount,
      lineTotal: item.lineTotal,
    })),
    invoiceCounterValue: invoice.invoiceNumber.replace(/\D/g, "") || 1,
  });
}

