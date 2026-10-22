import { Router, type IRouter } from "express";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { accountsTable, bankAccountsTable, db, journalEntriesTable, journalEntryLinesTable } from "@workspace/db";
import { requireAuthentication } from "../middlewares/auth";
import { requireModule } from "../middlewares/moduleEntitlement";
import { getActiveBranchId } from "../lib/branchScope";
import { writeAuditLog } from "../lib/audit";
import {matchingCents,matchingText} from '../lib/bankMatchingAmounts';

const router: IRouter = Router();
router.use(requireAuthentication);
router.use('/organizations/:organizationId', (req,res,next)=>requireModule(['GET','HEAD'].includes(req.method) && req.path.toLowerCase().replace(/\/+$/, '')==='/banking/accounts' ? 'sales' : 'banking', ['/banking'])(req,res,next));
router.use('/organizations/:organizationId/banking',(req,res,next)=>{
 if(!['GET','HEAD'].includes(req.method)&&!['owner','admin','accountant'].includes(String(res.locals.partyMembership?.role).toLowerCase()))return void res.status(403).json({error:'Accounting write access is required.'});next();
});

const getOrgId = (req: any) => String(req.params.organizationId);
const bankAccountTypes = new Set(["CASH", "BANK"]);

async function findOrCreateLedgerAccount(organizationId: string, accountCode: string, name: string, accountType: string) {
  const [existing] = await db
    .select()
    .from(accountsTable)
    .where(and(eq(accountsTable.organizationId, organizationId), eq(accountsTable.code, accountCode)))
    .limit(1);
  if (existing) return existing;

  const [created] = await db.insert(accountsTable).values({
    organizationId,
    code: accountCode,
    nameEnglish: name,
    nameArabic: name,
    type: "ASSET",
    subtype: accountType === "CASH" ? "CURRENT_ASSET" : "BANK",
    isSystemAccount: false,
    isControlAccount: false,
    status: "ACTIVE",
  }).returning();
  return created;
}

async function ensureDefaultBankAccounts(organizationId: string) {
  const existing = await db.select().from(bankAccountsTable).where(eq(bankAccountsTable.organizationId, organizationId)).limit(1);
  if (existing.length) return;
  const defaults = [
    { accountCode: "10100", name: "Cash on Hand", accountType: "CASH" },
    { accountCode: "10200", name: "Bank Accounts", accountType: "BANK" },
  ];
  for (const item of defaults) {
    const ledger = await findOrCreateLedgerAccount(organizationId, item.accountCode, item.name, item.accountType);
    await db.insert(bankAccountsTable).values({
      organizationId,
      accountId: ledger.id,
      accountCode: item.accountCode,
      name: item.name,
      accountType: item.accountType,
      status: "ACTIVE",
    }).onConflictDoNothing();
  }
}

async function bankAccountRows(organizationId: string, branchId: string | null) {
  await ensureDefaultBankAccounts(organizationId);
  const rows = await db
    .select({ bank: bankAccountsTable, account: accountsTable })
    .from(bankAccountsTable)
    .innerJoin(accountsTable, eq(bankAccountsTable.accountId, accountsTable.id))
    .where(and(eq(bankAccountsTable.organizationId, organizationId), ...(branchId ? [sql`(${bankAccountsTable.branchId}=${branchId} or ${bankAccountsTable.branchId} is null)`] : [])))
    .orderBy(bankAccountsTable.accountCode);

  const accountIds = rows.map((row) => row.bank.accountId);
  const lines = accountIds.length
    ? await db
      .select({ accountId: journalEntryLinesTable.accountId, balance: sql<string>`coalesce(sum(${journalEntryLinesTable.debit}-${journalEntryLinesTable.credit}),0)::text` })
      .from(journalEntryLinesTable)
      .innerJoin(journalEntriesTable, eq(journalEntryLinesTable.journalEntryId, journalEntriesTable.id))
      .where(and(eq(journalEntriesTable.organizationId, organizationId), eq(journalEntriesTable.status, "POSTED"), inArray(journalEntryLinesTable.accountId, accountIds), ...(branchId ? [eq(journalEntriesTable.branchId, branchId)] : [])))
      .groupBy(journalEntryLinesTable.accountId)
    : [];

  const balances = new Map<string, string>();
  for (const line of lines) balances.set(line.accountId, line.balance);
  return rows.map(({ bank, account }) => ({ ...bank, ledgerAccount: account, balance: matchingText(matchingCents(balances.get(bank.accountId) || '0')) }));
}

