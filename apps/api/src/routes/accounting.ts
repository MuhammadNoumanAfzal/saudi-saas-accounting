import { Router, type IRouter } from "express";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import {
  db,
  accountsTable,
  journalEntriesTable,
  journalEntryLinesTable,
  accountingSequenceCountersTable,
  invoicesTable,
  purchaseBillsTable,
  expensesTable,
} from "@workspace/db";
import { requireAuthentication } from "../middlewares/auth";
import {periodFailure} from '../lib/accountingPeriods';
import { financialReportHandler } from '../lib/financialReportHandler';
import { requireModule } from "../middlewares/moduleEntitlement";
import { writeAuditLog } from "../lib/audit";
import { getActiveBranchId } from "../lib/branchScope";
import {accountingIntegrityAudit,journalIntegrityAudit} from '../lib/accountingIntegrityAudit';
import {reverseManualJournal} from '../lib/manualJournalReversal';
import { normalizeManualLines, validateManualLineOwnership, manualJournalTotal } from "../lib/manualJournalValidation";
import {assertApprovalRole,requiredApproval,setApprovalActor,lockApprovalDocument,postApprovalDocument,approvalError,approvalFailure} from '../lib/documentApprovals';

const router: IRouter = Router();
router.use(requireAuthentication);
router.use("/organizations/:organizationId", requireModule("accounting", ['/accounts','/journal-entries','/accounting']));
router.use('/organizations/:organizationId/accounting/journal-entries',(req,res,next)=>{
 const role=res.locals.partyMembership?.role;
 if(!['owner','admin','accountant',...(['GET','HEAD'].includes(req.method)?['viewer']:[])].includes(role))return void res.status(403).json({error:'Your role cannot access manual journals.'});
 next();
});

const getOrgId = (req: any) => String(req.params.organizationId);
router.get('/organizations/:organizationId/accounting/integrity-audit',async(req,res,next)=>{
 try {
  if(!['owner','admin','accountant'].includes(res.locals.partyMembership?.role)) return void res.status(403).json({error:'Only accounting administrators can review discrepancies.'});
  const org=getOrgId(req),branch=await getActiveBranchId(req,res,org);
  const page=Number(req.query.page||1),pageSize=Number(req.query.pageSize||25);
  if(!Number.isSafeInteger(page)||page<1||page>100000||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>100) return void res.status(400).json({error:'Use page 1-100000 and pageSize 1-100.'});
  const scope=String(req.query.scope||'documents');
  if(!['documents','journals'].includes(scope)) return void res.status(400).json({error:'Audit scope must be documents or journals.'});
  res.json(await (scope==='journals'?journalIntegrityAudit:accountingIntegrityAudit)(org,branch,page,pageSize));
 }catch(error){next(error);}
});
const journalWhere = (orgId: string, entryId: string, branchId?: string | null) => [eq(journalEntriesTable.organizationId, orgId), eq(journalEntriesTable.id, entryId), sql`${journalEntriesTable.branchId} is not distinct from ${branchId||null}::uuid`];
const getEntryId = (req: any) => String(req.params.entryId);

// Sequence generator: JV-00001
async function getNextJournalNumber(organizationId: string): Promise<string> {
  const existing = await db
    .select()
    .from(accountingSequenceCountersTable)
    .where(eq(accountingSequenceCountersTable.organizationId, organizationId))
    .limit(1);

  let nextSeq = 1;
  if (existing.length > 0) {
    nextSeq = existing[0].lastSequence + 1;
    await db
      .update(accountingSequenceCountersTable)
      .set({ lastSequence: nextSeq })
      .where(eq(accountingSequenceCountersTable.organizationId, organizationId));
  } else {
    await db.insert(accountingSequenceCountersTable).values({
      organizationId,
      lastSequence: 1,
    });
  }

  return `JV-${String(nextSeq).padStart(5, "0")}`;
}

