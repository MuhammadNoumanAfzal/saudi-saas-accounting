import { Router, type IRouter } from "express";
import { createHash } from 'node:crypto';
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import {
  db,
  invoicesTable,
  invoiceItemsTable,
  invoiceSequenceCountersTable,
  quotationsTable,
  quotationItemsTable,
  businessPartiesTable,
  auditLogsTable,
} from "@workspace/db";
import {
  CreateInvoiceBody,
  UpdateInvoiceBody,
  UpdateInvoiceStatusBody,
} from "@workspace/api-zod";
import { requireAuthentication } from "../middlewares/auth";
import {periodFailure} from '../lib/accountingPeriods';
import { requireModule } from "../middlewares/moduleEntitlement";
import { writeAuditLog } from "../lib/audit";
import { generateZatcaTlvQrCode } from "../lib/zatca";
import { getPostedAmountText, postJournalEntry } from "../lib/accountingPost";
import {recordDocumentPayment} from "../lib/accountingPayments";
import {moneyUnits,moneyText,accountingError} from "../lib/accountingMoney";
import {exactBillTotals} from "../lib/approvalAmounts";
import { postSalesInvoice } from '../lib/invoicePosting';
import { getActiveBranchId } from "../lib/branchScope";
import { createInvoicePdfHandler } from '../lib/invoicePdfHandler';

const router: IRouter = Router();
router.use(requireAuthentication);
router.use("/organizations/:organizationId", requireModule("sales", ['/invoices','/quotations']));
router.get('/organizations/:organizationId/invoices/:invoiceId/pdf', createInvoicePdfHandler());

const getOrgId = (req: any) => String(req.params.organizationId);
const getInvoiceId = (req: any) => String(req.params.invoiceId);
const getQuotationId = (req: any) => String(req.params.quotationId);
type InvoiceExecutor = Pick<typeof db, 'select' | 'insert' | 'update' | 'delete' | 'execute'>;
const isNote = (type: string) => type === 'CREDIT_NOTE' || type === 'DEBIT_NOTE';
const documentError = (message: string) => Object.assign(new Error(message), { statusCode: 409 });

async function validateLinkedNote(database: InvoiceExecutor, organizationId: string, originalId: string,
  type: string, totals: { subtotal: string; taxAmount: string; totalAmount: string }, excludeId?: string) {
  // All note mutations lock their original invoice, so concurrent requests cannot over-credit.
  const [original] = await database.select().from(invoicesTable).where(and(
    eq(invoicesTable.organizationId, organizationId), eq(invoicesTable.id, originalId))).for('update');
  if (!original || isNote(original.invoiceType) || ['DRAFT', 'CANCELLED'].includes(original.status)) {
    throw documentError('Reference an issued invoice belonging to this organization.');
  }
  if (type === 'CREDIT_NOTE') {
    const [used] = await database.select({ subtotal: sql<string>`coalesce(sum(${invoicesTable.subtotal}),0)`,
      taxAmount: sql<string>`coalesce(sum(${invoicesTable.taxAmount}),0)`,
      totalAmount: sql<string>`coalesce(sum(${invoicesTable.totalAmount}),0)` }).from(invoicesTable).where(and(
        eq(invoicesTable.organizationId, organizationId), eq(invoicesTable.originalInvoiceId, originalId),
        eq(invoicesTable.invoiceType, 'CREDIT_NOTE'), sql`${invoicesTable.status} <> 'CANCELLED'`,
        ...(excludeId ? [sql`${invoicesTable.id} <> ${excludeId}`] : [])));
    for (const field of ['subtotal', 'taxAmount', 'totalAmount'] as const) {
      const remaining = moneyUnits(original[field]) - moneyUnits(used[field]);
      if (moneyUnits(totals[field]) > remaining) {
        throw documentError(`Credit note exceeds remaining ${field}: ${moneyText(remaining)} ${original.currency}. Draft credits also reserve this amount.`);
      }
    }
  }
  return original;
}