router.get("/organizations/:organizationId/banking/accounts", async (req, res) => {
  const organizationId = getOrgId(req);
  const branchId = await getActiveBranchId(req, res, organizationId);
  const rows = await bankAccountRows(organizationId, branchId);
  res.json({ accounts: rows });
});

router.post("/organizations/:organizationId/banking/accounts", async (req, res) => {
  const organizationId = getOrgId(req);
  const branchId = await getActiveBranchId(req, res, organizationId);
  const accountCode = String(req.body?.accountCode || "").trim();
  const name = String(req.body?.name || "").trim();
  const accountType = String(req.body?.accountType || "BANK").trim().toUpperCase();
  if (!/^\d{3,20}$/.test(accountCode)) return res.status(400).json({ error: "Account code must be numeric and 3-20 digits." });
  if (!name) return res.status(400).json({ error: "Bank account name is required." });
  if (!bankAccountTypes.has(accountType)) return res.status(400).json({ error: "Account type must be CASH or BANK." });
  const currency=String(req.body?.currency||'SAR').toUpperCase();
  if(!['SAR','USD','EUR','GBP','AED'].includes(currency))return res.status(400).json({error:'Select a supported bank currency.'});

  const ledger = await findOrCreateLedgerAccount(organizationId, accountCode, name, accountType);
  if(ledger.type!=='ASSET'||ledger.isControlAccount||ledger.status!=='ACTIVE')return res.status(400).json({error:'Bank mapping requires an active non-control asset account.'});
  const [created] = await db.insert(bankAccountsTable).values({
    organizationId,
    branchId,
    accountId: ledger.id,
    accountCode,
    name,
    bankName: req.body?.bankName || null,
    iban: req.body?.iban || null,
    accountNumber: req.body?.accountNumber || null,
    accountType,
    currency,
    status: "ACTIVE",
  }).returning();
  await writeAuditLog({ organizationId, userId: res.locals?.partyUser?.id || "system", action: "bank_account.created", entityType: "bank_account", entityId: created.id, newValues: created, req });
  return res.status(201).json(created);
});

router.patch("/organizations/:organizationId/banking/accounts/:bankAccountId", async (req, res) => {
  const organizationId = getOrgId(req);
  const bankAccountId = String(req.params.bankAccountId);
  const branchId=await getActiveBranchId(req,res,organizationId);
  const [existing] = await db.select().from(bankAccountsTable).where(and(eq(bankAccountsTable.organizationId, organizationId), eq(bankAccountsTable.id, bankAccountId),...(branchId?[sql`(${bankAccountsTable.branchId}=${branchId} or ${bankAccountsTable.branchId} is null)`]:[]))).limit(1);
  if (!existing) return res.status(404).json({ error: "Bank account not found." });
  const updates: any = { updatedAt: new Date() };
  if(req.body?.currency!==undefined){const currency=String(req.body.currency).toUpperCase();if(!['SAR','USD','EUR','GBP','AED'].includes(currency))return res.status(400).json({error:'Select a supported bank currency.'});
   if(currency!==existing.currency){const activity=await db.execute(sql`select 1 from bank_import_batches where bank_account_id=${bankAccountId} union all select 1 from journal_entry_lines l join journal_entries j on j.id=l.journal_entry_id where l.account_id=${existing.accountId} and j.status='POSTED' limit 1`);
    if(activity.rows.length)return res.status(409).json({error:'Bank currency cannot change after financial activity.'});}updates.currency=currency;
  }
  for (const key of ["name", "bankName", "iban", "accountNumber", "status"] as const) {
    if (req.body?.[key] !== undefined) updates[key] = req.body[key] || null;
  }
  if (req.body?.accountType !== undefined) {
    const accountType = String(req.body.accountType).toUpperCase();
    if (!bankAccountTypes.has(accountType)) return res.status(400).json({ error: "Account type must be CASH or BANK." });
    updates.accountType = accountType;
  }
  const [updated] = await db.update(bankAccountsTable).set(updates).where(and(eq(bankAccountsTable.organizationId, organizationId), eq(bankAccountsTable.id, bankAccountId))).returning();
  await writeAuditLog({ organizationId, userId: res.locals?.partyUser?.id || "system", action: "bank_account.updated", entityType: "bank_account", entityId: bankAccountId, previousValues: existing, newValues: updated, req });
  return res.json(updated);
});

