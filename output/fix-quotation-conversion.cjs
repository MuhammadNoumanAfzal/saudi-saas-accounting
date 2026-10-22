const fs = require('node:fs');
const path = 'artifacts/api-server/src/routes/invoices.ts';
let source = fs.readFileSync(path, 'utf8');
const start = source.indexOf('// POST /api/organizations/:organizationId/quotations/:quotationId/convert');
const end = source.indexOf('\nexport default router;', start);
if (start < 0 || end < 0) throw new Error('Conversion route not found');
const route = `// Conversion and posting commit together; the quotation lock makes retries idempotent.
router.post('/organizations/:organizationId/quotations/:quotationId/convert', async (req, res): Promise<void> => {
  const organizationId = getOrgId(req), quotationId = getQuotationId(req);
  const branchId = await getActiveBranchId(req, res, organizationId);
  try {
    const outcome = await db.transaction(async tx => {
      await tx.execute(sql\`select pg_advisory_xact_lock(hashtext(\${organizationId}),1)\`);
      const [quotation] = await tx.select().from(quotationsTable).where(and(
        eq(quotationsTable.organizationId, organizationId), eq(quotationsTable.id, quotationId),
        ...(branchId ? [eq(quotationsTable.branchId, branchId)] : []))).for('update');
      if (!quotation) throw accountingError('Quotation not found.', 404);
      if (quotation.convertedInvoiceId) {
        const [existing] = await tx.select().from(invoicesTable).where(and(
          eq(invoicesTable.organizationId, organizationId), eq(invoicesTable.id, quotation.convertedInvoiceId),
          eq(invoicesTable.quotationId, quotationId))).for('update');
        if (!existing || existing.branchId !== quotation.branchId) throw accountingError('The converted invoice link is invalid.', 409);
        if (existing.status !== 'ISSUED') throw accountingError('This quotation has already been converted. Open its existing invoice.', 409);
        // Also repairs legacy conversions that saved an issued invoice without its journal.
        await postSalesInvoice(tx, existing);
        return { invoice: existing, created: false };
      }
      if (quotation.status !== 'ACCEPTED') throw accountingError('Only accepted quotations can be converted.', 409);
      const items = await tx.select().from(quotationItemsTable).where(eq(quotationItemsTable.quotationId, quotationId)).orderBy(quotationItemsTable.sortOrder);
      const totals = calculateInvoiceTotals(items);
      if (['subtotal','discountAmount','taxAmount','totalAmount'].some(field => totals[field as keyof typeof totals] !== quotation[field as keyof typeof quotation])) {
        throw accountingError('Quotation lines do not match saved totals. Correct the quotation before converting.', 409);
      }
      const [customer] = await tx.select().from(businessPartiesTable).where(and(
        eq(businessPartiesTable.id, quotation.customerId), eq(businessPartiesTable.organizationId, organizationId))).limit(1);
      if (!customer) throw accountingError('Customer not found.', 400);
      const invoiceNumber = await getNextInvoiceNumber(organizationId, tx);
      const [invoice] = await tx.insert(invoicesTable).values({
        organizationId, branchId: quotation.branchId, invoiceNumber, invoiceType: 'STANDARD',
        quotationId, customerId: quotation.customerId, customerName: customer.displayName,
        customerVatNumber: customer.vatNumber, issueDate: new Date(), currency: quotation.currency,
        subtotal: totals.subtotal, discountAmount: totals.discountAmount, taxAmount: totals.taxAmount,
        totalAmount: totals.totalAmount, status: 'ISSUED', notes: quotation.notes, terms: quotation.terms,
      }).returning();
      await tx.insert(invoiceItemsTable).values(totals.items.map(item => ({ ...item, invoiceId: invoice.id })));
      await postSalesInvoice(tx, invoice);
      await tx.update(quotationsTable).set({ status: 'CONVERTED', convertedInvoiceId: invoice.id, updatedAt: new Date() }).where(eq(quotationsTable.id, quotationId));
      return { invoice, created: true };
    });
    await writeAuditLog({ organizationId, userId: res.locals?.partyUser?.id,
      action: outcome.created ? 'quotation.converted' : 'quotation.conversion_verified', entityType: 'quotation', entityId: quotationId,
      newValues: { status: 'CONVERTED', invoiceId: outcome.invoice.id, invoiceNumber: outcome.invoice.invoiceNumber }, req });
    res.status(outcome.created ? 201 : 200).json(await getFullInvoice(organizationId, outcome.invoice.id, branchId));
  } catch (error: any) {
    error = periodFailure(error);
    res.status(error.statusCode || 409).json({ error: error.statusCode ? error.message : 'Quotation conversion failed. No partial invoice or posting was saved.' });
  }
});
`;
source = source.slice(0, start) + route + source.slice(end);
fs.writeFileSync(path, source);