function validateNoteItems(items: Array<any>) {
  if (!items.length || items.length > 200 || items.some((item) => !String(item.description || '').trim()
    || !Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0
    || !Number.isFinite(Number(item.unitPrice)) || Number(item.unitPrice) < 0
    || !Number.isFinite(Number(item.discountAmount || 0)) || Number(item.discountAmount || 0) < 0
    || Number(item.discountAmount || 0) > Number(item.quantity) * Number(item.unitPrice)
    || !['STANDARD', 'ZERO', 'EXEMPT', 'OUT_OF_SCOPE'].includes(item.taxCategory || 'STANDARD'))) {
    throw documentError('Provide 1-200 valid note lines with positive quantities, nonnegative prices and valid discounts.');
  }
}
const invoiceWhere = (organizationId: string, invoiceId: string, branchId?: string | null) => [
  eq(invoicesTable.organizationId, organizationId),
  eq(invoicesTable.id, invoiceId),
  ...(branchId ? [eq(invoicesTable.branchId, branchId)] : []),
];

// Sequence generator: INV-00001
async function getNextInvoiceNumber(organizationId: string, database: InvoiceExecutor = db): Promise<string> {
  const [counter] = await database.insert(invoiceSequenceCountersTable).values({ organizationId, lastSequence: 1 })
    .onConflictDoUpdate({ target: invoiceSequenceCountersTable.organizationId,
      set: { lastSequence: sql`${invoiceSequenceCountersTable.lastSequence} + 1` } }).returning();
  return `INV-${String(counter.lastSequence).padStart(5, "0")}`;
}

// Helper to calculate line totals
function calculateInvoiceTotals(items: Array<any>) {
  return exactBillTotals(items);
}


async function getFullInvoice(organizationId: string, invoiceId: string, branchId?: string | null) {
  const found = await db
    .select()
    .from(invoicesTable)
    .where(and(...invoiceWhere(organizationId, invoiceId, branchId)))
    .limit(1);

  if (found.length === 0) return null;
  const invoice = found[0];

  const itemsPromise = db
    .select()
    .from(invoiceItemsTable)
    .where(eq(invoiceItemsTable.invoiceId, invoiceId))
    .orderBy(invoiceItemsTable.sortOrder);

  const linkedNotesPromise = db.select({ id: invoicesTable.id, invoiceNumber: invoicesTable.invoiceNumber,
    invoiceType: invoicesTable.invoiceType, issueDate: invoicesTable.issueDate, totalAmount: invoicesTable.totalAmount,
    status: invoicesTable.status, adjustmentReason: invoicesTable.adjustmentReason }).from(invoicesTable)
    .where(and(eq(invoicesTable.organizationId, organizationId), eq(invoicesTable.originalInvoiceId, invoiceId)))
    .orderBy(desc(invoicesTable.createdAt)).limit(100);
  const originalInvoicePromise = invoice.originalInvoiceId ? db.select({ id: invoicesTable.id,
    invoiceNumber: invoicesTable.invoiceNumber, invoiceType: invoicesTable.invoiceType }).from(invoicesTable)
    .where(and(eq(invoicesTable.organizationId, organizationId), eq(invoicesTable.id, invoice.originalInvoiceId))).limit(1) : Promise.resolve([]);
  const [items, linkedNotes, originals, paidAmount, creditRows] = await Promise.all([
    itemsPromise, linkedNotesPromise, originalInvoicePromise,
    getPostedAmountText(organizationId, 'CUSTOMER_PAYMENT', invoiceId, '10300', 'credit'),
    db.select({ reserved: sql<string>`coalesce(sum(${invoicesTable.totalAmount}),0)`,
      issued: sql<string>`coalesce(sum(case when ${invoicesTable.status} <> 'DRAFT' then ${invoicesTable.totalAmount} else 0 end),0)` })
      .from(invoicesTable).where(and(eq(invoicesTable.organizationId, organizationId), eq(invoicesTable.originalInvoiceId, invoiceId),
        eq(invoicesTable.invoiceType, 'CREDIT_NOTE'), sql`${invoicesTable.status} <> 'CANCELLED'`)),
  ]);

  return {
    ...invoice,
    items,
    linkedNotes,
    originalInvoice: originals[0] || null,
    paidAmount: moneyText(moneyUnits(paidAmount)),
    documentStatus: ['DRAFT','CANCELLED'].includes(invoice.status)?invoice.status:'ISSUED',
    paymentStatus: moneyUnits(paidAmount)===0n?'UNPAID':moneyUnits(paidAmount)+moneyUnits(creditRows[0].issued)>=moneyUnits(invoice.totalAmount)?'PAID':'PARTIALLY_PAID',
    creditedAmount: moneyText(moneyUnits(creditRows[0].issued)),
    remainingCreditAmount: moneyText(moneyUnits(invoice.totalAmount)>moneyUnits(creditRows[0].reserved)?moneyUnits(invoice.totalAmount)-moneyUnits(creditRows[0].reserved):0n),
    outstandingAmount: moneyText(invoice.invoiceType === 'CREDIT_NOTE' ? 0n : moneyUnits(invoice.totalAmount)>moneyUnits(creditRows[0].issued)+moneyUnits(paidAmount)?moneyUnits(invoice.totalAmount)-moneyUnits(creditRows[0].issued)-moneyUnits(paidAmount):0n),
  };
}

