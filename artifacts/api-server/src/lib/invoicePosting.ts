import { db, invoicesTable, invoiceItemsTable } from '@workspace/db';
import { eq, sql } from 'drizzle-orm';
import { exactBillTotals as calculateInvoiceTotals } from './approvalAmounts';
import { accountingError } from './accountingMoney';
import { postJournalEntry } from './accountingPost';
type InvoiceExecutor = Pick<typeof db, 'select' | 'insert' | 'update' | 'delete' | 'execute'>;

export async function postSalesInvoice(tx: InvoiceExecutor, invoice: typeof invoicesTable.$inferSelect) {
  const items = await tx.select().from(invoiceItemsTable).where(eq(invoiceItemsTable.invoiceId, invoice.id));
  const totals = calculateInvoiceTotals(items);
  if (['subtotal','discountAmount','taxAmount','totalAmount'].some(field => totals[field as keyof typeof totals] !== invoice[field as keyof typeof invoice])) {
    throw accountingError('Invoice lines do not match saved totals. Correct the document before posting.', 409);
  }
  const party = await tx.execute(sql`select p.id from business_parties p where p.id=${invoice.customerId}::uuid and p.organization_id=${invoice.organizationId}::uuid
    and lower(p.status)='active' and (p.branch_id is null or p.branch_id=${invoice.branchId}::uuid)
    and exists(select 1 from party_roles r where r.party_id=p.id and r.organization_id=p.organization_id and lower(r.role)='customer') for share of p`);
  if (!party.rows.length) throw accountingError('An active customer in this organization and branch is required.');
  if (invoice.currency !== 'SAR') throw accountingError('Foreign-currency posting requires exchange-rate accounting and is not enabled.', 409);
  return postJournalEntry({ organizationId: invoice.organizationId, branchId: invoice.branchId,
    sourceDocumentType: 'INVOICE', sourceDocumentId: invoice.id, referenceNumber: invoice.invoiceNumber,
    description: `Sales invoice ${invoice.invoiceNumber}`, entryDate: invoice.issueDate, idempotent: true,
    partyId: invoice.customerId, statementCurrency: invoice.currency, lines: [
      { accountCode: '10300', debit: invoice.totalAmount }, { accountCode: '40100', credit: invoice.subtotal },
      { accountCode: '20200', credit: invoice.taxAmount },
    ] }, tx);
}
