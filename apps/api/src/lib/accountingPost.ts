import { and, eq, sql, inArray } from "drizzle-orm";
import {accountingError} from "./accountingMoney";
import {
  db as rootDb,
  accountsTable,
  accountingSequenceCountersTable,
  journalEntriesTable,
  journalEntryLinesTable,
} from "@workspace/db";

export type JournalLineInput = {
  accountCode?: string;
  accountId?: string | null;
  description?: string;
  debit?: number | string;
  credit?: number | string;
};

export function buildPurchaseBillDebitLines(
  items: Array<{ accountId?: string | null; lineTotal?: string | number; taxAmount?: string | number; description?: string }>,
  fallbackSubtotal: string | number
): JournalLineInput[] {
  const targetCents = exactCents(fallbackSubtotal);
  if (!items || !items.length || targetCents <= 0n) {
    return [{ accountCode: "50500", debit: centsText(targetCents), description: "Purchases / expense" }];
  }
  const grouped = new Map<string, { accountId: string | null; cents: bigint; desc: string }>();
  let sumCents = 0n;
  for (const it of items) {
    const net = Math.max(0, Math.round((Number(it.lineTotal || 0) - Number(it.taxAmount || 0)) * 100));
    const c = BigInt(net);
    if (c <= 0n) continue;
    const key = it.accountId || "__DEFAULT__";
    const prev = grouped.get(key);
    if (prev) {
      prev.cents += c;
    } else {
      grouped.set(key, {
        accountId: it.accountId || null,
        cents: c,
        desc: it.description || "Purchases / expense",
      });
    }
    sumCents += c;
  }
  if (!grouped.size) {
    return [{ accountCode: "50500", debit: centsText(targetCents), description: "Purchases / expense" }];
  }
  const entries = [...grouped.values()];
  const diff = targetCents - sumCents;
  if (diff !== 0n && entries[0].cents + diff > 0n) {
    entries[0].cents += diff;
  }
  return entries.map((e) =>
    e.accountId
      ? { accountId: e.accountId, debit: centsText(e.cents), description: e.desc }
      : { accountCode: "50500", debit: centsText(e.cents), description: e.desc }
  );
}

const DEFAULT_ACCOUNTS: Record<string, { nameEnglish: string; nameArabic: string; type: string; subtype: string; isSystemAccount?: boolean; isControlAccount?: boolean }> = {
  "10100": { nameEnglish: "Cash on Hand", nameArabic: "Cash on Hand", type: "ASSET", subtype: "CURRENT_ASSET", isSystemAccount: true },
  "10200": { nameEnglish: "Bank Accounts", nameArabic: "Bank Accounts", type: "ASSET", subtype: "CURRENT_ASSET", isSystemAccount: true },
  "10300": { nameEnglish: "Accounts Receivable", nameArabic: "Accounts Receivable", type: "ASSET", subtype: "CURRENT_ASSET", isSystemAccount: true, isControlAccount: true },
  "10400": { nameEnglish: "Input VAT Recoverable", nameArabic: "Input VAT Recoverable", type: "ASSET", subtype: "CURRENT_ASSET", isSystemAccount: true },
  "20100": { nameEnglish: "Accounts Payable", nameArabic: "Accounts Payable", type: "LIABILITY", subtype: "CURRENT_LIABILITY", isSystemAccount: true, isControlAccount: true },
  "20200": { nameEnglish: "Output VAT Payable", nameArabic: "Output VAT Payable", type: "LIABILITY", subtype: "CURRENT_LIABILITY", isSystemAccount: true },
  "40100": { nameEnglish: "Sales Revenue", nameArabic: "Sales Revenue", type: "REVENUE", subtype: "OPERATING_REVENUE", isSystemAccount: true },
  "50500": { nameEnglish: "General & Admin Expenses", nameArabic: "General & Admin Expenses", type: "EXPENSE", subtype: "OTHER_EXPENSE" },
};

type AccountingExecutor = Pick<typeof rootDb, 'select' | 'insert' | 'update' | 'delete' | 'execute'>;

function exactCents(value:number|string|undefined){
  const text=String(value??0);
  if(!/^\d{1,16}(\.\d{1,2})?$/.test(text))throw new Error('Posting amounts must be non-negative exact decimals with at most two places.');
  const [whole,fraction='']=text.split('.');return BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
}
function centsText(value:bigint){return `${value/100n}.${String(value%100n).padStart(2,'0')}`;}

