import { Router, type IRouter } from "express";
import {createHash} from 'node:crypto';
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import {
  db,
  purchaseBillsTable,
  purchaseBillItemsTable,
  expensesTable,
  purchaseSequenceCountersTable,
  expenseSequenceCountersTable,
  businessPartiesTable,
} from "@workspace/db";
import { requireAuthentication } from "../middlewares/auth";
import {periodFailure} from '../lib/accountingPeriods';
import { requireModule } from "../middlewares/moduleEntitlement";
import { writeAuditLog } from "../lib/audit";
import { UpdatePurchaseBillBody } from "@workspace/api-zod";
import { postJournalEntry, buildPurchaseBillDebitLines } from "../lib/accountingPost";
import {recordDocumentPayment} from "../lib/accountingPayments";
import {moneyUnits,moneyText,accountingError} from "../lib/accountingMoney";
import { getActiveBranchId } from "../lib/branchScope";
import {assertApprovalRole,requiredApproval,setApprovalActor,postApprovalDocument,lockApprovalDocument,approvalError,approvalFailure} from '../lib/documentApprovals';
import {exactBillTotals} from '../lib/approvalAmounts';

const router: IRouter = Router();
router.use(requireAuthentication);
router.use("/organizations/:organizationId", requireModule("purchases", ['/purchase-bills','/bills','/expenses']));
router.use('/organizations/:organizationId/purchase-bills',(req,res,next)=>{
 const role=res.locals.partyMembership?.role;
 if(!['owner','admin','accountant','purchasing',...(['GET','HEAD'].includes(req.method)?['viewer']:[])].includes(role))return void res.status(403).json({error:'Your role cannot access purchase bills.'});
 next();
});

const getOrgId = (req: any) => String(req.params.organizationId);
const getBillId = (req: any) => String(req.params.billId);
const getExpenseId = (req: any) => String(req.params.expenseId);
const billWhere = (orgId: string, billId: string, branchId?: string | null) => [eq(purchaseBillsTable.organizationId, orgId), eq(purchaseBillsTable.id, billId), sql`${purchaseBillsTable.branchId} is not distinct from ${branchId||null}::uuid`];
const expenseWhere = (orgId: string, expenseId: string, branchId?: string | null) => [eq(expensesTable.organizationId, orgId), eq(expensesTable.id, expenseId), ...(branchId ? [eq(expensesTable.branchId, branchId)] : [])];

// Sequence generator: BILL-00001
async function getNextBillNumber(organizationId: string): Promise<string> {
  const existing = await db
    .select()
    .from(purchaseSequenceCountersTable)
    .where(eq(purchaseSequenceCountersTable.organizationId, organizationId))
    .limit(1);

  let nextSeq = 1;
  if (existing.length > 0) {
    nextSeq = existing[0].lastSequence + 1;
    await db
      .update(purchaseSequenceCountersTable)
      .set({ lastSequence: nextSeq })
      .where(eq(purchaseSequenceCountersTable.organizationId, organizationId));
  } else {
    await db.insert(purchaseSequenceCountersTable).values({
      organizationId,
      lastSequence: 1,
    });
  }

  return `BILL-${String(nextSeq).padStart(5, "0")}`;
}

// Sequence generator: EXP-00001
async function getNextExpenseNumber(organizationId: string, database: Pick<typeof db,'select'|'insert'|'update'> = db): Promise<string> {
  const existing = await database
    .select()
    .from(expenseSequenceCountersTable)
    .where(eq(expenseSequenceCountersTable.organizationId, organizationId))
    .limit(1);

  let nextSeq = 1;
  if (existing.length > 0) {
    nextSeq = existing[0].lastSequence + 1;
    await database
      .update(expenseSequenceCountersTable)
      .set({ lastSequence: nextSeq })
      .where(eq(expenseSequenceCountersTable.organizationId, organizationId));
  } else {
    await database.insert(expenseSequenceCountersTable).values({
      organizationId,
      lastSequence: 1,
    });
  }

  return `EXP-${String(nextSeq).padStart(5, "0")}`;
}

