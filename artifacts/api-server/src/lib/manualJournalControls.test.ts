import {beforeAll,afterAll,describe,it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {PgDialect} from 'drizzle-orm/pg-core';
import {drizzle} from 'drizzle-orm/node-postgres';
const state=vi.hoisted(()=>({pool:null as any,client:null as any,schema:'manual_journal_qa_'+Date.now().toString(16)}));
vi.mock('@workspace/db',async original=>{
 const actual=await original<any>();state.pool=actual.pool;
 const tx=()=>drizzle(state.client);
 return {...actual,db:{execute:(query:any)=>tx().execute(query),select:(fields?:any)=>tx().select(fields),insert:(table:any)=>tx().insert(table),update:(table:any)=>tx().update(table),
 transaction:async(fn:any)=>{await state.client.query('begin');try{const result=await fn(tx());await state.client.query('commit');return result;}catch(e){await state.client.query('rollback');throw e;}}}};
});
import {reverseManualJournal} from './manualJournalReversal';
import {statementQuery,statementOptions} from './partyStatement';
import {periodFailure} from './accountingPeriods';
import {submitApproval,decideApproval,postApprovalDocument} from './documentApprovals';
const org=randomUUID(),foreign=randomUUID(),owner=randomUUID(),accountant=randomUUID(),branch=randomUUID(),otherBranch=randomUUID(),customer=randomUUID(),supplier=randomUUID(),cash=randomUUID(),ar=randomUUID(),ap=randomUUID(),equity=randomUUID();
let serial=0,legacy:string;
const rows=(party=customer)=>[{account:ar,party,debit:'100.00',credit:'0.00'},{account:equity,party:null,debit:'0.00',credit:'100.00'}];
async function journal(lines=rows(),date='2026-06-15',scope=branch){
 const id=randomUUID();await state.client.query('begin');
 try{
  await state.client.query("select set_config('app.approval_actor',$1,true)",[owner]);
  const debit=lines.reduce((n,l)=>n+Math.round(Number(l.debit)*100),0)/100,credit=lines.reduce((n,l)=>n+Math.round(Number(l.credit)*100),0)/100;
  await state.client.query(`insert into journal_entries(id,organization_id,branch_id,entry_number,entry_date,posting_date,status,source_document_type,description,total_debit,total_credit,created_by_user_id) values($1,$2,$3,$4,$5,$5,'DRAFT','MANUAL_JOURNAL','QA voucher',$6,$7,$8)`,[id,org,scope,'QA-'+ ++serial,date,debit,credit,owner]);
  for(const [i,line] of lines.entries())await state.client.query('insert into journal_entry_lines(journal_entry_id,account_id,party_id,debit,credit,sort_order) values($1,$2,$3,$4,$5,$6)',[id,line.account,line.party,line.debit,line.credit,i]);
  await state.client.query("update journal_entries set status='POSTED' where id=$1",[id]);await state.client.query('commit');return id;
 }catch(e){await state.client.query('rollback');throw e;}
}
async function period(start:string,end:string,scope:string|null=null){
 await state.client.query("select set_config('app.period_actor_id',$1,false)",[owner]);
 return (await state.client.query("insert into accounting_periods(organization_id,branch_id,name,start_date,end_date,last_reason,created_by) values($1,$2,'QA period',$3,$4,'QA period definition',$5) returning id",[org,scope,start,end,owner])).rows[0].id;
}
async function close(id:string){
 await state.client.query("select set_config('app.period_actor_id',$1,false)",[accountant]);await state.client.query("update accounting_periods set status='REVIEWED',last_reason='QA review' where id=$1",[id]);
 await state.client.query("select set_config('app.period_actor_id',$1,false)",[owner]);await state.client.query("update accounting_periods set status='CLOSED',last_reason='QA close' where id=$1",[id]);
}
describe('Strict manual journal database controls',{timeout:30000},()=>{
 beforeAll(async()=>{
  state.client=await state.pool.connect();
  await state.client.query(`create schema ${state.schema};set search_path to ${state.schema},public`);
  const tables=await state.client.query("select tablename from pg_tables where schemaname='public'");
  await state.client.query(tables.rows.map(({tablename}:any)=>{const name='"'+tablename.replaceAll('"','""')+'"';return `create table ${name} (like public.${name} including defaults including identity including constraints including indexes)`;}).join(';'));
  for(const migration of ['20261003_document_approvals.sql','20261004_accounting_integrity.sql','20261004_accounting_periods.sql'])await state.client.query(readFileSync('../../lib/db/migrations/'+migration,'utf8'));
  await state.client.query("insert into organizations(id,legal_name_english) values($1,'QA'),($2,'Foreign')",[org,foreign]);
  await state.client.query("insert into users(id,clerk_user_id,email,display_name) values($1::uuid,$1::text,'owner@example.test','QA Owner'),($2::uuid,$2::text,'accountant@example.test','QA Accountant')",[owner,accountant]);
  await state.client.query("insert into organization_memberships(organization_id,user_id,role,status) values($1,$2,'owner','ACTIVE'),($1,$3,'accountant','ACTIVE')",[org,owner,accountant]);
  await state.client.query("insert into organization_branches(id,organization_id,code,name_english) values($1,$2,'QA','QA'),($3,$2,'OTHER','Other')",[branch,org,otherBranch]);
  for(const [id,code,type] of [[cash,'10100','ASSET'],[ar,'10300','ASSET'],[ap,'20100','LIABILITY'],[equity,'30300','EQUITY']])await state.client.query('insert into accounts(id,organization_id,code,name_english,name_arabic,type) values($1,$2,$3,$3,$3,$4)',[id,org,code,type]);
  await state.client.query("insert into business_parties(id,organization_id,branch_id,display_name) values($1,$2,$3,'Customer'),($4,$2,$3,'Supplier')",[customer,org,branch,supplier]);
  await state.client.query("insert into party_roles(organization_id,party_id,role,party_number) values($1,$2,'customer','CUS-QA'),($1,$3,'supplier','SUP-QA')",[org,customer,supplier]);
  legacy=await journal(rows(null as any));
  await state.client.query(readFileSync('../../lib/db/migrations/20261010_manual_journal_controls.sql','utf8'));
 },120000);
 afterAll(async()=>{if(state.client){await state.client.query('rollback');await state.client.query('set search_path to public');if(!/^manual_journal_qa_[a-f0-9]+$/.test(state.schema))throw new Error('Unsafe test cleanup scope');await state.client.query(`drop schema ${state.schema} cascade`);state.client.release();}await state.pool?.end();},120000);
 it('blocks undefined/out-of-range periods and rolls back the entire voucher',async()=>{
  await expect(journal()).rejects.toThrow('ACCOUNTING_PERIOD_REQUIRED');
  expect((await state.client.query("select count(*)::int n from journal_entries where entry_number like 'QA-%' and id<>$1",[legacy])).rows[0].n).toBe(0);
  await period('2026-01-01','2026-12-31');
  await expect(journal(rows(),'2030-06-15')).rejects.toThrow('ACCOUNTING_PERIOD_REQUIRED');
 });
 it('requires matching control-account party ownership and rejects zero amounts',async()=>{
  await expect(journal(rows(null as any))).rejects.toThrow('Customer/Supplier');
  await expect(journal(rows(supplier))).rejects.toThrow('Customer/Supplier');
  await expect(journal(rows(customer),'2026-06-15',otherBranch)).rejects.toThrow('Customer/Supplier');
  await expect(journal(rows().map(l=>({...l,debit:'0.00',credit:'0.00'})))).rejects.toThrow('balance');
  const id=await journal([{account:cash,party:null,debit:'500.00',credit:'0.00'},{account:ar,party:customer,debit:'100.00',credit:'0.00'},{account:ap,party:supplier,debit:'0.00',credit:'200.00'},{account:equity,party:null,debit:'0.00',credit:'400.00'}]);
  expect(id).toBeTruthy();
 });
 it('prevents direct edit/delete of posted entries and their lines',async()=>{
  const id=await journal();
  for(const query of ["update journal_entries set description='Changed' where id=$1","delete from journal_entries where id=$1","update journal_entry_lines set debit=1 where journal_entry_id=$1","delete from journal_entry_lines where journal_entry_id=$1"])await expect(state.client.query(query,[id])).rejects.toThrow('immutable');
 });
 it('posts one opposite linked reversal, preserves original status and updates the party statement',async()=>{
  const id=await journal();const before=await state.client.query('select * from journal_entries where id=$1',[id]);
  const options=statementOptions({startDate:'2026-01-01',endDate:'2026-12-31'}),dialect=new PgDialect();
  const statement=async()=>{const q=dialect.sqlToQuery(statementQuery('customer',org,customer,branch,options));return (await state.client.query(q.sql,q.params)).rows[0].report;};
  const opening=await statement();
  const reversal=await reverseManualJournal(org,branch,id,owner,{entryDate:'2026-06-16',reason:'QA correction'});
  expect(reversal.status).toBe('POSTED');expect(reversal.sourceDocumentId).toBe(id);expect(reversal.lines.find(l=>l.accountId===ar)).toMatchObject({partyId:customer,debit:'0.00',credit:'100.00'});
  expect((await state.client.query('select * from journal_entries where id=$1',[id])).rows[0]).toEqual(before.rows[0]);
  expect(Number((await statement()).closingBalance)).toBe(Number(opening.closingBalance)-100);
  await expect(reverseManualJournal(org,branch,id,owner,{entryDate:'2026-06-16',reason:'QA correction'})).rejects.toThrow('already');
  await expect(reverseManualJournal(foreign,branch,id,owner,{entryDate:'2026-06-16',reason:'QA correction'})).rejects.toThrow('organization/branch');
 });
 it('can reverse legacy unattributed history without rewriting its attribution',async()=>{
  const reversal=await reverseManualJournal(org,branch,legacy,owner,{entryDate:'2026-06-17',reason:'Cancel unattributed legacy voucher'});
  expect(reversal.status).toBe('POSTED');expect(reversal.lines.every(l=>l.partyId===null)).toBe(true);
 });
 it('preserves supplier attribution through reversal and changes the supplier statement',async()=>{
  const id=await journal([{account:cash,party:null,debit:'75.00',credit:'0.00'},{account:ap,party:supplier,debit:'0.00',credit:'75.00'}]);
  const q=new PgDialect().sqlToQuery(statementQuery('supplier',org,supplier,branch,statementOptions({startDate:'2026-01-01',endDate:'2026-12-31'})));
  const before=(await state.client.query(q.sql,q.params)).rows[0].report;
  const reverse=await reverseManualJournal(org,branch,id,owner,{entryDate:'2026-06-18',reason:'QA supplier correction'});
  expect(reverse.lines.find(l=>l.accountId===ap)).toMatchObject({partyId:supplier,debit:'75.00',credit:'0.00'});
  expect(Number((await state.client.query(q.sql,q.params)).rows[0].report.closingBalance)).toBe(Number(before.closingBalance)-75);
 });
 it('blocks closed scope for both posting and reversal of an original',async()=>{
  const id=await journal(rows(),'2026-07-05'),p=await period('2026-07-01','2026-07-31',branch);await close(p);
  await expect(journal(rows(),'2026-07-06')).rejects.toThrow('closed/locked');
  await expect(reverseManualJournal(org,branch,id,owner,{entryDate:'2026-08-01',reason:'QA correction'}).catch(error=>{throw periodFailure(error);})).rejects.toThrow('closed/locked');
 });
 it('keeps governed reversals in Draft until all required approvals are complete',async()=>{
  if(!(await state.client.query('select count(*)::int n from accounting_periods')).rows[0].n)await period('2026-01-01','2026-12-31');
  const id=await journal();
  await state.client.query("insert into approval_policies(organization_id,branch_id,kind,currency,threshold,approver_ids,prevent_self) values($1,$2,'JOURNAL','SAR',0,ARRAY[$3::uuid],true)",[org,branch,accountant]);
  const reversal=await reverseManualJournal(org,branch,id,owner,{entryDate:'2026-06-19',reason:'Governed QA correction'});
  expect(reversal.status).toBe('DRAFT');
  await expect(postApprovalDocument(org,branch,'JOURNAL',reversal.id,owner)).rejects.toThrow();
  const request=await submitApproval(org,branch,'JOURNAL',reversal.id,owner);
  await decideApproval(org,branch,'JOURNAL',reversal.id,accountant,'APPROVE','QA review',String(request.id));
  expect(await postApprovalDocument(org,branch,'JOURNAL',reversal.id,owner)).toMatchObject({status:'POSTED'});
 });
});