// Default SOCPA Chart of Accounts Seeder
async function ensureDefaultAccounts(organizationId: string) {
  const count = await db
    .select({ count: sql<number>`count(*)` })
    .from(accountsTable)
    .where(eq(accountsTable.organizationId, organizationId));

  if (Number(count[0]?.count || 0) > 0) return;

  const defaultAccounts = [
    { code: "10100", nameEnglish: "Cash on Hand", nameArabic: "النقدية بالصندوق", type: "ASSET", subtype: "CURRENT_ASSET", isSystemAccount: true },
    { code: "10200", nameEnglish: "Bank Accounts", nameArabic: "الحسابات البنكية", type: "ASSET", subtype: "CURRENT_ASSET", isSystemAccount: true },
    { code: "10300", nameEnglish: "Accounts Receivable", nameArabic: "العملاء والمدينون", type: "ASSET", subtype: "CURRENT_ASSET", isControlAccount: true, isSystemAccount: true },
    { code: "10400", nameEnglish: "Input VAT Recoverable", nameArabic: "ضريبة القيمة المضافة المدخلات", type: "ASSET", subtype: "CURRENT_ASSET", isSystemAccount: true },
    { code: "20100", nameEnglish: "Accounts Payable", nameArabic: "الموردون والدائنون", type: "LIABILITY", subtype: "CURRENT_LIABILITY", isControlAccount: true, isSystemAccount: true },
    { code: "20200", nameEnglish: "Output VAT Payable", nameArabic: "ضريبة القيمة المضافة المخرجات", type: "LIABILITY", subtype: "CURRENT_LIABILITY", isSystemAccount: true },
    { code: "30100", nameEnglish: "Capital", nameArabic: "رأس المال", type: "EQUITY", subtype: "EQUITY_DIRECT", isSystemAccount: true },
    { code: "30200", nameEnglish: "Retained Earnings", nameArabic: "الأرباح المبقاة", type: "EQUITY", subtype: "EQUITY_DIRECT", isSystemAccount: true },
    { code: "40100", nameEnglish: "Sales Revenue", nameArabic: "إيرادات المبيعات", type: "REVENUE", subtype: "OPERATING_REVENUE", isSystemAccount: true },
    { code: "50100", nameEnglish: "Cost of Goods Sold", nameArabic: "تكلفة البضاعة المباعة", type: "EXPENSE", subtype: "OPERATING_EXPENSE", isSystemAccount: true },
    { code: "50200", nameEnglish: "Rent Expense", nameArabic: "مصروف الإيجار", type: "EXPENSE", subtype: "OPERATING_EXPENSE", isSystemAccount: false },
    { code: "50300", nameEnglish: "Utilities Expense", nameArabic: "مصروف الكهرباء والمنافع", type: "EXPENSE", subtype: "OPERATING_EXPENSE", isSystemAccount: false },
    { code: "50400", nameEnglish: "Salaries & Wages", nameArabic: "الرواتب والأجور", type: "EXPENSE", subtype: "OPERATING_EXPENSE", isSystemAccount: false },
    { code: "50500", nameEnglish: "General & Admin Expenses", nameArabic: "المصروفات العمومية والإدارية", type: "EXPENSE", subtype: "OTHER_EXPENSE", isSystemAccount: false },
  ];

  await Promise.all(
    defaultAccounts.map((acc) =>
      db.insert(accountsTable).values({
        organizationId,
        code: acc.code,
        nameEnglish: acc.nameEnglish,
        nameArabic: acc.nameArabic,
        type: acc.type,
        subtype: acc.subtype,
        isSystemAccount: acc.isSystemAccount,
        isControlAccount: acc.isControlAccount || false,
        status: "ACTIVE",
      })
    )
  );
}

// ==========================================
// CHART OF ACCOUNTS ROUTES
// ==========================================