// Helper to calculate bill totals
function calculateBillTotals(items: Array<any>) {
  let subtotalAcc = 0;
  let taxAcc = 0;
  let discountAcc = 0;

  const processed = items.map((it: any, idx: number) => {
    const qty = Number(it.quantity) || 1;
    const price = Number(it.unitPrice) || 0;
    const disc = Number(it.discountAmount) || 0;
    const taxCat = it.taxCategory || "STANDARD";
    const rate = taxCat === "STANDARD" ? 15 : 0;

    const lineSub = Math.max(0, qty * price - disc);
    const lineTax = (lineSub * rate) / 100;
    const lineTotal = lineSub + lineTax;

    subtotalAcc += lineSub;
    discountAcc += disc;
    taxAcc += lineTax;

    return {
      catalogItemId: it.catalogItemId || null,
      accountId: it.accountId || null,
      itemCode: it.itemCode || null,
      description: it.description,
      descriptionAr: it.descriptionAr || null,
      unitId: it.unitId || null,
      quantity: qty.toFixed(4),
      unitPrice: price.toFixed(2),
      discountAmount: disc.toFixed(2),
      taxCategory: taxCat,
      taxRate: rate.toFixed(2),
      taxAmount: lineTax.toFixed(2),
      lineTotal: lineTotal.toFixed(2),
      sortOrder: idx,
    };
  });

  const totalAcc = subtotalAcc + taxAcc;

  return {
    subtotal: subtotalAcc.toFixed(2),
    discountAmount: discountAcc.toFixed(2),
    taxAmount: taxAcc.toFixed(2),
    totalAmount: totalAcc.toFixed(2),
    items: processed,
  };
}

function formatBill(bill: any, items: any[] = []) {
  return {
    id: bill.id,
    organizationId: bill.organizationId,
    branchId: bill.branchId,
    billNumber: bill.billNumber,
    supplierId: bill.supplierId,
    supplierName: bill.supplierName,
    supplierVatNumber: bill.supplierVatNumber,
    supplierBillNumber: bill.supplierInvoiceNumber,
    issueDate: bill.billDate.toISOString(),
    dueDate: bill.dueDate ? bill.dueDate.toISOString() : null,
    currency: bill.currency,
    subtotal: bill.subtotal,
    discountAmount: bill.discountAmount,
    taxAmount: bill.taxAmount,
    totalAmount: bill.totalAmount,
    status: bill.status,
    notes: bill.notes,
    items,
    createdAt: bill.createdAt.toISOString(),
    updatedAt: bill.updatedAt.toISOString(),
  };
}
// ==========================================
// PURCHASE BILLS ROUTES
// ==========================================

// GET /organizations/:organizationId/purchase-bills
router.get("/organizations/:organizationId/purchase-bills", async (req, res) => {
  try {
    const orgId = getOrgId(req);
    const search = req.query.search ? String(req.query.search).trim() : "";
    const status = req.query.status ? String(req.query.status).trim() : "";
    const page = Math.max(1, parseInt(String(req.query.page || "1"), 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.pageSize || "25"), 10)));
    const offset = (page - 1) * pageSize;

    const branchId = await getActiveBranchId(req, res, orgId);
    const conditions = [eq(purchaseBillsTable.organizationId, orgId)];
    if (branchId) conditions.push(eq(purchaseBillsTable.branchId, branchId));

    if (search) {
      conditions.push(
        or(
          ilike(purchaseBillsTable.billNumber, `%${search}%`),
          ilike(purchaseBillsTable.supplierInvoiceNumber, `%${search}%`),
          ilike(purchaseBillsTable.supplierName, `%${search}%`)
        )!
      );
    }

    if (status) {
      conditions.push(eq(purchaseBillsTable.status, status));
    }

    const whereClause = and(...conditions);

    const [bills, totalCountResult] = await Promise.all([
      db
        .select()
        .from(purchaseBillsTable)
        .where(whereClause)
        .orderBy(desc(purchaseBillsTable.createdAt))
        .limit(pageSize)
        .offset(offset),
      db
        .select({ count: sql<number>`count(*)` })
        .from(purchaseBillsTable)
        .where(whereClause),
    ]);

    const total = Number(totalCountResult[0]?.count || 0);
    const payments=bills.length?await db.execute(sql`select j.source_document_id,sum(l.debit-l.credit)::text as paid
      from journal_entries j join journal_entry_lines l on l.journal_entry_id=j.id
      join accounts a on a.id=l.account_id and a.organization_id=j.organization_id and a.code='20100'
      where j.organization_id=${orgId}::uuid and j.status='POSTED' and j.source_document_type='SUPPLIER_PAYMENT'
      and j.source_document_id in (${sql.join(bills.map(b=>sql`${b.id}::uuid`),sql`,`)}) group by j.source_document_id`):{rows:[]};
    const paidByBill=new Map(payments.rows.map(row=>[String(row.source_document_id),String(row.paid)]));

    const formattedBills = bills.map((b) => ({
      id: b.id,
      organizationId: b.organizationId,
      billNumber: b.billNumber,
      supplierId: b.supplierId,
      supplierName: b.supplierName,
      supplierVatNumber: b.supplierVatNumber,
      supplierBillNumber: b.supplierInvoiceNumber,
      issueDate: b.billDate.toISOString(),
      dueDate: b.dueDate ? b.dueDate.toISOString() : null,
      currency: b.currency,
      subtotal: b.subtotal,
      discountAmount: b.discountAmount,
      taxAmount: b.taxAmount,
      totalAmount: b.totalAmount,
      amountPaid: paidByBill.get(b.id)||'0.00',
      status: b.status,
      notes: b.notes,
      items: [],
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
    }));

    res.json({
      items: formattedBills,
      total,
      page,
      pageSize,
    });
    return;
  } catch (error: any) { error=periodFailure(error);
    console.error("Error listing purchase bills:", error);
    res.status(500).json({ error: error.message || "Failed to list purchase bills" });
    return;
  }
});

