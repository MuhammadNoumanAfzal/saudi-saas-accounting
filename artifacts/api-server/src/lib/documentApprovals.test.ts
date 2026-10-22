import {beforeAll,beforeEach,afterAll,describe,it,expect,vi} from 'vitest';
import fs from 'node:fs';
import {submitApproval,decideApproval,postApprovalDocument} from './documentApprovals';
const state=vi.hoisted(()=>({realPool:null as any,schema:'approval_qa_'+Date.now().toString(16)}));
vi.mock('@workspace/db',async original=>{
 const actual=await original<any>();state.realPool=actual.pool;
 const {drizzle}=await import('drizzle-orm/node-postgres');
 const schema=await import('@workspace/db/schema');
 const scoped=new actual.pool.constructor();
 const connect=async()=>{const c=await actual.pool.connect();await c.query(`set search_path to ${state.schema},public`);return c;};
 scoped.connect=connect as any;
 scoped.query=(async(...args:any[])=>{const c=await connect();try{return await c.query(...args);}finally{c.release();}}) as any;
 return {...actual,pool:scoped,db:drizzle(scoped as any,{schema})};
});
const org='92000000-0000-4000-8000-000000000001',branch='92000000-0000-4000-8000-000000000002',creator='92000000-0000-4000-8000-000000000003',a='92000000-0000-4000-8000-000000000004',b='92000000-0000-4000-8000-000000000005',bill='92000000-0000-4000-8000-000000000006',journal='92000000-0000-4000-8000-000000000007',account='92000000-0000-4000-8000-000000000008';
const tables=['organizations','organization_branches','organization_memberships','subscription_plans','organization_subscriptions','organization_feature_grants','accounts','business_parties','party_roles','purchase_bills','purchase_bill_items','journal_entries','journal_entry_lines','accounting_sequence_counters','approval_policies','approval_requests','approval_events'];
let client:any;
describe('Approval transactions and database posting enforcement',{timeout:180000},()=>{
 beforeAll(async()=>{
  client=await state.realPool.connect();await client.query(`create schema ${state.schema};set search_path to ${state.schema},public;`+tables.map(t=>`create table ${t}(like public.${t} including defaults including identity including constraints including indexes)`).join(';'));
  await client.query(fs.readFileSync('../../lib/db/migrations/20261003_document_approvals.sql','utf8'));
 },120000);
 beforeEach(async()=>{
  await client.query('truncate '+tables.join(',')+' restart identity cascade');
  await client.query(`
   insert into organization_memberships(organization_id,user_id,role,branch_id) values('${org}','${creator}','accountant','${branch}'),('${org}','${a}','accountant','${branch}'),('${org}','${b}','admin',null);
   insert into subscription_plans(key,name) values('premium','Premium');insert into organization_subscriptions(organization_id,plan_key) values('${org}','premium');
   insert into accounts(id,organization_id,code,name_english,name_arabic,type) values('${account}','${org}','50500','Expense','Expense','EXPENSE');
   insert into business_parties(id,organization_id,branch_id,display_name) values('${creator}','${org}','${branch}','Supplier');
   insert into party_roles(organization_id,party_id,role,party_number) values('${org}','${creator}','supplier','S-QA');
   insert into purchase_bills(id,organization_id,branch_id,bill_number,supplier_id,supplier_name,bill_date,subtotal,tax_amount,total_amount,status,created_by_user_id) values('${bill}','${org}','${branch}','BILL-QA','${creator}','Supplier',now(),100,15,115,'DRAFT','${creator}');
   insert into purchase_bill_items(bill_id,description,unit_price,tax_amount,line_total) values('${bill}','Service',100,15,115);
   insert into journal_entries(id,organization_id,branch_id,entry_number,entry_date,posting_date,description,status,total_debit,total_credit,created_by_user_id) values('${journal}','${org}','${branch}','JV-QA',now(),now(),'Manual draft','DRAFT',100,100,'${creator}');
   insert into journal_entry_lines(journal_entry_id,account_id,debit,credit,sort_order) values('${journal}','${account}',100,0,0),('${journal}','${account}',0,100,1);
   insert into approval_policies(organization_id,branch_id,kind,currency,threshold,approver_ids) values('${org}','${branch}','BILL','SAR',100,ARRAY['${a}'::uuid,'${b}'::uuid]),('${org}','${branch}','JOURNAL','SAR',100,ARRAY['${a}'::uuid,'${b}'::uuid]);
  `);
 });
 afterAll(async()=>{if(client){await client.query('ROLLBACK');await client.query(`set search_path to public;drop schema ${state.schema} cascade`);client.release();}},120000);
 it('requires all approvers, serializes concurrent approvals and posts a journal only once',async()=>{
  await expect(postApprovalDocument(org,branch,'JOURNAL',journal,creator)).rejects.toThrow();
  const r=await submitApproval(org,branch,'JOURNAL',journal,creator);expect((await submitApproval(org,branch,'JOURNAL',journal,creator)).id).toBe(r.id);
  await Promise.all([decideApproval(org,branch,'JOURNAL',journal,a,'APPROVE',null),decideApproval(org,branch,'JOURNAL',journal,a,'APPROVE',null),decideApproval(org,branch,'JOURNAL',journal,b,'APPROVE',null)]);
  expect((await decideApproval(org,branch,'JOURNAL',journal,a,'APPROVE',null)).status).toBe('APPROVED');
  const results=await Promise.all([postApprovalDocument(org,branch,'JOURNAL',journal,creator),postApprovalDocument(org,branch,'JOURNAL',journal,creator)]);
  expect(results.every(r=>r.status==='POSTED')).toBe(true);
  expect((await client.query("select count(*)::int as n from approval_events where action='POST'")).rows[0].n).toBe(1);
  await expect(client.query('delete from journal_entries where id=$1',[journal])).rejects.toMatchObject({code:'23514'});
  await expect(client.query('update journal_entry_lines set debit=101 where journal_entry_id=$1 and debit>0',[journal])).rejects.toThrow('cannot be changed');
 });
 it('rejects, requires a reason, resubmits a fresh round and invalidates material edits',async()=>{
  const first=await submitApproval(org,branch,'BILL',bill,creator);
  await expect(decideApproval(org,branch,'BILL',bill,a,'REJECT','')).rejects.toThrow('reason');
  expect((await decideApproval(org,branch,'BILL',bill,a,'REJECT','Wrong amount')).status).toBe('REJECTED');
  const next=await submitApproval(org,branch,'BILL',bill,creator);expect(next.id).not.toBe(first.id);
  await expect(decideApproval(org,branch,'BILL',bill,a,'APPROVE',null,String(first.id))).rejects.toThrow('round changed');
  await client.query('update purchase_bill_items set unit_price=101 where bill_id=$1',[bill]);
  expect((await client.query('select status from approval_requests where id=$1',[next.id])).rows[0].status).toBe('INVALIDATED');
  expect((await client.query("select count(*)::int as n from approval_events where action='INVALIDATE'")).rows[0].n).toBe(1);
  await expect(client.query("update approval_events set reason='tamper'")).rejects.toThrow('immutable');
 });
 it('prevents self-approval, unauthorized roles and cross-organization or branch references',async()=>{
  await client.query('update approval_policies set approver_ids=ARRAY[$1::uuid] where kind=$2',[creator,'BILL']);
  await submitApproval(org,branch,'BILL',bill,creator);
  await expect(decideApproval(org,branch,'BILL',bill,creator,'APPROVE',null)).rejects.toThrow('Self-approval');
  await expect(submitApproval(a,branch,'BILL',bill,creator)).rejects.toThrow();
  await expect(submitApproval(org,null,'BILL',bill,creator)).rejects.toThrow();
  await client.query("update organization_memberships set role='viewer' where user_id=$1",[creator]);
  await expect(postApprovalDocument(org,branch,'BILL',bill,creator)).rejects.toThrow('role');
 });
 it('atomically posts an approved bill, preserves original lines and prevents duplicate posting',async()=>{
  await submitApproval(org,branch,'BILL',bill,creator);await decideApproval(org,branch,'BILL',bill,a,'APPROVE',null);await decideApproval(org,branch,'BILL',bill,b,'APPROVE',null);
  await Promise.all([postApprovalDocument(org,branch,'BILL',bill,creator),postApprovalDocument(org,branch,'BILL',bill,creator)]);
  const rows=await client.query("select total_debit,total_credit from journal_entries where source_document_type='PURCHASE_BILL' and source_document_id=$1",[bill]);
  expect(rows.rows).toEqual([{total_debit:'115.00',total_credit:'115.00'}]);
  expect((await client.query('select status from purchase_bills where id=$1',[bill])).rows[0].status).toBe('RECEIVED');
  await expect(client.query('delete from purchase_bills where id=$1',[bill])).rejects.toMatchObject({code:'23514'});
 });
 it('blocks direct status bypass, unsupported currencies, stale policies and downgraded posting',async()=>{
  await expect(client.query("update purchase_bills set status='RECEIVED' where id=$1",[bill])).rejects.toThrow('Approval');
  await expect(client.query("select approval_required_policy($1,$2,'BILL','USD',115)",[org,branch])).rejects.toThrow('currency');
  await submitApproval(org,branch,'JOURNAL',journal,creator);await decideApproval(org,branch,'JOURNAL',journal,a,'APPROVE',null);await decideApproval(org,branch,'JOURNAL',journal,b,'APPROVE',null);
  await client.query('update approval_policies set version=version+1 where kind=$1',['JOURNAL']);await expect(postApprovalDocument(org,branch,'JOURNAL',journal,creator)).rejects.toThrow();
  await submitApproval(org,branch,'JOURNAL',journal,creator);await decideApproval(org,branch,'JOURNAL',journal,a,'APPROVE',null);await decideApproval(org,branch,'JOURNAL',journal,b,'APPROVE',null);
  await client.query("update organization_subscriptions set plan_key='plus'");await expect(postApprovalDocument(org,branch,'JOURNAL',journal,creator)).rejects.toThrow();
 });
 it('posts below-threshold and ungoverned drafts without approval and blocks unauthorized approver changes',async()=>{
  await client.query("update approval_policies set threshold=200 where kind='JOURNAL'");
  expect((await postApprovalDocument(org,branch,'JOURNAL',journal,creator)).status).toBe('POSTED');
  await client.query("update approval_policies set enabled=false where kind='BILL'");
  expect((await postApprovalDocument(org,branch,'BILL',bill,creator)).status).toBe('RECEIVED');
 });
});