// GET /organizations/:organizationId/accounting/accounts
router.get("/organizations/:organizationId/accounting/accounts", async (req, res) => {
  try {
    const orgId = getOrgId(req);
    const branchId = await getActiveBranchId(req, res, orgId);
    await ensureDefaultAccounts(orgId);

    const search = req.query.search ? String(req.query.search).trim() : "";
    const type = req.query.type ? String(req.query.type).trim() : "";

    const conditions = [eq(accountsTable.organizationId, orgId)];

    if (search) {
      conditions.push(
        or(
          ilike(accountsTable.code, `%${search}%`),
          ilike(accountsTable.nameEnglish, `%${search}%`),
          ilike(accountsTable.nameArabic, `%${search}%`)
        )!
      );
    }

    if (type) {
      conditions.push(eq(accountsTable.type, type));
    }

    const accounts = await db
      .select()
      .from(accountsTable)
      .where(and(...conditions))
      .orderBy(accountsTable.code);

    res.json({
      items: accounts,
      total: accounts.length,
    });
    return;
  } catch (error: any) { error=periodFailure(error);
    console.error("Error listing accounts:", error);
    res.status(500).json({ error: error.message || "Failed to list accounts" });
    return;
  }
});

// POST /organizations/:organizationId/accounting/accounts
router.post("/organizations/:organizationId/accounting/accounts", async (req, res) => {
  try {
    const orgId = getOrgId(req);
    const body = req.body;

    if (!body.code || !body.nameEnglish || !body.nameArabic || !body.type) {
      res.status(400).json({ error: "code, nameEnglish, nameArabic, and type are required" });
      return;
    }

    // Check code uniqueness
    const existing = await db
      .select()
      .from(accountsTable)
      .where(and(eq(accountsTable.organizationId, orgId), eq(accountsTable.code, body.code)))
      .limit(1);

    if (existing.length > 0) {
      res.status(400).json({ error: `Account code ${body.code} already exists` });
      return;
    }

    const [newAccount] = await db
      .insert(accountsTable)
      .values({
        organizationId: orgId,
        code: body.code,
        nameEnglish: body.nameEnglish,
        nameArabic: body.nameArabic,
        type: body.type.toUpperCase(),
        subtype: body.subtype || "OTHER",
        parentAccountId: body.parentAccountId || null,
        isSystemAccount: false,
        isControlAccount: false,
        status: "ACTIVE",
      })
      .returning();

    await writeAuditLog({
      organizationId: orgId,
      userId: (req as any).user?.id || "system",
      action: "account.created",
      entityType: "account",
      entityId: newAccount.id,
      newValues: { code: newAccount.code, name: newAccount.nameEnglish },
    });

    res.status(201).json(newAccount);
    return;
  } catch (error: any) { error=periodFailure(error);
    console.error("Error creating account:", error);
    res.status(500).json({ error: error.message || "Failed to create account" });
    return;
  }
});

// PATCH /organizations/:organizationId/accounting/accounts/:accountId
router.patch("/organizations/:organizationId/accounting/accounts/:accountId", async (req, res) => {
  try {
    const orgId = getOrgId(req);
    const accountId = String(req.params.accountId);
    const body = req.body;

    const existing = await db
      .select()
      .from(accountsTable)
      .where(and(eq(accountsTable.id, accountId), eq(accountsTable.organizationId, orgId)))
      .limit(1);

    if (existing.length === 0) {
      res.status(404).json({ error: "Account not found" });
      return;
    }

    const updates: any = {};
    if (body.nameEnglish) updates.nameEnglish = body.nameEnglish;
    if (body.nameArabic) updates.nameArabic = body.nameArabic;
    if (body.type) updates.type = body.type.toUpperCase();
    if (body.subtype) updates.subtype = body.subtype;

    const [updatedAccount] = await db
      .update(accountsTable)
      .set(updates)
      .where(and(eq(accountsTable.id, accountId), eq(accountsTable.organizationId, orgId)))
      .returning();

    res.json(updatedAccount);
    return;
  } catch (error: any) { error=periodFailure(error);
    console.error("Error updating account:", error);
    res.status(500).json({ error: error.message || "Failed to update account" });
    return;
  }
});

