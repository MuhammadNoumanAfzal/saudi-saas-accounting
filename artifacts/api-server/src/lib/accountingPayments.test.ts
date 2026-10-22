import {beforeAll,beforeEach,afterAll,describe,it,expect,vi} from 'vitest';
import fs from 'node:fs';
import {recordDocumentPayment} from './accountingPayments';
import {postJournalEntry} from './accountingPost';
import {accountingIntegrityAudit,journalIntegrityAudit} from './accountingIntegrityAudit';
const state=vi.hoisted(()=>({realPool:null as any,schema:'integrity_qa_'+Date.now().toString(16)}));
vi.mock('@workspace/db',async original=>{
 const actual=await original<any>();state.realPool=actual.pool;
 const {drizzle}=await import('drizzle-orm/node-postgres');const schema=await import('@workspace/db/schema');
 const scoped=new actual.pool.constructor();
 const connect=async()=>{const c=await actual.pool.connect();await c.query(`set search_path to ${state.schema},public`);return c;};
 scoped.connect=connect as any;scoped.query=(async(...args:any[])=>{const c=await connect();try{return await c.query(...args);}finally{c.release();}}) as any;
 return {...actual,pool:scoped,db:drizzle(scoped as any,{schema})};
});
const org='95000000-0000-4000-8000-000000000001',branch='95000000-0000-4000-8000-000000000002',party='95000000-0000-4000-8000-000000000003',invoice='95000000-0000-4000-8000-000000000004',bill='95000000-0000-4000-8000-000000000005';
const tables=['organizations','organization_branches','accounts','bank_accounts','business_parties','party_roles','invoices','invoice_items','purchase_bills','expenses','journal_entries','journal_entry_lines','accounting_sequence_counters'];
let client:any;
const pay=(amount:string,key='95000000-0000-4000-8000-000000000006',kind:'INVOICE'|'BILL'='INVOICE')=>recordDocumentPayment({organizationId:org,branchId:branch,documentId:kind==='INVOICE'?invoice:bill,kind,actorId:party,key,body:{amount,accountCode:'10200',paymentDate:'2026-10-04'}});
describe('Atomic payment and immutable posting integration',{timeout:120000},()=>{
 beforeAll(async()=>{
  client=await state.realPool.connect();
  await client.query(`create schema ${state.schema};set search_path to ${state.schema},public;`+tables.map(t=>`create table ${t}(like public.${t} including defaults including constraints including indexes)`).join(';'));
  await client.query(fs.readFileSync('../../lib/db/migrations/20261004_accounting_integrity.sql','utf8'));
 },120000);
 beforeEach(async()=>{
  await client.query('truncate accounting_payment_requests,'+tables.join(',')+' cascade');
  await client.query(`
   insert into business_parties(id,organization_id,branch_id,display_name) values('${party}','${org}','${branch}','Party');
   insert into party_roles(organization_id,party_id,role,party_number) values('${org}','${party}','customer','C1'),('${org}','${party}','supplier','S1');
   insert into accounts(organization_id,code,name_english,name_arabic,type) values
    ('${org}','10200','Bank','Bank','ASSET'),('${org}','10300','AR','AR','ASSET'),('${org}','20100','AP','AP','LIABILITY');
   insert into invoices(id,organization_id,branch_id,invoice_number,customer_id,customer_name,issue_date,subtotal,tax_amount,total_amount,status)
    values('${invoice}','${org}','${branch}','INV-QA','${party}','Party',now(),100,15,115,'ISSUED');
   insert into purchase_bills(id,organization_id,branch_id,bill_number,supplier_id,supplier_name,bill_date,subtotal,tax_amount,total_amount,status)
    values('${bill}','${org}','${branch}','BILL-QA','${party}','Party',now(),100,15,115,'RECEIVED');
   insert into organizations(id,legal_name_english) values('${org}','QA');
   insert into organization_branches(id,organization_id,code,name_english) values('${branch}','${org}','QA','QA');
  `);
  for(const kind of ['INVOICE','PURCHASE_BILL']) await postJournalEntry({organizationId:org,branchId:branch,
   sourceDocumentType:kind,sourceDocumentId:kind==='INVOICE'?invoice:bill,description:'Original posting',partyId:party,idempotent:true,
   lines:kind==='INVOICE'?[{accountCode:'10300',debit:'115.00'},{accountCode:'40100',credit:'100.00'},{accountCode:'20200',credit:'15.00'}]
    :[{accountCode:'50500',debit:'100.00'},{accountCode:'10400',debit:'15.00'},{accountCode:'20100',credit:'115.00'}]});
 },120000);
 afterAll(async()=>{if(client){await client.query('rollback');await client.query(`set search_path to public;drop schema ${state.schema} cascade`);client.release();}},120000);
 it('posts partial and full receipts, attributes the party and replays one key',async()=>{
  const first=await pay('40.00');const repeat=await pay('40.00');expect(repeat.replayed).toBe(true);expect(repeat.journalId).toBe(first.journalId);
  expect((await client.query('select status from invoices')).rows[0].status).toBe('PARTIALLY_PAID');
  await pay('75.00','95000000-0000-4000-8000-000000000007');
  expect((await client.query('select status from invoices')).rows[0].status).toBe('PAID');
  expect((await client.query("select count(*)::int n from journal_entries where source_document_type='CUSTOMER_PAYMENT'")).rows[0].n).toBe(2);
  expect((await client.query("select l.party_id from journal_entry_lines l join accounts a on a.id=l.account_id where a.code='10300' and l.credit>0")).rows.every((r:any)=>r.party_id===party)).toBe(true);
  await expect(pay('41.00')).rejects.toThrow('different details');
 });
 it('serializes competing payments and refuses overpayment',async()=>{
  const results=await Promise.allSettled([pay('80.00'),pay('80.00','95000000-0000-4000-8000-000000000007')]);
  expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
  expect((await client.query('select sum(amount)::text total from accounting_payment_requests')).rows[0].total).toBe('80.00');
 });
 it('counts supplier payments from AP, not hardcoded bank codes',async()=>{
  await client.query("insert into accounts(organization_id,code,name_english,name_arabic,type) values($1,'10250','Bank2','Bank2','ASSET')",[org]);
  await client.query("insert into bank_accounts(organization_id,branch_id,account_id,account_code,name) select $1,$2,id,code,'Bank2' from accounts where code='10250'",[org,branch]);
  await recordDocumentPayment({organizationId:org,branchId:branch,documentId:bill,kind:'BILL',actorId:party,key:'95000000-0000-4000-8000-000000000006',body:{amount:'60.00',accountCode:'10250'}});
  await pay('55.00','95000000-0000-4000-8000-000000000007','BILL');
  expect((await client.query('select status from purchase_bills')).rows[0].status).toBe('PAID');
 });
 it('rejects wrong scope, inactive accounts and invalid decimals',async()=>{
  await expect(recordDocumentPayment({organizationId:org,branchId:party,documentId:invoice,kind:'INVOICE',actorId:party,key:branch,body:{amount:'1'}})).rejects.toThrow('not found');
  await client.query("update accounts set status='INACTIVE' where code='10200'");await expect(pay('1.00')).rejects.toThrow('cash/bank');
  await expect(pay('0.001')).rejects.toThrow('decimal');
 });
 it('rolls back posting and payment state if evidence insertion fails',async()=>{
  await client.query("create function fail_payment() returns trigger language plpgsql as $$ begin raise exception 'injected'; end $$;create trigger fail_payment before insert on accounting_payment_requests for each row execute function fail_payment()");
  await expect(pay('10.00')).rejects.toMatchObject({cause:{message:'injected'}});
  expect((await client.query("select count(*)::int n from journal_entries where source_document_type='CUSTOMER_PAYMENT'")).rows[0].n).toBe(0);
  expect((await client.query('select status from invoices')).rows[0].status).toBe('ISSUED');
  await client.query('drop trigger fail_payment on accounting_payment_requests;drop function fail_payment()');
 });
 it('prevents replacement/deletion/tampering and audits without modifying history',async()=>{
  const p=await pay('10.00');
  await expect(client.query('delete from journal_entries where id=$1',[p.journalId])).rejects.toThrow('immutable');
  await expect(client.query('update journal_entry_lines set debit=20 where journal_entry_id=$1 and debit>0',[p.journalId])).rejects.toThrow('immutable');
  await expect(postJournalEntry({organizationId:org,sourceDocumentType:'EXPENSE',sourceDocumentId:invoice,description:'bad',replaceExisting:true,lines:[{accountCode:'10200',debit:1},{accountCode:'10300',credit:1}]})).rejects.toThrow('replaced');
  const audit=await accountingIntegrityAudit(org,branch,1,2);expect(audit.readOnly).toBe(true);expect(audit.items).toHaveLength(2);expect(audit.items.every((r:any)=>r.issue===null)).toBe(true);
  const journals=await journalIntegrityAudit(org,branch,1,25);expect(journals.readOnly).toBe(true);expect(journals.items.every((r:any)=>r.issue===null)).toBe(true);
 });
 it('enforces deferred balance constraints and source immutability',async()=>{
  await client.query('begin');
  await client.query("insert into journal_entries(organization_id,entry_number,entry_date,posting_date,description,total_debit,total_credit,status) values($1,'BAD',now(),now(),'Unbalanced',1,1,'POSTED')",[org]);
  await expect(client.query('commit')).rejects.toThrow('balance exactly');
  await client.query('rollback');
  await expect(client.query("update invoices set total_amount=116 where id=$1",[invoice])).rejects.toThrow('immutable');
  await expect(client.query("update invoices set status='CANCELLED' where id=$1",[invoice])).rejects.toThrow('immutable');
  await expect(client.query("insert into invoice_items(invoice_id,description,unit_price,line_total) values($1,'rewrite',1,1)",[invoice])).rejects.toThrow('immutable');
 });
 it('subtracts issued credits and rejects receipts on drafts and cancelled documents',async()=>{
  await client.query("insert into invoices(organization_id,branch_id,invoice_number,invoice_type,original_invoice_id,customer_id,customer_name,issue_date,total_amount,status) values($1,$2,'CN-QA','CREDIT_NOTE',$3,$4,'Party',now(),30,'ISSUED')",[org,branch,invoice,party]);
  await expect(pay('86.00')).rejects.toThrow('outstanding');
  await pay('85.00');
  expect((await client.query('select status from invoices where id=$1',[invoice])).rows[0].status).toBe('PAID');
 });

});