// GET /api/organizations/:organizationId/invoices
router.get("/organizations/:organizationId/invoices", async (req, res): Promise<void> => {
  const organizationId = getOrgId(req);
  const search = req.query.search ? String(req.query.search) : undefined;
  const status = req.query.status ? String(req.query.status) : undefined;
  const invoiceType = req.query.invoiceType ? String(req.query.invoiceType) : undefined;
  const customerId = req.query.customerId ? String(req.query.customerId) : undefined;
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 25));

  const branchId = await getActiveBranchId(req, res, organizationId);
  const conditions = [eq(invoicesTable.organizationId, organizationId)];
  if (branchId) conditions.push(eq(invoicesTable.branchId, branchId));

  if (status) conditions.push(eq(invoicesTable.status, status));
  if (invoiceType) conditions.push(eq(invoicesTable.invoiceType, invoiceType));
  if (customerId) conditions.push(eq(invoicesTable.customerId, customerId));
  if (search) {
    conditions.push(
      or(
        ilike(invoicesTable.invoiceNumber, `%${search}%`),
        ilike(invoicesTable.customerName, `%${search}%`)
      )!
    );
  }

  const whereClause = and(...conditions);

  const items = await db
    .select()
    .from(invoicesTable)
    .where(whereClause)
    .orderBy(desc(invoicesTable.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const totalResult = await db
    .select({ count: sql<number>`count(*)` })
    .from(invoicesTable)
    .where(whereClause);

  const total = Number(totalResult[0]?.count || 0);

  res.json({
    items,
    total,
    page,
    pageSize,
  });
});

// POST /api/organizations/:organizationId/invoices
router.post("/organizations/:organizationId/invoices", async (req, res): Promise<void> => {
  const organizationId = getOrgId(req);
  const parsed = CreateInvoiceBody.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: "Invalid invoice data", details: parsed.error.format() });
    return;
  }

  const data = parsed.data;
  const branchId = await getActiveBranchId(req, res, organizationId);

  if (data.invoiceType === 'CREDIT_NOTE' || data.invoiceType === 'DEBIT_NOTE') {
    res.status(400).json({ error: 'Create credit/debit notes from the original invoice using its linked note action.' });
    return;
  }

  // Validate customer
  const customerRes = await db
    .select()
    .from(businessPartiesTable)
    .where(
      and(
        eq(businessPartiesTable.organizationId, organizationId),
        ...(branchId ? [eq(businessPartiesTable.branchId, branchId)] : []),
        eq(businessPartiesTable.id, data.customerId),
        sql`lower(${businessPartiesTable.status})='active'`,
        sql`exists(select 1 from party_roles r where r.party_id=${businessPartiesTable.id} and r.organization_id=${businessPartiesTable.organizationId} and lower(r.role)='customer')`
      )
    )
    .limit(1);

  if (customerRes.length === 0) {
    res.status(400).json({ error: "An active customer in this organization and branch is required." });
    return;
  }

  const customer = customerRes[0];
  const customerName = customer.businessNameEnglish || customer.legalNameEnglish || `${customer.firstName || ""} ${customer.lastName || ""}`.trim() || "Customer";
  const customerVatNumber = customer.vatNumber || null;

  const invoiceNumber = await getNextInvoiceNumber(organizationId);
  const totals = calculateInvoiceTotals(data.items);
  const issueDate = data.issueDate ? new Date(data.issueDate) : new Date();

  // Generate ZATCA Phase 1 Base64 TLV QR Code
  const zatcaQrCode = generateZatcaTlvQrCode({
    sellerName: "KHANBAS NEXUS Store",
    vatNumber: "310000000000003",
    timestamp: issueDate.toISOString(),
    totalAmount: totals.totalAmount,
    taxAmount: totals.taxAmount,
  });

  const created=await db.transaction(async tx=>{
  const [created] = await tx
    .insert(invoicesTable)
    .values({
      organizationId,
      branchId,
      invoiceNumber,
      invoiceType: data.invoiceType || "STANDARD",
      customerId: data.customerId,
      customerName,
      customerVatNumber,
      issueDate,
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      currency: data.currency || "SAR",
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      taxAmount: totals.taxAmount,
      totalAmount: totals.totalAmount,
      status: "DRAFT",
      zatcaQrCode,
      notes: data.notes || null,
      terms: data.terms || null,
    })
    .returning();

  const itemInserts = totals.items.map((it) => ({
    ...it,
    invoiceId: created.id,
  }));

  await tx.insert(invoiceItemsTable).values(itemInserts);

    return created;
  });

  await writeAuditLog({
    organizationId,
    userId: res.locals?.partyUser?.id,
    action: "invoice.created",
    entityType: "invoice",
    entityId: created.id,
    newValues: { invoiceNumber, totalAmount: created.totalAmount },
    req,
  });

  const result = await getFullInvoice(organizationId, created.id, branchId);
  res.status(201).json(result);
});