async function nextJournalNumber(organizationId: string, db: AccountingExecutor) {
  const existing = await db.select().from(accountingSequenceCountersTable).where(eq(accountingSequenceCountersTable.organizationId, organizationId)).limit(1);
  const nextSeq = existing.length ? existing[0].lastSequence + 1 : 1;
  if (existing.length) {
    await db.update(accountingSequenceCountersTable).set({ lastSequence: nextSeq }).where(eq(accountingSequenceCountersTable.organizationId, organizationId));
  } else {
    await db.insert(accountingSequenceCountersTable).values({ organizationId, lastSequence: nextSeq });
  }
  return `JV-${String(nextSeq).padStart(5, "0")}`;
}

async function getAccountId(organizationId: string, code: string, db: AccountingExecutor) {
  const found = await db.select().from(accountsTable).where(and(eq(accountsTable.organizationId, organizationId), eq(accountsTable.code, code))).limit(1);
  if (found[0]) return found[0].id;
  const fallback = DEFAULT_ACCOUNTS[code];
  if (!fallback) throw accountingError("Account does not exist. Create and review the account before posting.");
  const [created] = await db.insert(accountsTable).values({
    organizationId,
    code,
    nameEnglish: fallback.nameEnglish,
    nameArabic: fallback.nameArabic,
    type: fallback.type,
    subtype: fallback.subtype,
    isSystemAccount: fallback.isSystemAccount || false,
    isControlAccount: fallback.isControlAccount || false,
    status: "ACTIVE",
  }).returning();
  return created.id;
}