// POST /organizations/:organizationId/purchase-bills
router.post("/organizations/:organizationId/purchase-bills", async (req, res) => {
  try {
    const orgId = getOrgId(req);
    const branchId = await getActiveBranchId(req, res, orgId);
    const body = req.body;
    assertApprovalRole(res.locals.partyMembership?.role,'BILL');
    if(body.status&&!['DRAFT','RECEIVED'].includes(body.status))throw approvalError('New purchase bills must be Draft or Received.');

    if (!body.supplierId) return res.status(400).json({ error: "supplierId is required" });
    if (!body.items || !Array.isArray(body.items) || body.items.length === 0) return res.status(400).json({ error: "At least one item is required" });

    const supplierConditions: any[] = [eq(businessPartiesTable.id, body.supplierId), eq(businessPartiesTable.organizationId, orgId),
      sql`lower(${businessPartiesTable.status})='active'`,
      sql`exists(select 1 from party_roles r where r.party_id=${businessPartiesTable.id} and r.organization_id=${businessPartiesTable.organizationId} and lower(r.role)='supplier')`];
    if (branchId) supplierConditions.push(eq(businessPartiesTable.branchId, branchId));
    const [supplier] = await db.select().from(businessPartiesTable).where(and(...supplierConditions)).limit(1);
    if (!supplier) return res.status(400).json({ error: "An active supplier in this organization and branch is required." });

    const totals = exactBillTotals(body.items);
    const billDate = body.issueDate ? new Date(body.issueDate) : new Date();
    const dueDate = body.dueDate ? new Date(body.dueDate) : null;
    const currency=String(body.currency||'SAR').toUpperCase();
    if(!Number.isFinite(billDate.getTime())||dueDate&&!Number.isFinite(dueDate.getTime())||!/^[A-Z]{3}$/.test(currency))throw approvalError('Valid bill dates and currency are required.');

    const result=await db.transaction(async tx=>{
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${orgId}),1)`);
    await setApprovalActor(tx,res.locals.partyUser.id);
    const sequence=await tx.execute(sql`insert into purchase_sequence_counters(organization_id,last_sequence) values(${orgId}::uuid,1) on conflict(organization_id) do update set last_sequence=purchase_sequence_counters.last_sequence+1 returning last_sequence`);
    const billNumber=`BILL-${String(sequence.rows[0].last_sequence).padStart(5,'0')}`;
    const policy=await requiredApproval(tx,orgId,branchId,'BILL',currency,totals.totalAmount);

    const [newBill] = await tx.insert(purchaseBillsTable).values({
      organizationId: orgId,
      branchId,
      billNumber,
      supplierInvoiceNumber: body.supplierBillNumber || null,
      supplierId: supplier.id,
      supplierName: supplier.legalNameEnglish || supplier.legalNameArabic || supplier.displayName || "Unknown Supplier",
      supplierVatNumber: supplier.vatNumber || null,
      billDate,
      dueDate,
      currency,
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      taxAmount: totals.taxAmount,
      totalAmount: totals.totalAmount,
      status: "DRAFT",
      createdByUserId: res.locals.partyUser.id,
      notes: body.notes || null,
    }).returning();

    const insertedItems = await tx.insert(purchaseBillItemsTable).values(totals.items.map((it) => ({
      billId: newBill.id,
      catalogItemId: it.catalogItemId,
      accountId: it.accountId,
      itemCode: it.itemCode,
      description: it.description,
      descriptionAr: it.descriptionAr,
      unitId: it.unitId,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      discountAmount: it.discountAmount,
      taxCategory: it.taxCategory,
      taxRate: it.taxRate,
      taxAmount: it.taxAmount,
      lineTotal: it.lineTotal,
      sortOrder: it.sortOrder,
    }))).returning();

    if(!policy&&body.status!=='DRAFT'){
    await postJournalEntry({
      organizationId: orgId,
      branchId,
      sourceDocumentType: "PURCHASE_BILL",
      sourceDocumentId: newBill.id,
      referenceNumber: newBill.billNumber,
      description: `Purchase bill ${newBill.billNumber}`,
      entryDate: newBill.billDate,
      idempotent: true,
      statementCurrency: newBill.currency,
      partyId: newBill.supplierId,
      lines: [
        ...buildPurchaseBillDebitLines(insertedItems, newBill.subtotal),
        { accountCode: "10400", debit: newBill.taxAmount, description: "Input VAT" },
        { accountCode: "20100", credit: newBill.totalAmount, description: "Accounts payable" },
      ],
    },tx);
    await tx.update(purchaseBillsTable).set({status:'RECEIVED'}).where(eq(purchaseBillsTable.id,newBill.id));
    newBill.status='RECEIVED';
    }
    return {newBill,insertedItems};
    });

    return res.status(201).json(formatBill(result.newBill, result.insertedItems));
  } catch (error: any) { error=periodFailure(error);
    console.error("Error creating purchase bill:", error);
    error=approvalFailure(error);
    if(error.statusCode||error.code==='23514')return res.status(error.statusCode||409).json({error:error.message});
    return res.status(500).json({ error: error.message || "Failed to create purchase bill" });
  }
});

// GET /organizations/:organizationId/purchase-bills/:billId
router.route('/organizations/:organizationId/purchase-bills/:billId').put(saveDraftBill).patch(saveDraftBill);
async function saveDraftBill(req:any,res:any){
 try{
  const org=getOrgId(req),branch=await getActiveBranchId(req,res,org);assertApprovalRole(res.locals.partyMembership?.role,'BILL');
  const totals=exactBillTotals(req.body?.items),date=new Date(req.body?.issueDate),due=req.body?.dueDate?new Date(req.body.dueDate):null,currency=String(req.body?.currency||'SAR').toUpperCase();
  if(!Number.isFinite(date.getTime())||due&&!Number.isFinite(due.getTime())||!/^[A-Z]{3}$/.test(currency))throw approvalError('Valid dates and currency are required.');
  const result=await db.transaction(async tx=>{
   await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${org}),1)`);await setApprovalActor(tx,res.locals.partyUser.id);
   const doc=await lockApprovalDocument(tx,org,branch,'BILL',getBillId(req));if(doc.status!=='DRAFT')throw approvalError('Only draft bills can be edited.',409);
   if(req.body.supplierId){
    const current=await tx.execute(sql`select supplier_id from purchase_bills where id=${doc.id}::uuid`);
    if(req.body.supplierId!==current.rows[0].supplier_id)throw approvalError('The supplier cannot be changed on this draft. Create a new bill instead.');
   }
   const [bill]=await tx.update(purchaseBillsTable).set({billDate:date,dueDate:due,currency,subtotal:totals.subtotal,discountAmount:totals.discountAmount,taxAmount:totals.taxAmount,totalAmount:totals.totalAmount,notes:req.body.notes||null,updatedAt:new Date()}).where(eq(purchaseBillsTable.id,getBillId(req))).returning();
   await tx.delete(purchaseBillItemsTable).where(eq(purchaseBillItemsTable.billId,getBillId(req)));
   const items=await tx.insert(purchaseBillItemsTable).values(totals.items.map(item=>({...item,billId:getBillId(req)}))).returning();
   return formatBill(bill,items);
  });res.json(result);
 }catch(e){const err=approvalFailure(e);res.status(err.statusCode||(['23514','23505'].includes(err.code)?409:503)).json({error:err.statusCode||err.code==='23514'?err.message:'Draft could not be saved. No partial changes were saved.'});}
}
router.get("/organizations/:organizationId/purchase-bills/:billId", async (req, res) => {
  try {
    const orgId = getOrgId(req);
    const billId = getBillId(req);
    const branchId = await getActiveBranchId(req, res, orgId);
    const [bill] = await db.select().from(purchaseBillsTable).where(and(...billWhere(orgId, billId, branchId))).limit(1);
    if (!bill) return res.status(404).json({ error: "Purchase bill not found" });
    const items = await db.select().from(purchaseBillItemsTable).where(eq(purchaseBillItemsTable.billId, bill.id)).orderBy(purchaseBillItemsTable.sortOrder);
    return res.json(formatBill(bill, items));
  } catch (error: any) { error=periodFailure(error);
    console.error("Error getting purchase bill:", error);
    return res.status(500).json({ error: error.message || "Failed to get purchase bill" });
  }
});