// DELETE /organizations/:organizationId/accounting/accounts/:accountId
router.delete("/organizations/:organizationId/accounting/accounts/:accountId", async (req, res) => {
  try {
    const orgId = getOrgId(req);
    const accountId = String(req.params.accountId);

    const existing = await db
      .select()
      .from(accountsTable)
      .where(and(eq(accountsTable.id, accountId), eq(accountsTable.organizationId, orgId)))
      .limit(1);

    if (existing.length === 0) {
      res.status(404).json({ error: "Account not found" });
      return;
    }

    if (existing[0].isSystemAccount) {
      res.status(400).json({ error: "System accounts cannot be deleted" });
      return;
    }

    await db
      .delete(accountsTable)
      .where(and(eq(accountsTable.id, accountId), eq(accountsTable.organizationId, orgId)));

    res.json({ success: true, message: "Account deleted successfully" });
    return;
  } catch (error: any) { error=periodFailure(error);
    console.error("Error deleting account:", error);
    res.status(500).json({ error: error.message || "Failed to delete account" });
    return;
  }
});

// ==========================================
// JOURNAL ENTRIES ROUTES
// ==========================================

// GET /organizations/:organizationId/accounting/journal-entries
router.get("/organizations/:organizationId/accounting/journal-entries", async (req, res) => {
  try {
    const orgId = getOrgId(req);
    const search = req.query.search ? String(req.query.search).trim() : "";
    const sourceDocumentType = req.query.sourceDocumentType ? String(req.query.sourceDocumentType).trim() : "";
    const page = Math.max(1, parseInt(String(req.query.page || "1"), 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.pageSize || "25"), 10)));
    const offset = (page - 1) * pageSize;

    const branchId = await getActiveBranchId(req, res, orgId);
    const conditions = [eq(journalEntriesTable.organizationId, orgId)];
    if (branchId) conditions.push(eq(journalEntriesTable.branchId, branchId));

    if (search) {
      conditions.push(
        or(
          ilike(journalEntriesTable.entryNumber, `%${search}%`),
          ilike(journalEntriesTable.description, `%${search}%`),
          ilike(journalEntriesTable.referenceNumber, `%${search}%`)
        )!
      );
    }

    if (sourceDocumentType) {
      conditions.push(eq(journalEntriesTable.sourceDocumentType, sourceDocumentType));
    }

    const whereClause = and(...conditions);

    const [entries, totalCountResult] = await Promise.all([
      db
        .select()
        .from(journalEntriesTable)
        .where(whereClause)
        .orderBy(desc(journalEntriesTable.createdAt))
        .limit(pageSize)
        .offset(offset),
      db
        .select({ count: sql<number>`count(*)` })
        .from(journalEntriesTable)
        .where(whereClause),
    ]);

    const total = Number(totalCountResult[0]?.count || 0);

    // Fetch lines for each entry
    const linesByEntryId = new Map<string, any[]>();
    if (entries.length > 0) {
      const entryIds = entries.map((e) => e.id);
      const allLines = await db
        .select({
          id: journalEntryLinesTable.id,
          journalEntryId: journalEntryLinesTable.journalEntryId,
          accountId: journalEntryLinesTable.accountId,
          accountCode: accountsTable.code,
          accountName: accountsTable.nameEnglish,
          partyId: journalEntryLinesTable.partyId,
          statementCurrency: journalEntryLinesTable.statementCurrency,
          description: journalEntryLinesTable.description,
          debit: journalEntryLinesTable.debit,
          credit: journalEntryLinesTable.credit,
          sortOrder: journalEntryLinesTable.sortOrder,
        })
        .from(journalEntryLinesTable)
        .leftJoin(accountsTable, eq(journalEntryLinesTable.accountId, accountsTable.id))
        .where(sql`${journalEntryLinesTable.journalEntryId} IN ${entryIds}`)
        .orderBy(journalEntryLinesTable.sortOrder);

      for (const line of allLines) {
        const list = linesByEntryId.get(line.journalEntryId) || [];
        list.push(line);
        linesByEntryId.set(line.journalEntryId, list);
      }
    }

    const formattedEntries = entries.map((e) => ({
      id: e.id,
      organizationId: e.organizationId,
      entryNumber: e.entryNumber,
      entryDate: e.entryDate.toISOString(),
      postingDate: e.postingDate.toISOString(),
      referenceNumber: e.referenceNumber,
      sourceDocumentType: e.sourceDocumentType,
      sourceDocumentId: e.sourceDocumentId,
      description: e.description,
      descriptionAr: e.descriptionAr,
      status: e.status,
      totalDebit: e.totalDebit,
      totalCredit: e.totalCredit,
      lines: linesByEntryId.get(e.id) || [],
      createdAt: e.createdAt.toISOString(),
      updatedAt: e.updatedAt.toISOString(),
    }));

    res.json({
      items: formattedEntries,
      total,
      page,
      pageSize,
    });
    return;
  } catch (error: any) { error=periodFailure(error);
    console.error("Error listing journal entries:", error);
    res.status(500).json({ error: error.message || "Failed to list journal entries" });
    return;
  }
});