// POST linked notes; original invoice identity and customer cannot be overridden.
router.post('/organizations/:organizationId/invoices/:invoiceId/notes', async (req, res): Promise<void> => {
  const organizationId = getOrgId(req);
  const branchId = await getActiveBranchId(req, res, organizationId);
  const noteType = String(req.body?.noteType || '');
  const reason = String(req.body?.reason || '').trim();
  const creationKey = String(req.body?.idempotencyKey || '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(creationKey)) {
    res.status(400).json({ error: 'Provide a UUID idempotencyKey when creating a note.' });
    return;
  }
  const creationHash = createHash('sha256').update(JSON.stringify(req.body)).digest('hex');
  const percentage = Number(req.body?.percentage ?? 100);
  if (!isNote(noteType) || !reason || reason.length > 1000 || !Number.isFinite(percentage) || percentage <= 0 || percentage > 100) {
    res.status(400).json({ error: 'Select credit/debit note, provide a reason (up to 1000 characters) and a percentage between 0 and 100.' });
    return;
  }
  try {
    const created = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${organizationId}),1)`);
      const [original] = await tx.select().from(invoicesTable).where(and(...invoiceWhere(organizationId, getInvoiceId(req), branchId))).for('update');
      if (!original) throw documentError('Original invoice not found in the current organization/branch.');
      const [retried] = await tx.select().from(invoicesTable).where(and(eq(invoicesTable.organizationId, organizationId), eq(invoicesTable.creationKey, creationKey))).limit(1);
      if (retried) {
        if (retried.originalInvoiceId !== original.id || retried.creationHash !== creationHash) throw documentError('This idempotency key belongs to another note request.');
        return retried;
      }
      const sourceItems = await tx.select().from(invoiceItemsTable).where(eq(invoiceItemsTable.invoiceId, original.id)).orderBy(invoiceItemsTable.sortOrder);
      const items = req.body?.items ?? sourceItems.map((item) => ({ ...item,
        quantity: moneyText((moneyUnits(item.quantity,4)*moneyUnits(percentage)+5000n)/10000n,4),
        discountAmount: moneyText((moneyUnits(item.discountAmount)*moneyUnits(percentage)+5000n)/10000n) }));
      if (!Array.isArray(items)) throw documentError('Note items must be an array.');
      validateNoteItems(items);
      const totals = calculateInvoiceTotals(items);
      if (Number(totals.totalAmount) <= 0) throw documentError('Note total must be greater than zero.');
      await validateLinkedNote(tx, organizationId, original.id, noteType, totals);
      const invoiceNumber = (await getNextInvoiceNumber(organizationId, tx)).replace('INV-', noteType === 'CREDIT_NOTE' ? 'CN-' : 'DN-');
      const [note] = await tx.insert(invoicesTable).values({ organizationId, branchId: original.branchId,
        invoiceNumber, invoiceType: noteType, originalInvoiceId: original.id, billingReference: original.invoiceNumber,
        adjustmentReason: reason, creationKey, creationHash, customerId: original.customerId, customerName: original.customerName,
        customerVatNumber: original.customerVatNumber, currency: original.currency, issueDate: new Date(),
        subtotal: totals.subtotal, discountAmount: totals.discountAmount, taxAmount: totals.taxAmount,
        totalAmount: totals.totalAmount, status: 'DRAFT', notes: reason }).returning();
      await tx.insert(invoiceItemsTable).values(totals.items.map((item) => ({ ...item, invoiceId: note.id })));
      return note;
    });
    await writeAuditLog({ organizationId, userId: res.locals?.partyUser?.id, action: 'invoice.note_created',
      entityType: 'invoice', entityId: created.id, newValues: { originalInvoiceId: created.originalInvoiceId, noteType, reason }, req });
    res.status(201).json(await getFullInvoice(organizationId, created.id, branchId));
  } catch (error: any) { error=periodFailure(error);
    if (!error.statusCode) throw error;
    res.status(error.statusCode).json({ error: error.message });
  }
});

// GET /api/organizations/:organizationId/invoices/:invoiceId
router.get("/organizations/:organizationId/invoices/:invoiceId", async (req, res): Promise<void> => {
  const organizationId = getOrgId(req);
  const invoiceId = getInvoiceId(req);

  const branchId = await getActiveBranchId(req, res, organizationId);
  const invoice = await getFullInvoice(organizationId, invoiceId, branchId);
  if (!invoice) {
    res.status(404).json({ error: "Invoice not found" });
    return;
  }

  res.json(invoice);
});

// PATCH /api/organizations/:organizationId/invoices/:invoiceId
router.patch("/organizations/:organizationId/invoices/:invoiceId", async (req, res): Promise<void> => {
  const organizationId = getOrgId(req);
  const invoiceId = getInvoiceId(req);

  const branchId = await getActiveBranchId(req, res, organizationId);
  const existing = await getFullInvoice(organizationId, invoiceId, branchId);
  if (!existing) {
    res.status(404).json({ error: "Invoice not found" });
    return;
  }

  const parsed = UpdateInvoiceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid update data", details: parsed.error.format() });
    return;
  }

  const data = parsed.data;
  const updateData: Record<string, any> = { updatedAt: new Date() };

  if (existing.status !== 'DRAFT' || (data.invoiceType && data.invoiceType !== existing.invoiceType)) {
    res.status(409).json({ error: 'Only draft documents can be edited. Document type cannot be changed; use a linked adjustment note.' });
    return;
  }
  if (isNote(existing.invoiceType)) {
    if (!existing.originalInvoiceId) {
      res.status(409).json({ error: 'This legacy note has no original invoice. Create a new linked note.' });
      return;
    }
    try {
      await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${organizationId}),1)`);
        const totals = calculateInvoiceTotals(data.items || existing.items);
        validateNoteItems(data.items || existing.items);
        if (Number(totals.totalAmount) <= 0) throw documentError('Note total must be greater than zero.');
        await validateLinkedNote(tx, organizationId, existing.originalInvoiceId!, existing.invoiceType, totals, invoiceId);
        const [locked] = await tx.select().from(invoicesTable).where(and(...invoiceWhere(organizationId, invoiceId, branchId))).for('update');
        if (locked?.status !== 'DRAFT') throw documentError('The note has already been issued and cannot be edited.');
        const issueDate = data.issueDate ? new Date(data.issueDate) : locked.issueDate;
        if (Number.isNaN(issueDate.getTime())) throw documentError('Enter a valid issue date.');
        await tx.update(invoicesTable).set({ subtotal: totals.subtotal, taxAmount: totals.taxAmount,
          totalAmount: totals.totalAmount, discountAmount: totals.discountAmount,
          issueDate, terms: data.terms === undefined ? locked.terms : data.terms, updatedAt: new Date() })
          .where(eq(invoicesTable.id, invoiceId));
        if (data.items) {
          await tx.delete(invoiceItemsTable).where(eq(invoiceItemsTable.invoiceId, invoiceId));
          await tx.insert(invoiceItemsTable).values(totals.items.map((item) => ({ ...item, invoiceId })));
        }
      });
      await writeAuditLog({ organizationId, userId: res.locals?.partyUser?.id, action: 'invoice.note_updated', entityType: 'invoice', entityId: invoiceId, req });
      res.json(await getFullInvoice(organizationId, invoiceId, branchId));
    } catch (error: any) { error=periodFailure(error);
      if (!error.statusCode) throw error;
      res.status(error.statusCode).json({ error: error.message });
    }
    return;
  }

  try {
    await db.transaction(async tx=>{
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${organizationId}),1)`);
      const [locked]=await tx.select().from(invoicesTable).where(and(...invoiceWhere(organizationId,invoiceId,branchId))).for('update');
      if(!locked||locked.status!=='DRAFT') throw accountingError('Only an unposted draft can be edited. Refresh this invoice.',409);
  if (data.invoiceType) updateData.invoiceType = data.invoiceType;
  if (data.notes !== undefined) updateData.notes = data.notes;
  if (data.terms !== undefined) updateData.terms = data.terms;
  if (data.issueDate) updateData.issueDate = new Date(data.issueDate);
  if (data.dueDate !== undefined) updateData.dueDate = data.dueDate ? new Date(data.dueDate) : null;

  if (data.items && data.items.length > 0) {
    const totals = calculateInvoiceTotals(data.items);
    updateData.subtotal = totals.subtotal;
    updateData.taxAmount = totals.taxAmount;
    updateData.totalAmount = totals.totalAmount;
    updateData.discountAmount = totals.discountAmount;

    updateData.zatcaQrCode = generateZatcaTlvQrCode({
      sellerName: "KHANBAS NEXUS Store",
      vatNumber: "310000000000003",
      timestamp: (updateData.issueDate || existing.issueDate).toISOString(),
      totalAmount: totals.totalAmount,
      taxAmount: totals.taxAmount,
    });

    await tx.delete(invoiceItemsTable).where(eq(invoiceItemsTable.invoiceId, invoiceId));
    const itemInserts = totals.items.map((it) => ({
      ...it,
      invoiceId,
    }));
    await tx.insert(invoiceItemsTable).values(itemInserts);
  }

  await tx
    .update(invoicesTable)
    .set(updateData)
    .where(and(...invoiceWhere(organizationId, invoiceId, branchId)));

    });
  }catch (error: any) { error=periodFailure(error);res.status(error.statusCode||409).json({error:error.statusCode?error.message:'Draft could not be saved. No partial changes were saved.'});return;}

  await writeAuditLog({
    organizationId,
    userId: res.locals?.partyUser?.id,
    action: "invoice.updated",
    entityType: "invoice",
    entityId: invoiceId,
    previousValues: { totalAmount: existing.totalAmount },
    newValues: updateData,
    req,
  });

  const updated = await getFullInvoice(organizationId, invoiceId, branchId);
  res.json(updated);
});

// POST /api/organizations/:organizationId/invoices/:invoiceId/status
router.post("/organizations/:organizationId/invoices/:invoiceId/status", async (req, res): Promise<void> => {
  const organizationId = getOrgId(req);
  const invoiceId = getInvoiceId(req);

  const branchId = await getActiveBranchId(req, res, organizationId);
  const existing = await getFullInvoice(organizationId, invoiceId, branchId);
  if (!existing) {
    res.status(404).json({ error: "Invoice not found" });
    return;
  }

  const parsed = UpdateInvoiceStatusBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid status data", details: parsed.error.format() });
    return;
  }

  const { status } = parsed.data;
  if (['PAID', 'PARTIALLY_PAID'].includes(status) && status !== existing.status) {
    res.status(409).json({ error: 'Record a payment through the payment endpoint. Payment status is calculated from posted receipts and credit notes.' });
    return;
  }
  if (status === 'CANCELLED' && existing.status !== 'DRAFT' && existing.status !== 'CANCELLED') {
    res.status(409).json({ error: 'Issued documents cannot be cancelled. Create a linked credit/debit note to preserve the journal and audit trail.' });
    return;
  }
  if (isNote(existing.invoiceType)) {
    if (status === existing.status) { res.json(existing); return; }
    if (existing.status !== 'DRAFT' || !['ISSUED', 'CANCELLED'].includes(status) || !existing.originalInvoiceId) {
      res.status(409).json({ error: 'Linked notes can be issued or cancelled while draft. Issued notes are immutable and credit notes do not receive payments.' });
      return;
    }
    try {
      await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${organizationId}),1)`);
        await tx.select().from(invoicesTable).where(and(eq(invoicesTable.organizationId, organizationId),
          eq(invoicesTable.id, existing.originalInvoiceId!))).for('update');
        const [locked] = await tx.select().from(invoicesTable).where(and(...invoiceWhere(organizationId, invoiceId, branchId))).for('update');
        if (locked?.status === status) return;
        if (locked?.status !== 'DRAFT') throw documentError('The note status changed. Refresh before continuing.');
        if (status === 'ISSUED') {
          await validateLinkedNote(tx, organizationId, locked.originalInvoiceId!, locked.invoiceType, locked, invoiceId);
          if (!locked.adjustmentReason?.trim()) throw documentError('An adjustment reason is required.');
          const credit = locked.invoiceType === 'CREDIT_NOTE';
          await postJournalEntry({ organizationId, branchId, sourceDocumentType: 'INVOICE', sourceDocumentId: invoiceId,
            referenceNumber: locked.invoiceNumber, description: `${locked.invoiceType} ${locked.invoiceNumber} against ${locked.billingReference}`,
            entryDate: locked.issueDate, idempotent: true, partyId:locked.customerId, statementCurrency:locked.currency, lines: credit ? [
              { accountCode: '40100', debit: locked.subtotal, description: 'Sales revenue reversal' },
              { accountCode: '20200', debit: locked.taxAmount, description: 'Output VAT reversal' },
              { accountCode: '10300', credit: locked.totalAmount, description: 'Receivables credit' },
            ] : [
              { accountCode: '10300', debit: locked.totalAmount, description: 'Receivables adjustment' },
              { accountCode: '40100', credit: locked.subtotal, description: 'Additional sales revenue' },
              { accountCode: '20200', credit: locked.taxAmount, description: 'Additional output VAT' },
            ] }, tx);
        }
        await tx.update(invoicesTable).set({ status, updatedAt: new Date() }).where(eq(invoicesTable.id, invoiceId));
      });
      await writeAuditLog({ organizationId, userId: res.locals?.partyUser?.id, action: 'invoice.note_status_updated', entityType: 'invoice', entityId: invoiceId, newValues: { status }, req });
      res.json(await getFullInvoice(organizationId, invoiceId, branchId));
    } catch (error: any) { error=periodFailure(error);
      if (!error.statusCode) throw error;
      res.status(error.statusCode).json({ error: error.message });
    }
    return;
  }
  try {
    await db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${organizationId}),1)`);
      const [locked]=await tx.select().from(invoicesTable).where(and(...invoiceWhere(organizationId,invoiceId,branchId))).for('update');
      if (!locked) throw accountingError('Invoice not found.',404);
      if (locked.status===status) return;
      if (locked.status!=='DRAFT' || !['ISSUED','CANCELLED'].includes(status)) throw accountingError('Only draft invoices can be issued or cancelled. Payment and ZATCA states are set by their own verified workflows.',409);
      if(status==='ISSUED') {
        const items=await tx.select().from(invoiceItemsTable).where(eq(invoiceItemsTable.invoiceId,invoiceId));
        const totals=calculateInvoiceTotals(items);
        if (['subtotal','taxAmount','totalAmount'].some(field=>totals[field as keyof typeof totals]!==locked[field as keyof typeof locked])) throw accountingError('Invoice lines do not match saved totals. Edit and save the draft before issuing.',409);
        const party=await tx.execute(sql`select p.id from business_parties p join party_roles r on r.party_id=p.id and r.organization_id=p.organization_id
          where p.id=${locked.customerId}::uuid and p.organization_id=${organizationId}::uuid and lower(p.status)='active' and lower(r.role)='customer'
          and (p.branch_id is null or p.branch_id=${locked.branchId}::uuid)`);
        if(!party.rows.length) throw accountingError('An active customer in this organization and branch is required.');
        if(locked.currency!=='SAR') throw accountingError('Foreign-currency posting requires exchange-rate accounting and is not enabled.',409);
        await postJournalEntry({organizationId,branchId:locked.branchId,sourceDocumentType:'INVOICE',sourceDocumentId:invoiceId,
          referenceNumber:locked.invoiceNumber,description:`Sales invoice ${locked.invoiceNumber}`,entryDate:locked.issueDate,
          idempotent:true,partyId:locked.customerId,statementCurrency:locked.currency,lines:[
            {accountCode:'10300',debit:locked.totalAmount},{accountCode:'40100',credit:locked.subtotal},{accountCode:'20200',credit:locked.taxAmount}
          ]},tx);
      }
      await tx.update(invoicesTable).set({status,updatedAt:new Date()}).where(eq(invoicesTable.id,invoiceId));
    });
  } catch (error: any) { error=periodFailure(error);
    res.status(error.statusCode||409).json({error:error.statusCode?error.message:'Invoice could not be changed. No partial posting was saved.'});return;
  }

  await writeAuditLog({
    organizationId,
    userId: res.locals?.partyUser?.id,
    action: "invoice.status_updated",
    entityType: "invoice",
    entityId: invoiceId,
    previousValues: { status: existing.status },
    newValues: { status },
    req,
  });

  const updated = await getFullInvoice(organizationId, invoiceId, branchId);
  res.json(updated);
});


// POST /api/organizations/:organizationId/invoices/:invoiceId/payments
router.post("/organizations/:organizationId/invoices/:invoiceId/payments", async (req, res): Promise<void> => {
  const organizationId = getOrgId(req);
  const invoiceId = getInvoiceId(req);
  const branchId = await getActiveBranchId(req, res, organizationId);
  try {
    if(!['owner','admin','accountant','sales'].includes(res.locals.partyMembership?.role)) throw accountingError('Your role cannot record customer receipts.',403);
    const payment=await recordDocumentPayment({organizationId,branchId,documentId:invoiceId,kind:'INVOICE',
      actorId:res.locals.partyUser.id,body:req.body,key:req.get('Idempotency-Key')||req.body?.idempotencyKey});
    if(!payment.replayed) await writeAuditLog({organizationId,userId:res.locals.partyUser.id,action:'invoice.payment_recorded',entityType:'invoice',entityId:invoiceId,newValues:{journalId:payment.journalId},req});
    res.status(payment.replayed?200:201).json(await getFullInvoice(organizationId,invoiceId,branchId));
  } catch (error: any) { error=periodFailure(error);
    res.status(error.statusCode||409).json({error:error.statusCode?error.message:'Payment could not be posted. No partial changes were saved; retry using the same payment key.'});
  }
});
router.delete('/organizations/:organizationId/invoices/:invoiceId', async (req, res): Promise<void> => {
  const organizationId = getOrgId(req), invoiceId = getInvoiceId(req);
  try {
    const branchId = await getActiveBranchId(req, res, organizationId);
    if (!['owner','admin','accountant'].includes(String(res.locals.partyMembership?.role))) throw accountingError('You do not have permission to delete invoices.', 403);
    await db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${organizationId}),1)`);
      const [invoice] = await tx.select().from(invoicesTable).where(and(...invoiceWhere(organizationId, invoiceId, branchId))).for('update');
      if (!invoice) throw accountingError('Invoice not found.', 404);
      if (invoice.status !== 'DRAFT') throw accountingError('Only unposted draft invoices can be deleted. Use a linked note to correct an issued invoice.', 409);
      const history = await tx.execute(sql`select id from journal_entries where organization_id=${organizationId}::uuid and source_document_id=${invoiceId}::uuid limit 1`);
      if (history.rows.length || invoice.quotationId || invoice.originalInvoiceId) throw accountingError('This invoice has linked document or accounting history. Cancel the draft instead of deleting it.', 409);
      await tx.delete(invoiceItemsTable).where(eq(invoiceItemsTable.invoiceId, invoiceId));
      await tx.delete(invoicesTable).where(eq(invoicesTable.id, invoiceId));
      await tx.insert(auditLogsTable).values({ organizationId, userId: res.locals.partyUser?.id || null,
        action: 'invoice.deleted', entityType: 'invoice', entityId: invoiceId, previousValues: invoice });
    });
    res.status(204).send();
  } catch (error: any) {
    error = periodFailure(error);
    res.status(error.statusCode || 409).json({ error: error.statusCode ? error.message : 'Invoice could not be deleted. No changes were saved.' });
  }
});

// Conversion and posting commit together; the quotation lock makes retries idempotent.
router.post('/organizations/:organizationId/quotations/:quotationId/convert', async (req, res): Promise<void> => {
  const organizationId = getOrgId(req), quotationId = getQuotationId(req);
  const branchId = await getActiveBranchId(req, res, organizationId);
  try {
    const outcome = await db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${organizationId}),1)`);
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

export default router;
