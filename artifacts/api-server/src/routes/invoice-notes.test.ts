import express from 'express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { db, organizationsTable, businessPartiesTable, invoicesTable, invoiceItemsTable,
  journalEntriesTable, journalEntryLinesTable, accountsTable, quotationsTable, quotationItemsTable, purchaseBillsTable } from '@workspace/db';

const isolated=vi.hoisted(()=>({pool:null as any,schema:'notes_integrity_qa_'+Date.now().toString(16)}));
vi.mock('@workspace/db',async original=>{
 const actual=await original<any>();isolated.pool=actual.pool;
 const {drizzle}=await import('drizzle-orm/node-postgres');const schema=await import('@workspace/db/schema');
 const scoped=new actual.pool.constructor();
 const connect=async()=>{const c=await actual.pool.connect();await c.query(`set search_path to ${isolated.schema},public`);return c;};
 scoped.connect=connect as any;scoped.query=(async(...args:any[])=>{const c=await connect();try{return await c.query(...args);}finally{c.release();}}) as any;
 return {...actual,db:drizzle(scoped as any,{schema})};
});
let qaClient:any;
vi.mock('../middlewares/auth', () => ({ requireAuthentication: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock('../middlewares/moduleEntitlement', () => ({ requireModule: () => (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock('../lib/branchScope', () => ({ getActiveBranchId: async () => null }));
vi.mock('../lib/audit', () => ({ writeAuditLog: async () => undefined }));

describe('Linked invoice notes (database integration)', () => {
  const app = express();
  let organizationId = '', otherOrgId = '', originalId = '', draftId = '', customerId = '';
  const endpoint = () => `/organizations/${organizationId}/invoices`;
  const noteBody = (noteType = 'CREDIT_NOTE', percentage = 50) => ({ noteType, percentage, reason: 'Returned services', idempotencyKey: randomUUID() });

  it('returns actual posted supplier payments in bill lists for live balance refresh', async () => {
    const [supplier]=await db.insert(businessPartiesTable).values({organizationId,displayName:'Payment balance supplier'}).returning();
    const [bill]=await db.insert(purchaseBillsTable).values({organizationId,supplierId:supplier.id,supplierName:supplier.displayName,billNumber:'PAYMENT-BALANCE-QA',billDate:new Date(),subtotal:'200.00',taxAmount:'30.00',totalAmount:'230.00',status:'RECEIVED'}).returning();
    const {postJournalEntry}=await import('../lib/accountingPost');
    await postJournalEntry({organizationId,sourceDocumentType:'SUPPLIER_PAYMENT',sourceDocumentId:bill.id,description:'Partial supplier payment QA',lines:[{accountCode:'20100',debit:'100.00'},{accountCode:'10200',credit:'100.00'}]});
    const url=`/organizations/${organizationId}/purchase-bills`;
    const partial=await request(app).get(url);
    expect(partial.status).toBe(200);
    expect(partial.body.items.find((b:any)=>b.id===bill.id).amountPaid).toBe('100.00');
    await postJournalEntry({organizationId,sourceDocumentType:'SUPPLIER_PAYMENT',sourceDocumentId:bill.id,description:'Remaining supplier payment QA',lines:[{accountCode:'20100',debit:'130.00'},{accountCode:'10200',credit:'130.00'}]});
    const paid=await request(app).get(url);
    const item=paid.body.items.find((b:any)=>b.id===bill.id);
    expect(item.amountPaid).toBe('230.00');
    expect(Number(item.totalAmount)-Number(item.amountPaid)).toBe(0);
  },60000);

  it('dashboard totals use posted ledger balances and ignore draft and future documents', async () => {
    const {postJournalEntry}=await import('../lib/accountingPost');
    const {loadDashboardAnalytics}=await import('../lib/dashboardAnalytics');
    await db.insert(accountsTable).values({organizationId,code:'30300',nameEnglish:'Opening equity',nameArabic:'Opening equity',type:'EQUITY',subtype:'CAPITAL',status:'ACTIVE'});
    const [invoice]=await db.insert(invoicesTable).values({organizationId,customerId,customerName:'Dashboard QA',invoiceNumber:'DASH-POSTED',invoiceType:'STANDARD',issueDate:new Date('2026-10-10T10:00:00Z'),status:'ISSUED',subtotal:'500.00',taxAmount:'75.00',totalAmount:'575.00'}).returning();
    await postJournalEntry({organizationId,description:'Dashboard ledger QA',sourceDocumentType:'INVOICE',sourceDocumentId:invoice.id,entryDate:invoice.issueDate,lines:[{accountCode:'10300',debit:'575.00'},{accountCode:'40100',credit:'500.00'},{accountCode:'20200',credit:'75.00'}]});
    await postJournalEntry({organizationId,description:'Dashboard ledger QA',sourceDocumentType:'CUSTOMER_PAYMENT',sourceDocumentId:invoice.id,entryDate:invoice.issueDate,lines:[{accountCode:'10200',debit:'375.00'},{accountCode:'10300',credit:'375.00'}]});
    await postJournalEntry({organizationId,description:'Dashboard ledger QA',sourceDocumentType:'MANUAL_JOURNAL',sourceDocumentId:randomUUID(),entryDate:new Date('2026-01-01'),lines:[{accountCode:'10300',debit:'1000.00'},{accountCode:'30300',credit:'1000.00'}]});
    await postJournalEntry({organizationId,description:'Dashboard ledger QA',sourceDocumentType:'EXPENSE',sourceDocumentId:randomUUID(),entryDate:invoice.issueDate,lines:[{accountCode:'50500',debit:'1300.00'},{accountCode:'10400',debit:'195.00'},{accountCode:'10200',credit:'1495.00'}]});
    const now=new Date('2026-10-10T12:00:00Z');
    const before=await loadDashboardAnalytics(organizationId,null,now);
    expect(before.totalRevenueYtd).toBe('500.00');
    expect(before.totalReceivables).toBe('1200.00');
    expect(before.netVatLiability).toBe('-120.00');
    expect(before.netProfitYtd).toBe('-800.00');
    expect(before.arAging[0].amount).toBe('200.00');
    expect(before.monthlyTrends.at(-1)?.revenue).toBe('500.00');
    await db.insert(invoicesTable).values({organizationId,customerId,customerName:'Dashboard draft QA',invoiceNumber:'DASH-DRAFT',invoiceType:'STANDARD',issueDate:invoice.issueDate,status:'DRAFT',subtotal:'9999.00',taxAmount:'1499.85',totalAmount:'11498.85'});
    await postJournalEntry({organizationId,description:'Dashboard ledger QA',sourceDocumentType:'MANUAL_JOURNAL',sourceDocumentId:randomUUID(),entryDate:new Date('2026-10-11'),lines:[{accountCode:'10300',debit:'999.00'},{accountCode:'40100',credit:'999.00'}]});
    expect(await loadDashboardAnalytics(organizationId,null,now)).toEqual(before);
    const foreign=await loadDashboardAnalytics(otherOrgId,null,now);
    expect(foreign.totalRevenueYtd).toBe('0.00');
    expect(foreign.totalReceivables).toBe('0.00');
  },120000);

  it('filters and paginates reconciled bank movements with matching counts and stable ledger summaries', async () => {
    const url = `/organizations/${organizationId}/banking`;
    const accounts = await request(app).get(`${url}/accounts`);
    expect(accounts.status).toBe(200);
    const bank = accounts.body.accounts.find((a: any) => a.accountCode === '10100');
    const { postJournalEntry } = await import('../lib/accountingPost');
    for (let i = 0; i < 3; i++) await postJournalEntry({ organizationId, sourceDocumentType: 'MANUAL_JOURNAL',
      sourceDocumentId: randomUUID(), description: 'Reconciliation filter QA', lines: [
        { accountCode: '10100', debit: '100.00' }, { accountCode: '40100', credit: '100.00' }] });
    const get = (filter: string, page = 1) => request(app).get(`${url}/reconciliation`).query({ bankAccountId: bank.id, filter, page, pageSize: 2 });
    const all = await get('all');
    expect(all.status).toBe(200);
    expect(all.body.pagination.total).toBe(3);
    expect(all.body.movements).toHaveLength(2);
    const empty = await get('reconciled');
    expect(empty.body.movements).toHaveLength(0);
    expect(empty.body.pagination.total).toBe(0);
    expect(empty.body.summary.filteredCount).toBe(0);
    const lineId = all.body.movements[0].id;
    const toggled = await request(app).patch(`${url}/reconciliation/${lineId}`).send({ reconciled: true, note: 'Filter QA' });
    expect(toggled.status).toBe(200);
    const reconciled = await get('reconciled');
    const unreconciled = await get('unreconciled');
    expect(reconciled.body.movements.map((l: any) => l.id)).toEqual([lineId]);
    expect(reconciled.body.pagination.total).toBe(1);
    expect(unreconciled.body.movements.every((l: any) => !l.reconciledAt)).toBe(true);
    expect(unreconciled.body.pagination.total).toBe(2);
    expect(reconciled.body.summary.ledgerBalance).toBe(unreconciled.body.summary.ledgerBalance);
    expect((await get('all', 2)).body.movements).toHaveLength(1);
  }, 60000);

  it('deletes a draft and its lines permanently, records audit history and rejects issued or foreign invoices', async () => {
    const [draft] = await db.insert(invoicesTable).values({ organizationId, customerId, customerName: 'Deletion QA',
      invoiceNumber: 'DELETE-QA', invoiceType: 'STANDARD', issueDate: new Date(), status: 'DRAFT',
      subtotal: '500.00', taxAmount: '75.00', totalAmount: '575.00' }).returning();
    await db.insert(invoiceItemsTable).values({ invoiceId: draft.id, description: 'Service', quantity: '1.0000', unitPrice: '500.00',
      taxCategory: 'STANDARD', taxRate: '15.00', taxAmount: '75.00', lineTotal: '575.00' });
    const foreign = await request(app).delete(`/organizations/${otherOrgId}/invoices/${draft.id}`);
    expect(foreign.status).toBe(404);
    expect((await request(app).delete(`${endpoint()}/${originalId}`)).status).toBe(409);
    expect((await db.select().from(invoicesTable).where(eq(invoicesTable.id, originalId)))).toHaveLength(1);
    const deleted = await request(app).delete(`${endpoint()}/${draft.id}`);
    expect(deleted.status).toBe(204);
    expect(await db.select().from(invoicesTable).where(eq(invoicesTable.id, draft.id))).toHaveLength(0);
    expect(await db.select().from(invoiceItemsTable).where(eq(invoiceItemsTable.invoiceId, draft.id))).toHaveLength(0);
    const audit = await qaClient.query("select id from audit_logs where entity_id=$1 and action='invoice.deleted'", [draft.id]);
    expect(audit.rows).toHaveLength(1);
    expect((await request(app).get(`${endpoint()}/${draft.id}`)).status).toBe(404);
    expect((await request(app).delete(`${endpoint()}/${draft.id}`)).status).toBe(404);
  }, 60000);

  it('converts accepted quotations atomically with one balanced customer-attributed posting under concurrent retries', async () => {
    const [quotation] = await db.insert(quotationsTable).values({ organizationId, customerId,
      quotationNumber: 'CONVERT-QA', status: 'ACCEPTED', subtotal: '500.00', taxAmount: '75.00', totalAmount: '575.00' }).returning();
    await db.insert(quotationItemsTable).values({ organizationId, quotationId: quotation.id, description: 'Service', quantity: '1.0000',
      unitPrice: '500.00', taxCategory: 'STANDARD', taxRate: '15.00', taxAmount: '75.00', lineTotal: '575.00' });
    const url = `/organizations/${organizationId}/quotations/${quotation.id}/convert`;
    const results = await Promise.all([request(app).post(url).send({}), request(app).post(url).send({})]);
    expect(results.map(r => r.status).sort()).toEqual([200, 201]);
    expect(results[0].body.id).toBe(results[1].body.id);
    const invoiceId = results[0].body.id;
    expect(results[0].body.status).toBe('ISSUED');
    const journals = await db.select().from(journalEntriesTable).where(eq(journalEntriesTable.sourceDocumentId, invoiceId));
    expect(journals).toHaveLength(1);
    const lines = await db.select().from(journalEntryLinesTable).where(eq(journalEntryLinesTable.journalEntryId, journals[0].id));
    expect(lines.reduce((sum, l) => sum + Number(l.debit), 0)).toBe(575);
    expect(lines.reduce((sum, l) => sum + Number(l.credit), 0)).toBe(575);
    const account = await db.select().from(accountsTable).where(and(eq(accountsTable.organizationId, organizationId), eq(accountsTable.code, '10300')));
    expect(lines.find(l => l.accountId === account[0].id)?.partyId).toBe(customerId);
    expect((await db.select().from(quotationsTable).where(eq(quotationsTable.id, quotation.id)))[0].status).toBe('CONVERTED');
  }, 60000);

  it('rolls back invoice and quotation conversion when ledger posting fails', async () => {
    const [quotation] = await db.insert(quotationsTable).values({ organizationId, customerId,
      quotationNumber: 'CONVERT-FAIL-QA', status: 'ACCEPTED', currency: 'USD', subtotal: '500.00', taxAmount: '75.00', totalAmount: '575.00' }).returning();
    await db.insert(quotationItemsTable).values({ organizationId, quotationId: quotation.id, description: 'Service', quantity: '1.0000',
      unitPrice: '500.00', taxCategory: 'STANDARD', taxRate: '15.00', taxAmount: '75.00', lineTotal: '575.00' });
    const response = await request(app).post(`/organizations/${organizationId}/quotations/${quotation.id}/convert`).send({});
    expect(response.status).toBe(409);
    expect(response.body.error).toContain('Foreign-currency');
    expect(await db.select().from(invoicesTable).where(eq(invoicesTable.quotationId, quotation.id))).toHaveLength(0);
    expect((await db.select().from(quotationsTable).where(eq(quotationsTable.id, quotation.id)))[0].status).toBe('ACCEPTED');
  }, 30000);

  it('repairs a legacy converted invoice without creating another invoice or duplicate journal', async () => {
    const [quotation] = await db.insert(quotationsTable).values({ organizationId, customerId,
      quotationNumber: 'LEGACY-CONVERT-QA', status: 'CONVERTED', subtotal: '500.00', taxAmount: '75.00', totalAmount: '575.00' }).returning();
    const [invoice] = await db.insert(invoicesTable).values({ organizationId, customerId, quotationId: quotation.id,
      customerName: 'Legacy customer', invoiceNumber: 'LEGACY-CONVERT-INV-QA', invoiceType: 'STANDARD', issueDate: new Date(),
      status: 'ISSUED', subtotal: '500.00', taxAmount: '75.00', totalAmount: '575.00' }).returning();
    await db.insert(invoiceItemsTable).values({ invoiceId: invoice.id, description: 'Service', quantity: '1.0000',
      unitPrice: '500.00', taxCategory: 'STANDARD', taxRate: '15.00', taxAmount: '75.00', lineTotal: '575.00' });
    await db.update(quotationsTable).set({ convertedInvoiceId: invoice.id }).where(eq(quotationsTable.id, quotation.id));
    const url = `/organizations/${organizationId}/quotations/${quotation.id}/convert`;
    const first = await request(app).post(url).send({});
    expect(first.status).toBe(200);
    expect(first.body.id).toBe(invoice.id);
    expect((await request(app).post(url).send({})).status).toBe(200);
    expect(await db.select().from(invoicesTable).where(eq(invoicesTable.quotationId, quotation.id))).toHaveLength(1);
    expect(await db.select().from(journalEntriesTable).where(eq(journalEntriesTable.sourceDocumentId, invoice.id))).toHaveLength(1);
  }, 60000);

  it('rejects inactive suppliers and non-supplier parties when creating purchase bills', async () => {
    const url = `/organizations/${organizationId}/purchase-bills`;
    const body = { supplierId: customerId, items: [{ description: 'Service', quantity: '1', unitPrice: '100', taxCategory: 'STANDARD', taxRate: '15' }] };
    const nonSupplier = await request(app).post(url).send(body);
    expect(nonSupplier.status).toBe(400);
    expect(nonSupplier.body.error).toContain('active supplier');
    await qaClient.query("insert into party_roles(organization_id,party_id,role,party_number) values($1,$2,'supplier','S-QA')", [organizationId, customerId]);
    await qaClient.query("update business_parties set status='inactive' where id=$1", [customerId]);
    try {
      const inactive = await request(app).post(url).send(body);
      expect(inactive.status).toBe(400);
      expect(inactive.body.error).toContain('active supplier');
      const saved = await qaClient.query('select id from purchase_bills where supplier_id=$1', [customerId]);
      expect(saved.rows).toHaveLength(0);
    } finally {
      await qaClient.query("update business_parties set status='active' where id=$1", [customerId]);
      await qaClient.query("delete from party_roles where party_id=$1 and role='supplier'", [customerId]);
    }
  }, 30000);

  beforeAll(async () => {
    qaClient=await isolated.pool.connect();
    const tables=['organizations','organization_branches','business_parties','party_roles','invoices','invoice_items','invoice_sequence_counters','purchase_bills','expenses','journal_entries','journal_entry_lines','accounts','bank_accounts','expense_sequence_counters','accounting_sequence_counters','quotations','quotation_items','audit_logs','bank_matching_allocations'];
    await qaClient.query(`create schema ${isolated.schema};set search_path to ${isolated.schema},public;`+tables.map(t=>`create table ${t}(like public.${t} including defaults including constraints including indexes)`).join(';'));
    await qaClient.query(fs.readFileSync('../../lib/db/migrations/20261004_accounting_integrity.sql','utf8'));
    const router = (await import('./invoices')).default;
    app.use((_req,res,next)=>{res.locals.partyMembership={role:'accountant'};res.locals.partyUser={id:randomUUID()};next();});
    const purchases=(await import('./purchases')).default;
    const banking=(await import('./banking')).default;
    app.use(express.json(),router,purchases,banking);
    app.use((error: any, _req: any, res: any, _next: any) => res.status(500).json({ error: error.message, cause: error.cause?.message }));
    const orgs = await db.insert(organizationsTable).values([
      { legalNameEnglish: `Note test ${randomUUID()}` }, { legalNameEnglish: `Note foreign test ${randomUUID()}` },
    ]).returning();
    organizationId = orgs[0].id; otherOrgId = orgs[1].id;
    const [customer] = await db.insert(businessPartiesTable).values({ organizationId, displayName: 'Note test customer' }).returning();
    customerId = customer.id;
    await qaClient.query("insert into party_roles(organization_id,party_id,role,party_number) values($1,$2,'customer','C-QA')",[organizationId,customerId]);
    const common = { organizationId, customerId, customerName: customer.displayName, invoiceType: 'STANDARD',
      issueDate: new Date(), subtotal: '1000.00', taxAmount: '150.00', totalAmount: '1150.00' };
    const docs = await db.insert(invoicesTable).values([
      { ...common, invoiceNumber: 'NOTE-TEST-ORIGINAL', status: 'ISSUED' },
      { ...common, invoiceNumber: 'NOTE-TEST-DRAFT', status: 'DRAFT' },
    ]).returning();
    originalId = docs[0].id; draftId = docs[1].id;
    await db.insert(invoiceItemsTable).values(docs.map((invoice) => ({ invoiceId: invoice.id, description: 'Service',
      quantity: '1.0000', unitPrice: '1000.00', taxCategory: 'STANDARD', taxRate: '15.00', taxAmount: '150.00', lineTotal: '1150.00' })));
  }, 120000);

  afterAll(async () => {
    if(qaClient){await qaClient.query(`set search_path to public;drop schema ${isolated.schema} cascade`);qaClient.release();}
  }, 30000);

  it('rejects inactive customers during invoice creation and draft issuance without saving a journal',async()=>{
    await qaClient.query("update business_parties set status='inactive' where id=$1",[customerId]);
    try {
      const created=await request(app).post(endpoint()).send({customerId,invoiceType:'SIMPLIFIED',issueDate:new Date().toISOString(),items:[{description:'Service',quantity:'1',unitPrice:'100',taxCategory:'STANDARD',taxRate:'15'}]});
      expect(created.status).toBe(400);expect(created.body.error).toContain('active customer');
      const issued=await request(app).post(`${endpoint()}/${draftId}/status`).send({status:'ISSUED'});
      expect(issued.status).toBe(400);expect(issued.body.error).toContain('active customer');
      expect((await db.select().from(invoicesTable).where(eq(invoicesTable.id,draftId)))[0].status).toBe('DRAFT');
      expect(await db.select().from(journalEntriesTable).where(eq(journalEntriesTable.sourceDocumentId,draftId))).toHaveLength(0);
    }finally{await qaClient.query("update business_parties set status='active' where id=$1",[customerId]);}
  },30000);

  it('rejects orphan notes, draft references, invalid amounts and cross-organization references', async () => {
    expect((await request(app).post(`${endpoint()}/${draftId}/notes`).send(noteBody())).status).toBe(409);
    expect((await request(app).post(`/organizations/${otherOrgId}/invoices/${originalId}/notes`).send(noteBody())).status).toBe(409);
    expect((await request(app).post(`${endpoint()}/${originalId}/notes`).send({ ...noteBody(), reason: '' })).status).toBe(400);
    expect((await request(app).post(`${endpoint()}/${originalId}/notes`).send({ ...noteBody(), items: [{ description: 'Bad', quantity: '-1', unitPrice: '100' }] })).status).toBe(409);
    expect((await request(app).post(endpoint()).send({ customerId, invoiceType: 'CREDIT_NOTE', issueDate: new Date().toISOString(), items: [{ description: 'Bad', quantity: '1', unitPrice: '100' }] })).status).toBe(400);
  }, 30000);

  it('issues concurrently only once, locks financial edits and requires payments for paid status',async()=>{
    const issued=await Promise.all([1,2].map(()=>request(app).post(`${endpoint()}/${draftId}/status`).send({status:'ISSUED'})));
    expect(issued.map(r=>r.status)).toEqual([200,200]);
    const rows=await db.select().from(journalEntriesTable).where(and(eq(journalEntriesTable.organizationId,organizationId),eq(journalEntriesTable.sourceDocumentId,draftId)));
    expect(rows).toHaveLength(1);
    expect((await request(app).post(`${endpoint()}/${draftId}/status`).send({status:'PAID'})).status).toBe(409);
    expect((await request(app).post(`${endpoint()}/${draftId}/status`).send({status:'CANCELLED'})).status).toBe(409);
    expect((await request(app).patch(`${endpoint()}/${draftId}`).send({items:[{description:'Rewrite',quantity:'1',unitPrice:'1'}]})).status).toBe(409);
  },120000);

  it('creates a posted expense once across retries and blocks history edits',async()=>{
    await db.insert(accountsTable).values({organizationId,code:'10200',nameEnglish:'Bank',nameArabic:'Bank',type:'ASSET'});
    const url=`/organizations/${organizationId}/expenses`,body={category:'OFFICE',description:'Office service',amount:'115.00',taxAmount:'15.00',paymentMethod:'BANK_TRANSFER',expenseDate:'2026-10-04',idempotencyKey:randomUUID()};
    const one=await request(app).post(url).send(body);expect(one.status,JSON.stringify(one.body)).toBe(201);
    const two=await request(app).post(url).send(body);expect(two.status).toBe(201);expect(two.body.id).toBe(one.body.id);
    const rows=await db.select().from(journalEntriesTable).where(and(eq(journalEntriesTable.organizationId,organizationId),eq(journalEntriesTable.sourceDocumentId,one.body.id)));
    expect(rows).toHaveLength(1);
    expect((await request(app).patch(`${url}/${one.body.id}`).send({amount:'1.00'})).status).toBe(409);
    expect((await request(app).delete(`${url}/${one.body.id}`)).status).toBe(409);
    expect((await request(app).post(url).send({...body,amount:'116.00',taxAmount:'0.00'})).status).toBe(409);
  },120000);

  it('serializes credit reservations, handles retries, and posts notes exactly once', async () => {
    const body = noteBody();
    const created = await request(app).post(`${endpoint()}/${originalId}/notes`).send(body);
    expect(created.status,JSON.stringify(created.body)).toBe(201);
    const note = created.body;
    expect(note.originalInvoiceId).toBe(originalId);
    expect(note.billingReference).toBe('NOTE-TEST-ORIGINAL');
    expect(note.totalAmount).toBe('575.00');
    const retry = await request(app).post(`${endpoint()}/${originalId}/notes`).send(body);
    expect(retry.body.id).toBe(note.id);
    expect((await request(app).post(`${endpoint()}/${originalId}/notes`).send({ ...body, reason: 'Changed request' })).status).toBe(409);
    const competing = await Promise.all([30, 30].map((percentage) => request(app).post(`${endpoint()}/${originalId}/notes`).send(noteBody('CREDIT_NOTE', percentage))));
    expect(competing.map((response) => response.status).sort()).toEqual([201, 409]);
    const remaining = await request(app).post(`${endpoint()}/${originalId}/notes`).send(noteBody('CREDIT_NOTE', 20));
    expect(remaining.status).toBe(201);
    expect((await request(app).post(`${endpoint()}/${originalId}/notes`).send(noteBody('CREDIT_NOTE', 0.01))).status).toBe(409);
    expect((await request(app).patch(`${endpoint()}/${note.id}`).send({ items: [{ description: 'Over-credit edit', quantity: '1', unitPrice: '1000' }] })).status).toBe(409);
    const issued = await Promise.all([1, 2].map(() => request(app).post(`${endpoint()}/${note.id}/status`).send({ status: 'ISSUED' })));
    for (const response of issued) expect(response.status, JSON.stringify(response.body)).toBe(200);
    const postings = await db.select().from(journalEntriesTable).where(and(eq(journalEntriesTable.organizationId, organizationId), eq(journalEntriesTable.sourceDocumentId, note.id)));
    expect(postings).toHaveLength(1);
    const lines = await db.select({ code: accountsTable.code, debit: journalEntryLinesTable.debit, credit: journalEntryLinesTable.credit }).from(journalEntryLinesTable)
      .innerJoin(accountsTable, eq(accountsTable.id, journalEntryLinesTable.accountId)).where(eq(journalEntryLinesTable.journalEntryId, postings[0].id));
    expect(lines).toEqual(expect.arrayContaining([
      { code: '40100', debit: '500.00', credit: '0.00' },
      { code: '20200', debit: '75.00', credit: '0.00' },
      { code: '10300', debit: '0.00', credit: '575.00' },
    ]));
    expect((await request(app).patch(`${endpoint()}/${note.id}`).send({ notes: 'Edit issued' })).status).toBe(409);
    expect((await request(app).post(`${endpoint()}/${note.id}/payments`).send({ amount: 1, idempotencyKey:randomUUID() })).status).toBe(409);
    const debit = await request(app).post(`${endpoint()}/${originalId}/notes`).send(noteBody('DEBIT_NOTE', 40));
    expect(debit.status).toBe(201);
    expect((await request(app).post(`${endpoint()}/${debit.body.id}/status`).send({ status: 'ISSUED' })).status).toBe(200);
    const [debitPosting] = await db.select().from(journalEntriesTable).where(eq(journalEntriesTable.sourceDocumentId, debit.body.id));
    expect(debitPosting.totalDebit).toBe('460.00');
    const timeline = await request(app).get(`${endpoint()}/${originalId}`);
    expect(timeline.body.linkedNotes).toHaveLength(4);
    expect((await request(app).post(`${endpoint()}/${remaining.body.id}/status`).send({ status: 'CANCELLED' })).status).toBe(200);
    expect((await request(app).post(`${endpoint()}/${originalId}/notes`).send(noteBody('CREDIT_NOTE', 20))).status).toBe(201);
  }, 180000);
});