// POST /api/organizations/:organizationId/purchase-bills/:billId/payments
router.post("/organizations/:organizationId/purchase-bills/:billId/payments", async (req, res): Promise<void> => {
  try {
    const orgId = getOrgId(req);
    const billId = getBillId(req);
    const branchId = await getActiveBranchId(req, res, orgId);
    assertApprovalRole(res.locals.partyMembership?.role,'BILL');
    const payment=await recordDocumentPayment({organizationId:orgId,branchId,documentId:billId,kind:'BILL',
      actorId:res.locals.partyUser.id,body:req.body,key:req.get('Idempotency-Key')||req.body?.idempotencyKey});
    const [updatedBill]=await db.select().from(purchaseBillsTable).where(and(...billWhere(orgId,billId,branchId)));
    const items=await db.select().from(purchaseBillItemsTable).where(eq(purchaseBillItemsTable.billId,billId)).orderBy(purchaseBillItemsTable.sortOrder);
    if(!payment.replayed) await writeAuditLog({organizationId:orgId,userId:res.locals.partyUser.id,action:'purchase_bill.payment_recorded',entityType:'purchase_bill',entityId:billId,newValues:{journalId:payment.journalId},req});
    res.status(payment.replayed?200:201).json(formatBill(updatedBill,items));
  } catch (error: any) { error=periodFailure(error);
    console.error("Error recording bill payment:", error);
    res.status(error.statusCode||409).json({error:error.statusCode?error.message:'Payment could not be posted. Retry using the same payment key.'});
  }
});
// PATCH /organizations/:organizationId/purchase-bills/:billId/status
router.patch("/organizations/:organizationId/purchase-bills/:billId/status", async (req, res) => {
  try {
    const orgId = getOrgId(req);
    const billId = getBillId(req);
    const branchId = await getActiveBranchId(req, res, orgId);
    const { status } = req.body;
    assertApprovalRole(res.locals.partyMembership?.role,'BILL');
    if (!status) return res.status(400).json({ error: "status is required" });
    if(!['RECEIVED','CANCELLED'].includes(status))return res.status(400).json({error:'Payment status is calculated from posted payments, not manually assigned.'});
    if(status==='RECEIVED'){
      await postApprovalDocument(orgId,branchId,'BILL',billId,res.locals.partyUser.id);
      const [b]=await db.select().from(purchaseBillsTable).where(eq(purchaseBillsTable.id,billId));
      const lines=await db.select().from(purchaseBillItemsTable).where(eq(purchaseBillItemsTable.billId,billId));
      return res.json(formatBill(b,lines));
    }
    const [existing] = await db.select().from(purchaseBillsTable).where(and(...billWhere(orgId, billId, branchId))).limit(1);
    if (!existing) return res.status(404).json({ error: "Purchase bill not found" });
    if(existing.status!=='DRAFT')return res.status(409).json({error:'Posted bills cannot be cancelled without a separate accounting reversal.'});
    const [updatedBill] = await db.update(purchaseBillsTable).set({ status, updatedAt: new Date() }).where(and(...billWhere(orgId, billId, branchId))).returning();
    const items = await db.select().from(purchaseBillItemsTable).where(eq(purchaseBillItemsTable.billId, billId)).orderBy(purchaseBillItemsTable.sortOrder);
    await writeAuditLog({ organizationId: orgId, userId: res.locals?.partyUser?.id || "system", action: "purchase_bill.status_updated", entityType: "purchase_bill", entityId: billId, previousValues: { status: existing.status }, newValues: { status }, req });
    return res.json(formatBill(updatedBill, items));
  } catch (error: any) { error=periodFailure(error);
    console.error("Error updating bill status:", error);
    error=approvalFailure(error);
    if(error.statusCode||error.code==='23514')return res.status(error.statusCode||409).json({error:error.message});
    return res.status(500).json({ error: error.message || "Failed to update bill status" });
  }
});