// POST /organizations/:organizationId/accounting/journal-entries
router.post("/organizations/:organizationId/accounting/journal-entries", async (req, res) => {
  try {
    const orgId = getOrgId(req);
    const body = req.body;
    const branchId = await getActiveBranchId(req, res, orgId);
    assertApprovalRole(res.locals.partyMembership?.role,'JOURNAL');
    if(typeof body.description!=='string'||!body.description.trim()||body.description.length>2000||body.referenceNumber&&String(body.referenceNumber).length>100)throw approvalError('A description of at most 2000 characters and reference of at most 100 characters are required.');
    if(body.status&&!['DRAFT','POSTED'].includes(body.status))throw approvalError('New manual journals must be Draft or Posted.');

    if (!body.description) {
      res.status(400).json({ error: "description is required" });
      return;
    }
    if (!body.lines || !Array.isArray(body.lines) || body.lines.length < 2) {
      res.status(400).json({ error: "At least two entry lines are required for a double-entry journal voucher" });
      return;
    }

    const normalizedLines = normalizeManualLines(body.lines);
    await validateManualLineOwnership(orgId, branchId, normalizedLines);
    const sumDebit = manualJournalTotal(normalizedLines, 'debit');
    const sumCredit = manualJournalTotal(normalizedLines, 'credit');

    const entryDate = body.entryDate ? new Date(body.entryDate) : new Date();
    const postingDate = body.postingDate ? new Date(body.postingDate) : entryDate;

    if (!Number.isFinite(entryDate.getTime()) || !Number.isFinite(postingDate.getTime())) {
      return void res.status(400).json({ error: 'Entry and posting dates must be valid dates.' });
    }

    const newEntry = await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${orgId}),1)`);
    await setApprovalActor(tx,res.locals.partyUser.id);
    await validateManualLineOwnership(orgId,branchId,normalizedLines,tx);
    const seq=await tx.execute(sql`insert into accounting_sequence_counters(organization_id,last_sequence) values(${orgId}::uuid,1) on conflict(organization_id) do update set last_sequence=accounting_sequence_counters.last_sequence+1 returning last_sequence`);
    const entryNumber=`JV-${String(seq.rows[0].last_sequence).padStart(5,'0')}`;
    const policy=await requiredApproval(tx,orgId,branchId,'JOURNAL',normalizedLines[0].statementCurrency,sumDebit);
    const [entry] = await tx
      .insert(journalEntriesTable)
      .values({
        organizationId: orgId,
        branchId,
        entryNumber,
        entryDate,
        postingDate,
        referenceNumber: body.referenceNumber || null,
        sourceDocumentType: "MANUAL_JOURNAL",
        description: body.description,
        descriptionAr: body.descriptionAr || null,
        status: "DRAFT",
        createdByUserId: res.locals.partyUser.id,
        totalDebit: sumDebit,
        totalCredit: sumCredit,
      })
      .returning();

    await tx.insert(journalEntryLinesTable).values(normalizedLines.map((line, idx) => ({
      ...line, journalEntryId: entry.id, description: line.description || body.description, sortOrder: idx,
    })));
    if(!policy&&body.status!=='DRAFT'){
      await tx.update(journalEntriesTable).set({status:'POSTED'}).where(eq(journalEntriesTable.id,entry.id));
      entry.status='POSTED';
    }
    return entry;
    });

    await writeAuditLog({
      organizationId: orgId,
      userId: res.locals.partyUser.id,
      action: "journal_entry.created",
      entityType: "journal_entry",
      entityId: newEntry.id,
      newValues: { entryNumber: newEntry.entryNumber, amount: newEntry.totalDebit },
    });

    // Lookup account codes for response
    const linesWithAccountInfo = await db
      .select({
        id: journalEntryLinesTable.id,
        journalEntryId: journalEntryLinesTable.journalEntryId,
        accountId: journalEntryLinesTable.accountId,
        accountCode: accountsTable.code,
        accountName: accountsTable.nameEnglish,
        partyId: journalEntryLinesTable.partyId,
        statementCurrency: journalEntryLinesTable.statementCurrency,
        description: journalEntryLinesTable.description,
        debit: journalEntryLinesTable.debit,
        credit: journalEntryLinesTable.credit,
        sortOrder: journalEntryLinesTable.sortOrder,
      })
      .from(journalEntryLinesTable)
      .leftJoin(accountsTable, eq(journalEntryLinesTable.accountId, accountsTable.id))
      .where(eq(journalEntryLinesTable.journalEntryId, newEntry.id))
      .orderBy(journalEntryLinesTable.sortOrder);

    const responseObj = {
      id: newEntry.id,
      organizationId: newEntry.organizationId,
      entryNumber: newEntry.entryNumber,
      entryDate: newEntry.entryDate.toISOString(),
      postingDate: newEntry.postingDate.toISOString(),
      referenceNumber: newEntry.referenceNumber,
      sourceDocumentType: newEntry.sourceDocumentType,
      sourceDocumentId: newEntry.sourceDocumentId,
      description: newEntry.description,
      descriptionAr: newEntry.descriptionAr,
      status: newEntry.status,
      totalDebit: newEntry.totalDebit,
      totalCredit: newEntry.totalCredit,
      lines: linesWithAccountInfo,
      createdAt: newEntry.createdAt.toISOString(),
      updatedAt: newEntry.updatedAt.toISOString(),
    };

    res.status(201).json(responseObj);
    return;
  } catch (error: any) { error=periodFailure(error);
    error=approvalFailure(error);
    if (error.statusCode || error.code==='23514') return void res.status(error.statusCode||409).json({ error: error.message });
    console.error("Error creating journal entry:", error);
    res.status(500).json({ error: error.message || "Failed to create journal entry" });
    return;
  }
});

// GET /organizations/:organizationId/accounting/journal-entries/:entryId
router.post('/organizations/:organizationId/accounting/journal-entries/:entryId/reverse',async(req,res)=>{
 try {
  const org=getOrgId(req),branch=await getActiveBranchId(req,res,org);assertApprovalRole(res.locals.partyMembership?.role,'JOURNAL');
  const entry=await reverseManualJournal(org,branch,getEntryId(req),res.locals.partyUser.id,req.body);
  res.status(201).json(entry);
 }catch(e){const err=approvalFailure(e);res.status(err.statusCode||(['23514','23505'].includes(err.code)?409:503)).json({error:err.statusCode||err.code==='23514'?err.message:err.code==='23505'?'This journal already has a reversal.':'Reversal failed. No partial changes were saved.'});}
});
router.post('/organizations/:organizationId/accounting/journal-entries/:entryId/post',async(req,res)=>{
 try{const org=getOrgId(req),branch=await getActiveBranchId(req,res,org);assertApprovalRole(res.locals.partyMembership?.role,'JOURNAL');
  res.json(await postApprovalDocument(org,branch,'JOURNAL',getEntryId(req),res.locals.partyUser.id));
 }catch(e){const err=approvalFailure(e);res.status(err.statusCode||(['23514','23505'].includes(err.code)?409:503)).json({error:err.statusCode||err.code==='23514'?err.message:'Posting failed. No partial changes were saved.'});}
});
router.put('/organizations/:organizationId/accounting/journal-entries/:entryId',async(req,res)=>{
 try{const org=getOrgId(req),branch=await getActiveBranchId(req,res,org);assertApprovalRole(res.locals.partyMembership?.role,'JOURNAL');
  const lines=normalizeManualLines(req.body?.lines),date=new Date(req.body?.entryDate),postingDate=new Date(req.body?.postingDate||req.body?.entryDate);
  if(!Number.isFinite(date.getTime())||!Number.isFinite(postingDate.getTime())||!String(req.body?.description||'').trim())throw approvalError('Valid dates and description are required.');
  const result=await db.transaction(async tx=>{
   await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${org}),1)`);
   await setApprovalActor(tx,res.locals.partyUser.id);const doc=await lockApprovalDocument(tx,org,branch,'JOURNAL',getEntryId(req));
   if(doc.status!=='DRAFT')throw approvalError('Only draft manual journals can be edited.',409);
   if(doc.source_document_type==='MANUAL_JOURNAL_REVERSAL')throw approvalError('Reversal lines are copied from the original and cannot be edited.',409);
   await validateManualLineOwnership(org,branch,lines,tx);
   await tx.update(journalEntriesTable).set({entryDate:date,postingDate,description:String(req.body.description).slice(0,2000),referenceNumber:req.body.referenceNumber||null,totalDebit:manualJournalTotal(lines,'debit'),totalCredit:manualJournalTotal(lines,'credit'),updatedAt:new Date()}).where(eq(journalEntriesTable.id,getEntryId(req)));
   await tx.delete(journalEntryLinesTable).where(eq(journalEntryLinesTable.journalEntryId,getEntryId(req)));
   await tx.insert(journalEntryLinesTable).values(lines.map((line,index)=>({...line,journalEntryId:getEntryId(req),sortOrder:index})));
   return {id:doc.id,status:'DRAFT'};
  });res.json(result);
 }catch(e){const err=approvalFailure(e);res.status(err.statusCode||(['23514','23505'].includes(err.code)?409:503)).json({error:err.statusCode||err.code==='23514'?err.message:'Draft could not be saved. No partial changes were saved.'});}
});
router.get("/organizations/:organizationId/accounting/journal-entries/:entryId", async (req, res) => {
  try {
    const orgId = getOrgId(req);
    const entryId = getEntryId(req);
    const branchId = await getActiveBranchId(req, res, orgId);

    const entries = await db
      .select()
      .from(journalEntriesTable)
      .where(and(...journalWhere(orgId, entryId, branchId)))
      .limit(1);

    if (entries.length === 0) {
      res.status(404).json({ error: "Journal entry not found" });
      return;
    }

    const entry = entries[0];
    const lines = await db
      .select({
        id: journalEntryLinesTable.id,
        journalEntryId: journalEntryLinesTable.journalEntryId,
        accountId: journalEntryLinesTable.accountId,
        accountCode: accountsTable.code,
        accountName: accountsTable.nameEnglish,
        partyId: journalEntryLinesTable.partyId,
        statementCurrency: journalEntryLinesTable.statementCurrency,
        description: journalEntryLinesTable.description,
        debit: journalEntryLinesTable.debit,
        credit: journalEntryLinesTable.credit,
        sortOrder: journalEntryLinesTable.sortOrder,
      })
      .from(journalEntryLinesTable)
      .leftJoin(accountsTable, eq(journalEntryLinesTable.accountId, accountsTable.id))
      .where(eq(journalEntryLinesTable.journalEntryId, entry.id))
      .orderBy(journalEntryLinesTable.sortOrder);

    const [reversal] = await db.select({id:journalEntriesTable.id,entryNumber:journalEntriesTable.entryNumber,status:journalEntriesTable.status})
      .from(journalEntriesTable).where(and(eq(journalEntriesTable.organizationId,orgId),
        eq(journalEntriesTable.sourceDocumentType,'MANUAL_JOURNAL_REVERSAL'),eq(journalEntriesTable.sourceDocumentId,entry.id),
        ...(branchId?[eq(journalEntriesTable.branchId,branchId)]:[]))).limit(1);
    const responseObj = {
      reversal: reversal || null,
      id: entry.id,
      organizationId: entry.organizationId,
      entryNumber: entry.entryNumber,
      entryDate: entry.entryDate.toISOString(),
      postingDate: entry.postingDate.toISOString(),
      referenceNumber: entry.referenceNumber,
      sourceDocumentType: entry.sourceDocumentType,
      sourceDocumentId: entry.sourceDocumentId,
      description: entry.description,
      descriptionAr: entry.descriptionAr,
      status: entry.status,
      totalDebit: entry.totalDebit,
      totalCredit: entry.totalCredit,
      lines,
      createdAt: entry.createdAt.toISOString(),
      updatedAt: entry.updatedAt.toISOString(),
    };

    res.json(responseObj);
    return;
  } catch (error: any) { error=periodFailure(error);
    console.error("Error getting journal entry:", error);
    res.status(500).json({ error: error.message || "Failed to get journal entry" });
    return;
  }
});