router.delete("/organizations/:organizationId/banking/accounts/:bankAccountId", async (req, res) => {
  const organizationId = getOrgId(req);
  const bankAccountId = String(req.params.bankAccountId);
  const branchId=await getActiveBranchId(req,res,organizationId);
  const [existing] = await db.select().from(bankAccountsTable).where(and(eq(bankAccountsTable.organizationId, organizationId), eq(bankAccountsTable.id, bankAccountId),...(branchId?[sql`(${bankAccountsTable.branchId}=${branchId} or ${bankAccountsTable.branchId} is null)`]:[]))).limit(1);
  if (!existing) return res.status(404).json({ error: "Bank account not found." });
  await db.update(bankAccountsTable).set({ status: "INACTIVE", updatedAt: new Date() }).where(and(eq(bankAccountsTable.organizationId, organizationId), eq(bankAccountsTable.id, bankAccountId)));
  await writeAuditLog({ organizationId, userId: res.locals?.partyUser?.id || "system", action: "bank_account.deactivated", entityType: "bank_account", entityId: bankAccountId, previousValues: existing, req });
  return res.status(204).send();
});

router.get("/organizations/:organizationId/banking/reconciliation", async (req, res) => {
  const organizationId = getOrgId(req);
  const branchId = await getActiveBranchId(req, res, organizationId);
  await ensureDefaultBankAccounts(organizationId);
  const page = Math.max(1, Number(req.query.page || 1));
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize || 25)));
  const filter = String(req.query.filter || "all").toLowerCase();
  const accountCode = String(req.query.accountCode || "10200");
  const bankAccountId = req.query.bankAccountId ? String(req.query.bankAccountId) : "";

  const bankConditions: any[] = [eq(bankAccountsTable.organizationId, organizationId)];
  if (bankAccountId) bankConditions.push(eq(bankAccountsTable.id, bankAccountId));
  else bankConditions.push(eq(bankAccountsTable.accountCode, accountCode));
  const [bankAccount] = await db.select().from(bankAccountsTable).where(and(...bankConditions)).limit(1);
  if (!bankAccount) return res.status(404).json({ error: "Bank account was not found." });

  const movementConditions: any[] = [
    eq(journalEntriesTable.organizationId, organizationId),
    eq(journalEntriesTable.status, "POSTED"),
    eq(journalEntryLinesTable.accountId, bankAccount.accountId),
  ];
  if (branchId) movementConditions.push(eq(journalEntriesTable.branchId, branchId));
  if (filter === "reconciled") movementConditions.push(sql`${journalEntryLinesTable.reconciledAt} is not null`);
  if (filter === "unreconciled") movementConditions.push(sql`${journalEntryLinesTable.reconciledAt} is null`);

  const [summaryRow] = await db
    .select({
      ledgerBalance: sql<string>`coalesce(sum(${journalEntryLinesTable.debit} - ${journalEntryLinesTable.credit}), '0.00')`,
      reconciledBalance: sql<string>`coalesce(sum(case when ${journalEntryLinesTable.reconciledAt} is not null then ${journalEntryLinesTable.debit} - ${journalEntryLinesTable.credit} else coalesce((select sum(a.amount) from bank_matching_allocations a where a.line_id=${journalEntryLinesTable.id} and a.active),0) end), '0.00')`,
      movementCount: sql<string>`count(*)`,
    })
    .from(journalEntryLinesTable)
    .innerJoin(journalEntriesTable, eq(journalEntryLinesTable.journalEntryId, journalEntriesTable.id))
    .where(and(
      eq(journalEntriesTable.organizationId, organizationId),
      ...(branchId ? [eq(journalEntriesTable.branchId, branchId)] : []),
      eq(journalEntriesTable.status, "POSTED"),
      eq(journalEntryLinesTable.accountId, bankAccount.accountId),
    ));

  const [countRow] = await db
    .select({ total: sql<string>`count(*)` })
    .from(journalEntryLinesTable)
    .innerJoin(journalEntriesTable, eq(journalEntryLinesTable.journalEntryId, journalEntriesTable.id))
    .where(and(...movementConditions));

  const movements = await db
    .select({
      id: journalEntryLinesTable.id,
      journalEntryId: journalEntryLinesTable.journalEntryId,
      date: journalEntriesTable.entryDate,
      reference: journalEntriesTable.referenceNumber,
      source: journalEntriesTable.sourceDocumentType,
      description: journalEntryLinesTable.description,
      debit: journalEntryLinesTable.debit,
      credit: journalEntryLinesTable.credit,
      reconciledAt: journalEntryLinesTable.reconciledAt,
      reconciledByUserId: journalEntryLinesTable.reconciledByUserId,
      reconciliationNote: journalEntryLinesTable.reconciliationNote,
    })
    .from(journalEntryLinesTable)
    .innerJoin(journalEntriesTable, eq(journalEntryLinesTable.journalEntryId, journalEntriesTable.id))
    .where(and(...movementConditions))
    .orderBy(desc(journalEntriesTable.entryDate), desc(journalEntryLinesTable.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const ledgerBalance = matchingCents(summaryRow?.ledgerBalance || '0');
  const reconciledBalance = matchingCents(summaryRow?.reconciledBalance || '0');
  return res.json({
    account: bankAccount,
    summary: {
      ledgerBalance: matchingText(ledgerBalance),
      reconciledBalance: matchingText(reconciledBalance),
      unreconciledDifference: matchingText(ledgerBalance - reconciledBalance),
      movementCount: Number(summaryRow?.movementCount || 0),
      filteredCount: Number(countRow?.total || 0),
    },
    pagination: { page, pageSize, total: Number(countRow?.total || 0) },
    movements,
  });
});