// DELETE /organizations/:organizationId/purchase-bills/:billId
router.delete("/organizations/:organizationId/purchase-bills/:billId", async (req, res) => {
  try {
    const orgId = getOrgId(req);
    const billId = getBillId(req);
    const branchId = await getActiveBranchId(req, res, orgId);
    const [bill] = await db.select().from(purchaseBillsTable).where(and(...billWhere(orgId, billId, branchId))).limit(1);
    if (!bill) return res.status(404).json({ error: "Purchase bill not found" });
    assertApprovalRole(res.locals.partyMembership?.role,'BILL');
    if(bill.status!=='DRAFT')return res.status(409).json({error:'Only unposted draft bills can be deleted. Posted financial history is immutable.'});
    const approvalHistory=await db.execute(sql`select id from approval_requests where organization_id=${orgId}::uuid and kind='BILL' and document_id=${billId}::uuid limit 1`);
    if(approvalHistory.rows.length)return res.status(409).json({error:'This bill has approval history. Cancel the draft instead of deleting it.'});
    await db.delete(purchaseBillsTable).where(and(...billWhere(orgId, billId, branchId)));
    await writeAuditLog({ organizationId: orgId, userId: res.locals?.partyUser?.id || "system", action: "purchase_bill.deleted", entityType: "purchase_bill", entityId: billId, previousValues: bill, req });
    return res.status(204).send();
  } catch (error: any) { error=periodFailure(error);
    console.error("Error deleting purchase bill:", error);
    return res.status(500).json({ error: error.message || "Failed to delete purchase bill" });
  }
});