// ==========================================
// TRIAL BALANCE ROUTE
// ==========================================

// GET /organizations/:organizationId/accounting/trial-balance
router.get("/organizations/:organizationId/accounting/trial-balance", financialReportHandler('trial-balance'));

// ==========================================
// CUSTOM ACCOUNT SUBTYPES
// ==========================================
let subtypesTableReady = false;
async function ensureSubtypesTable() {
  if (subtypesTableReady) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS custom_account_subtypes (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      account_type TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (organization_id, account_type, name)
    )
  `);
  subtypesTableReady = true;
}

router.get("/organizations/:organizationId/accounting/subtypes", async (req, res) => {
  try {
    await ensureSubtypesTable();
    const orgId = getOrgId(req);
    const result = await db.execute(sql`
      SELECT id, account_type AS "accountType", name, created_at AS "createdAt"
      FROM custom_account_subtypes
      WHERE organization_id = ${orgId}::uuid
      ORDER BY name ASC
    `);
    return res.json(result.rows);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load custom subtypes" });
  }
});

router.post("/organizations/:organizationId/accounting/subtypes", async (req, res) => {
  try {
    await ensureSubtypesTable();
    const orgId = getOrgId(req);
    const accountType = String(req.body?.accountType || "").toUpperCase();
    const name = String(req.body?.name || "").trim();
    if (!["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"].includes(accountType)) {
      return res.status(400).json({ error: "Invalid account type" });
    }
    if (!name || name.length > 80) {
      return res.status(400).json({ error: "Subtype name is required (max 80 chars)" });
    }
    const result = await db.execute(sql`
      INSERT INTO custom_account_subtypes (organization_id, account_type, name)
      VALUES (${orgId}::uuid, ${accountType}, ${name})
      ON CONFLICT (organization_id, account_type, name) DO UPDATE SET name = EXCLUDED.name
      RETURNING id, account_type AS "accountType", name, created_at AS "createdAt"
    `);
    return res.status(201).json(result.rows[0]);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to create custom subtype" });
  }
});

router.patch("/organizations/:organizationId/accounting/subtypes/:id", async (req, res) => {
  try {
    await ensureSubtypesTable();
    const orgId = getOrgId(req);
    const id = String(req.params.id);
    const name = String(req.body?.name || "").trim();
    if (!name || name.length > 80) {
      return res.status(400).json({ error: "Subtype name is required (max 80 chars)" });
    }
    const result = await db.execute(sql`
      UPDATE custom_account_subtypes SET name = ${name}
      WHERE organization_id = ${orgId}::uuid AND id = ${id}::uuid
      RETURNING id, account_type AS "accountType", name, created_at AS "createdAt"
    `);
    if (!result.rows.length) return res.status(404).json({ error: "Custom subtype not found" });
    return res.json(result.rows[0]);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update custom subtype" });
  }
});

router.delete("/organizations/:organizationId/accounting/subtypes/:id", async (req, res) => {
  try {
    await ensureSubtypesTable();
    const orgId = getOrgId(req);
    const id = String(req.params.id);
    const result = await db.execute(sql`
      DELETE FROM custom_account_subtypes
      WHERE organization_id = ${orgId}::uuid AND id = ${id}::uuid
      RETURNING id
    `);
    if (!result.rows.length) return res.status(404).json({ error: "Custom subtype not found" });
    return res.status(204).send();
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to delete custom subtype" });
  }
});

export default router;