export async function postJournalEntry(input: {
  organizationId: string;
  branchId?: string | null;
  sourceDocumentType: string;
  sourceDocumentId: string;
  referenceNumber?: string | null;
  description: string;
  entryDate?: Date;
  lines: JournalLineInput[];
  replaceExisting?: boolean;
  idempotent?: boolean;
  statementCurrency?: string;
  partyId?: string | null;
  actorId?: string;
}, db: AccountingExecutor = rootDb): Promise<typeof journalEntriesTable.$inferSelect> {
  if (db === rootDb) return rootDb.transaction((tx) => postJournalEntry(input, tx));
  await db.execute(sql`select pg_advisory_xact_lock(hashtext(${input.organizationId}), 1)`);
  if (input.idempotent) {
    const [existing] = await db.select().from(journalEntriesTable).where(and(
      eq(journalEntriesTable.organizationId, input.organizationId),
      eq(journalEntriesTable.sourceDocumentType, input.sourceDocumentType),
      eq(journalEntriesTable.sourceDocumentId, input.sourceDocumentId),
    )).limit(1);
    if (existing) {
      if(existing.status!=='POSTED')throw accountingError('An existing source journal is not posted. An accountant must investigate.',409);
      return existing;
    }
  }
  const lines = input.lines
    .map((line) => ({ ...line, debit: exactCents(line.debit), credit: exactCents(line.credit) }))
    .filter((line) => line.debit > 0n || line.credit > 0n);
  const totalDebit = lines.reduce((sum, line) => sum + line.debit, 0n);
  const totalCredit = lines.reduce((sum, line) => sum + line.credit, 0n);
  if (lines.length < 2 || totalDebit !== totalCredit || lines.some(line=>line.debit>0n&&line.credit>0n)) {
    throw new Error("Journal entry must be balanced");
  }

  if (input.replaceExisting) throw accountingError('Posted journals cannot be replaced. Use an immutable opposite journal.',409);
  if(input.statementCurrency && input.statementCurrency!=='SAR') throw accountingError('Foreign-currency postings require exchange-rate accounting and are not enabled.',409);
  if(!Number.isFinite((input.entryDate||new Date()).getTime())) throw accountingError('Posting date is invalid.');
  if(input.lines.length>200) throw accountingError('A journal supports at most 200 lines.');
  if(input.partyId) {
    const role=['PURCHASE_BILL','SUPPLIER_PAYMENT'].includes(input.sourceDocumentType)?'supplier':'customer';
    const party=await db.execute(sql`select p.id from business_parties p join party_roles r on r.party_id=p.id and r.organization_id=p.organization_id
      where p.organization_id=${input.organizationId}::uuid and p.id=${input.partyId}::uuid and lower(p.status)='active' and lower(r.role)=${role}
      and (p.branch_id is null or p.branch_id=${input.branchId||null}::uuid)`);
    if(!party.rows.length) throw accountingError('Posting requires an active party with the correct role in this organization/branch.');
  }

  const entryNumber = await nextJournalNumber(input.organizationId, db);
  const entryDate = input.entryDate || new Date();
  const [entry] = await db.insert(journalEntriesTable).values({
    organizationId: input.organizationId,
    branchId: input.branchId || null,
    createdByUserId: input.actorId || null,
    entryNumber,
    entryDate,
    postingDate: entryDate,
    referenceNumber: input.referenceNumber || null,
    sourceDocumentType: input.sourceDocumentType,
    sourceDocumentId: input.sourceDocumentId,
    description: input.description,
    status: "POSTED",
    totalDebit: centsText(totalDebit),
    totalCredit: centsText(totalCredit),
  }).returning();

  const codes=[...new Set(lines.map(line=>line.accountCode).filter((c): c is string => Boolean(c)))];
  const explicitIds=[...new Set(lines.map(line=>line.accountId).filter((id): id is string => Boolean(id)))];
  const accounts=codes.length?await db.select().from(accountsTable).where(and(eq(accountsTable.organizationId,input.organizationId),inArray(accountsTable.code,codes))):[];
  const explicitAccounts=explicitIds.length?await db.select().from(accountsTable).where(and(eq(accountsTable.organizationId,input.organizationId),inArray(accountsTable.id,explicitIds))):[];
  const accountIds=new Map(accounts.map(account=>[account.code,account.id]));
  const explicitAccountMap=new Map(explicitAccounts.map(account=>[account.id,account]));
  for(const code of codes.filter(code=>!accountIds.has(code)))accountIds.set(code,await getAccountId(input.organizationId,code,db));
  for(const account of [...accounts,...explicitAccounts]) {
    if(account.status!=='ACTIVE') throw accountingError('An account used for posting is inactive.');
    const expected=DEFAULT_ACCOUNTS[account.code]?.type;
    if(expected && account.type!==expected) throw accountingError('A control account has an incorrect account type.');
  }
  for(const id of explicitIds) {
    if(!explicitAccountMap.has(id)) throw accountingError('Selected GL account was not found in this organization.');
  }
  const entryLines = [];
  for (const [index, line] of lines.entries()) {
    const resolvedAccountId = line.accountId || (line.accountCode ? accountIds.get(line.accountCode)! : '');
    const resolvedCode = line.accountCode || (line.accountId ? explicitAccountMap.get(line.accountId)?.code || '' : '');
    entryLines.push({ journalEntryId: entry.id,
      statementCurrency: input.statementCurrency || 'SAR',
      partyId: ['10300','20100'].includes(resolvedCode) ? input.partyId || null : null,
      accountId: resolvedAccountId,
      description: line.description || input.description, debit: centsText(line.debit),
      credit: centsText(line.credit), sortOrder: index });
  }
  await db.insert(journalEntryLinesTable).values(entryLines);

  return entry;
}

export async function getPostedAmountText(organizationId: string, sourceDocumentType: string, sourceDocumentId: string, accountCode: string, side: "debit" | "credit") {
  const db = rootDb;
  const [row] = await db.select({ total: sql<string>`coalesce(sum(${side === "debit" ? journalEntryLinesTable.debit : journalEntryLinesTable.credit}), '0.00')` })
    .from(journalEntryLinesTable)
    .innerJoin(journalEntriesTable, eq(journalEntryLinesTable.journalEntryId, journalEntriesTable.id))
    .innerJoin(accountsTable, eq(journalEntryLinesTable.accountId, accountsTable.id))
    .where(and(
      eq(journalEntriesTable.organizationId, organizationId),
      eq(journalEntriesTable.sourceDocumentType, sourceDocumentType),
      eq(journalEntriesTable.sourceDocumentId, sourceDocumentId),
      eq(accountsTable.organizationId, organizationId),
      eq(accountsTable.code, accountCode),
      eq(journalEntriesTable.status, 'POSTED'),
    ));
  return String(row?.total || '0.00');
}

export async function getPostedAmount(...args: Parameters<typeof getPostedAmountText>) {
  return Number(await getPostedAmountText(...args));
}