router.patch("/organizations/:organizationId/banking/reconciliation/:lineId", async (req, res) => {
  try {
    const organizationId = getOrgId(req), lineId = String(req.params.lineId);
    if (!['owner','admin','accountant'].includes(String(res.locals.partyMembership?.role).toLowerCase())) return void res.status(403).json({ error: 'Accounting write access is required.' });
    if (typeof req.body?.reconciled !== 'boolean') return void res.status(400).json({ error: 'reconciled must be a boolean.' });
    const branchId = await getActiveBranchId(req, res, organizationId);
    const reconciled = req.body.reconciled, note = req.body?.note ? String(req.body.note).trim().slice(0,1000) : null;
    const updated = await db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${organizationId}),1)`);
      const lines = await tx.execute(sql`select l.id from journal_entry_lines l join journal_entries j on j.id=l.journal_entry_id
        join bank_accounts b on b.account_id=l.account_id and b.organization_id=j.organization_id
        where l.id=${lineId} and j.organization_id=${organizationId} and j.status='POSTED'
        ${branchId ? sql`and j.branch_id=${branchId}` : sql``} for update of l`);
      if (!lines.rows.length) throw Object.assign(new Error('Posted bank movement not found in this organization/branch.'),{statusCode:404});
      const linked = await tx.execute(sql`select id from bank_statement_transactions where matched_line_id=${lineId}`);
      if (linked.rows.length) throw Object.assign(new Error('This line is matched to a bank statement. Use the statement unmatch action.'),{statusCode:409});
      const allocated=await tx.execute(sql`select id from bank_matching_allocations where line_id=${lineId} and active limit 1`);
      if(allocated.rows.length)throw Object.assign(new Error('This movement has reviewed allocations. Unmatch its matching groups instead.'),{statusCode:409});
      const feePair=await tx.execute(sql`select 1 from journal_entry_lines l join journal_entries j on j.id=l.journal_entry_id where l.id=${lineId} and j.source_document_type in ('BANK_MATCH_FEE','BANK_MATCH_FEE_REVERSAL')`);
      if(feePair.rows.length)throw Object.assign(new Error('Matching fee journals must be managed through their matching group.'),{statusCode:409});
      const reversedPair=await tx.execute(sql`select r.id from bank_adjustment_reversals r join journal_entry_lines l on l.id=${lineId}
        where l.journal_entry_id=r.original_journal_id or l.journal_entry_id=r.reversal_journal_id limit 1`);
      if(reversedPair.rows.length)throw Object.assign(new Error('Reversed adjustment offset pairs cannot be manually detached.'),{statusCode:409});
      const [result] = await tx.update(journalEntryLinesTable).set({
        reconciledAt: reconciled ? new Date() : null,
        reconciledByUserId: reconciled ? String(res.locals.partyUser?.id || 'system') : null,
        reconciliationNote: reconciled ? note : null,
      }).where(eq(journalEntryLinesTable.id,lineId)).returning();
      return result;
    });
    await writeAuditLog({ organizationId, userId: res.locals.partyUser?.id || 'system', action: reconciled ? 'bank_movement.reconciled' : 'bank_movement.unreconciled', entityType:'journal_entry_line',entityId:lineId,newValues:updated,req });
    res.json(updated);
  } catch (error) {
    const failure=error as {statusCode?:number;message?:string};
    res.status(failure.statusCode || 503).json({error:failure.statusCode ? failure.message : 'Reconciliation could not be updated. Please retry.'});
  }
});

export default router;
