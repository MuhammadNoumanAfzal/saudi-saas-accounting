import { db, pool, invoicesTable, quotationsTable, journalEntriesTable, auditLogsTable } from '@workspace/db';
import { and, eq, sql } from 'drizzle-orm';
import { postSalesInvoice } from '../src/lib/invoicePosting';

async function main() {
  const invoiceId = process.argv[2], organizationId = process.argv[3];
  if (!invoiceId || !organizationId) throw new Error('Exact invoice and organization IDs are required.');
  const result = await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${organizationId}),1)`);
    const [invoice] = await tx.select().from(invoicesTable).where(and(eq(invoicesTable.id, invoiceId), eq(invoicesTable.organizationId, organizationId))).for('update');
    if (!invoice || invoice.status !== 'ISSUED' || !invoice.quotationId) throw new Error('Only an issued, converted invoice can be repaired.');
    const [quotation] = await tx.select().from(quotationsTable).where(and(eq(quotationsTable.id, invoice.quotationId), eq(quotationsTable.organizationId, organizationId)));
    if (!quotation || quotation.convertedInvoiceId !== invoice.id || quotation.status !== 'CONVERTED' || quotation.branchId !== invoice.branchId) throw new Error('Quotation conversion link is invalid.');
    const existing = await tx.select().from(journalEntriesTable).where(and(eq(journalEntriesTable.organizationId, organizationId), eq(journalEntriesTable.sourceDocumentType, 'INVOICE'), eq(journalEntriesTable.sourceDocumentId, invoiceId)));
    const journal = await postSalesInvoice(tx, invoice);
    if (!existing.length) await tx.insert(auditLogsTable).values({ organizationId, action: 'invoice.missing_posting_repaired', entityType: 'invoice', entityId: invoice.id,
      previousValues: { status: invoice.status, journalCount: 0 }, newValues: { journalId: journal.id, entryNumber: journal.entryNumber, totalDebit: journal.totalDebit, totalCredit: journal.totalCredit },
      userAgent: 'Authorized maintenance: repair reported quotation conversion posting' });
    return { invoiceNumber: invoice.invoiceNumber, entryNumber: journal.entryNumber, totalDebit: journal.totalDebit, totalCredit: journal.totalCredit, repaired: !existing.length };
  });
  console.log(JSON.stringify(result));
}
main().catch(error => { console.error(error.message, error.cause?.message || ''); process.exitCode = 1; }).finally(() => pool.end());