// ==========================================
// EXPENSES ROUTES
// ==========================================

// GET /organizations/:organizationId/expenses
router.get("/organizations/:organizationId/expenses", async (req, res) => {
  try {
    const orgId = getOrgId(req);
    const search = req.query.search ? String(req.query.search).trim() : "";
    const category = req.query.category ? String(req.query.category).trim() : "";
    const page = Math.max(1, parseInt(String(req.query.page || "1"), 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.pageSize || "25"), 10)));
    const offset = (page - 1) * pageSize;

    const branchId = await getActiveBranchId(req, res, orgId);
    const conditions = [eq(expensesTable.organizationId, orgId)];
    if (branchId) conditions.push(eq(expensesTable.branchId, branchId));

    if (search) {
      conditions.push(
        or(
          ilike(expensesTable.expenseNumber, `%${search}%`),
          ilike(expensesTable.payeeName, `%${search}%`),
          ilike(expensesTable.referenceNumber, `%${search}%`),
          ilike(expensesTable.category, `%${search}%`)
        )!
      );
    }

    if (category) {
      conditions.push(eq(expensesTable.category, category));
    }

    const whereClause = and(...conditions);

    const [expenses, totalCountResult] = await Promise.all([
      db
        .select()
        .from(expensesTable)
        .where(whereClause)
        .orderBy(desc(expensesTable.createdAt))
        .limit(pageSize)
        .offset(offset),
      db
        .select({ count: sql<number>`count(*)` })
        .from(expensesTable)
        .where(whereClause),
    ]);

    const total = Number(totalCountResult[0]?.count || 0);

    const formattedExpenses = expenses.map((e) => ({
      id: e.id,
      organizationId: e.organizationId,
      expenseNumber: e.expenseNumber,
      category: e.category,
      description: e.payeeName,
      amount: e.totalAmount,
      taxAmount: e.taxAmount,
      paymentMethod: e.paymentMethod,
      expenseDate: e.expenseDate.toISOString(),
      supplierId: e.supplierId,
      supplierName: e.payeeName,
      referenceNumber: e.referenceNumber,
      receiptUrl: null,
      notes: e.notes,
      status: "PAID",
      createdAt: e.createdAt.toISOString(),
      updatedAt: e.updatedAt.toISOString(),
    }));

    res.json({
      items: formattedExpenses,
      total,
      page,
      pageSize,
    });
    return;
  } catch (error: any) { error=periodFailure(error);
    console.error("Error listing expenses:", error);
    res.status(500).json({ error: error.message || "Failed to list expenses" });
    return;
  }
});

// POST /organizations/:organizationId/expenses
router.post("/organizations/:organizationId/expenses", async (req, res) => {
  try {
    const orgId = getOrgId(req);
    const body = req.body;
    const branchId = await getActiveBranchId(req, res, orgId);

    if (!body.category || !body.description) {
      res.status(400).json({ error: "category and description are required" });
      return;
    }

    assertApprovalRole(res.locals.partyMembership?.role,'BILL');
    const amount=moneyUnits(body.amount),taxAmount=moneyUnits(body.taxAmount),subtotal=amount-taxAmount;
    if(amount<=0n||subtotal<0n) throw accountingError('Expense must be positive and VAT cannot exceed its total.');
    if(taxAmount>0n && taxAmount!==(subtotal*15n+50n)/100n) throw accountingError('Standard expense VAT must equal 15% of the net amount. Other VAT treatments require a purchase bill.');
    const accountCode=body.accountCode||((body.paymentMethod||'CASH').toUpperCase()==='CASH'?'10100':'10200');
    const creationKey=String(req.get('Idempotency-Key')||body.idempotencyKey||'');
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(creationKey)) throw accountingError('A UUID idempotencyKey is required when creating a posted expense.');
    const creationHash=createHash('sha256').update(JSON.stringify({branchId,body})).digest('hex');
    const expenseDate = body.expenseDate ? new Date(body.expenseDate) : new Date();

    if(!Number.isFinite(expenseDate.getTime())) throw accountingError('Expense date is invalid.');
    const newExpense=await db.transaction(async tx=>{
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${orgId}),1)`);
    const [replayed]=await tx.select().from(expensesTable).where(and(eq(expensesTable.organizationId,orgId),eq(expensesTable.creationKey,creationKey)));
    if(replayed){
      if(replayed.creationHash!==creationHash) throw accountingError('This expense retry key was used with different details.',409);
      return replayed;
    }
    const expenseNumber=await getNextExpenseNumber(orgId,tx);
    const expenseAccountId = body.expenseAccountId ? String(body.expenseAccountId) : null;
    const paymentAccountId = body.paymentAccountId ? String(body.paymentAccountId) : null;
    if (paymentAccountId) {
      const payAcc = await tx.execute(sql`select id from accounts where organization_id=${orgId}::uuid and id=${paymentAccountId}::uuid and type='ASSET' and status='ACTIVE'`);
      if (!payAcc.rows.length) throw accountingError('Select an active cash/bank asset account in this organization.');
    } else {
      const bank=await tx.execute(sql`select a.id from accounts a left join bank_accounts b on b.account_id=a.id and b.organization_id=a.organization_id
        where a.organization_id=${orgId}::uuid and a.code=${accountCode} and a.type='ASSET' and a.status='ACTIVE'
        and (b.id is null and a.code in ('10100','10200') or b.status='ACTIVE' and b.currency='SAR' and (b.branch_id is null or b.branch_id=${branchId}::uuid))`);
      if(!bank.rows.length) throw accountingError('Select an active SAR cash/bank account in this organization/branch.');
    }
    let supplierName = body.description;
    if (body.supplierId) {
      const sup = await tx
        .select()
        .from(businessPartiesTable)
        .where(
          and(
            eq(businessPartiesTable.id, body.supplierId),
            eq(businessPartiesTable.organizationId, orgId)
          )
        )
        .limit(1);
      if (!sup.length) throw accountingError("Supplier not found in this organization.");
      const role=await tx.execute(sql`select id from party_roles where organization_id=${orgId}::uuid and party_id=${body.supplierId}::uuid and lower(role)='supplier'`);
      if(!role.rows.length || sup[0].status.toLowerCase()!=='active' || sup[0].branchId && sup[0].branchId!==branchId) throw accountingError("An active supplier in this branch is required.");
      if (sup.length > 0) {
        supplierName = sup[0].legalNameEnglish || sup[0].legalNameArabic || body.description;
      }
    }

    const [newExpense] = await tx
      .insert(expensesTable)
      .values({
        organizationId: orgId,
        branchId,
        expenseNumber,
        category: body.category.toUpperCase(),
        expenseAccountId,
        paymentAccountId,
        creationKey,
        creationHash,
        supplierId: body.supplierId || null,
        payeeName: supplierName,
        expenseDate,
        paymentMethod: (body.paymentMethod || "CASH").toUpperCase(),
        subtotal: moneyText(subtotal),
        taxAmount: moneyText(taxAmount),
        totalAmount: moneyText(amount),
        taxCategory: taxAmount > 0n ? "STANDARD" : "EXEMPT",
        referenceNumber: body.referenceNumber || null,
        notes: body.notes || null,
      })
      .returning();

    await postJournalEntry({
      organizationId: orgId,
      branchId,
      sourceDocumentType: "EXPENSE",
      sourceDocumentId: newExpense.id,
      actorId:res.locals.partyUser.id,
      referenceNumber: newExpense.expenseNumber,
      description: `Expense ${newExpense.expenseNumber} - ${newExpense.category}`,
      entryDate: newExpense.expenseDate,
      idempotent: true,
      lines: [
        expenseAccountId
          ? { accountId: expenseAccountId, debit: newExpense.subtotal, description: "Operating Expense" }
          : { accountCode: "50500", debit: newExpense.subtotal, description: "Operating Expense" },
        { accountCode: "10400", debit: newExpense.taxAmount, description: "Input VAT" },
        paymentAccountId
          ? { accountId: paymentAccountId, credit: newExpense.totalAmount, description: "Cash / Bank" }
          : { accountCode, credit: newExpense.totalAmount, description: "Cash / Bank" },
      ],
    },tx);
    return newExpense;
    });
    const responseObj = {
      id: newExpense.id,
      organizationId: newExpense.organizationId,
      expenseNumber: newExpense.expenseNumber,
      category: newExpense.category,
      description: newExpense.payeeName,
      amount: newExpense.totalAmount,
      taxAmount: newExpense.taxAmount,
      paymentMethod: newExpense.paymentMethod,
      expenseDate: newExpense.expenseDate.toISOString(),
      supplierId: newExpense.supplierId,
      supplierName: newExpense.payeeName,
      referenceNumber: newExpense.referenceNumber,
      receiptUrl: null,
      notes: newExpense.notes,
      status: "PAID",
      createdAt: newExpense.createdAt.toISOString(),
      updatedAt: newExpense.updatedAt.toISOString(),
    };

    res.status(201).json(responseObj);
    return;
  } catch (error: any) { error=periodFailure(error);
    console.error("Error creating expense:", error);
    res.status(error.statusCode||409).json({ error: error.statusCode?error.message:"Expense could not be posted. No partial financial changes were saved." });
    return;
  }
});

// GET /organizations/:organizationId/expenses/:expenseId
router.get("/organizations/:organizationId/expenses/:expenseId", async (req, res) => {
  try {
    const orgId = getOrgId(req);
    const expenseId = getExpenseId(req);
    const branchId = await getActiveBranchId(req, res, orgId);

    const expenses = await db
      .select()
      .from(expensesTable)
      .where(and(...expenseWhere(orgId, expenseId, branchId)))
      .limit(1);

    if (expenses.length === 0) {
      res.status(404).json({ error: "Expense not found" });
      return;
    }

    const e = expenses[0];
    const responseObj = {
      id: e.id,
      organizationId: e.organizationId,
      expenseNumber: e.expenseNumber,
      category: e.category,
      description: e.payeeName,
      amount: e.totalAmount,
      taxAmount: e.taxAmount,
      paymentMethod: e.paymentMethod,
      expenseDate: e.expenseDate.toISOString(),
      supplierId: e.supplierId,
      supplierName: e.payeeName,
      referenceNumber: e.referenceNumber,
      receiptUrl: null,
      notes: e.notes,
      status: "PAID",
      createdAt: e.createdAt.toISOString(),
      updatedAt: e.updatedAt.toISOString(),
    };

    res.json(responseObj);
    return;
  } catch (error: any) { error=periodFailure(error);
    console.error("Error getting expense:", error);
    res.status(500).json({ error: error.message || "Failed to get expense" });
    return;
  }
});

// PATCH /organizations/:organizationId/expenses/:expenseId
router.patch("/organizations/:organizationId/expenses/:expenseId", async (req, res) => {
  try {
    const orgId = getOrgId(req);
    const expenseId = getExpenseId(req);
    const body = req.body;
    const branchId = await getActiveBranchId(req, res, orgId);

    const existingList = await db
      .select()
      .from(expensesTable)
      .where(and(...expenseWhere(orgId, expenseId, branchId)))
      .limit(1);

    if (existingList.length === 0) {
      res.status(404).json({ error: "Expense not found" });
      return;
    }

    res.status(409).json({error:'Posted expenses cannot be edited. Create a reviewed opposite journal and a new corrected expense; financial history is preserved.'});
  } catch (error: any) { error=periodFailure(error);
    res.status(error.statusCode||409).json({error:'Expense could not be changed.'});
  }
});

// DELETE /organizations/:organizationId/expenses/:expenseId
router.delete("/organizations/:organizationId/expenses/:expenseId", async (req, res) => {
  try {
    const orgId = getOrgId(req);
    const expenseId = getExpenseId(req);
    const branchId = await getActiveBranchId(req, res, orgId);

    const expenses = await db
      .select()
      .from(expensesTable)
      .where(and(...expenseWhere(orgId, expenseId, branchId)))
      .limit(1);

    if (expenses.length === 0) {
      res.status(404).json({ error: "Expense not found" });
      return;
    }

    res.status(409).json({error:'Posted expenses cannot be deleted. Use a reviewed opposite journal to correct the accounting.'});
  } catch (error: any) { error=periodFailure(error);
    res.status(error.statusCode||409).json({error:'Expense could not be deleted.'});
  }
});

export default router;
