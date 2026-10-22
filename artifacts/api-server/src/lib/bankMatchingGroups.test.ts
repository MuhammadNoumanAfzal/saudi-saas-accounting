import {beforeAll,beforeEach,afterAll,describe,it,expect,vi} from 'vitest';
import fs from 'node:fs';
import {createMatchingGroup,unmatchMatchingGroup,matchingItems,matchingFeeTaxTotals} from './bankMatchingGroups';
import {autoMatchBank,adjustBankTransaction,requireImportBank} from './bankStatementService';
const state=vi.hoisted(()=>({pool:null as any,schema:'matching_qa_'+Date.now().toString(16)}));
vi.mock('@workspace/db',async original=>{
 const actual=await original<any>();state.pool=actual.pool;
 const {drizzle}=await import('drizzle-orm/node-postgres'),schema=await import('@workspace/db/schema');
 const scoped=new actual.pool.constructor();
 const connect=async()=>{const c=await actual.pool.connect();await c.query(`set search_path to ${state.schema},public`);return c;};
 scoped.connect=connect;scoped.query=async(...args:any[])=>{const c=await connect();try{return await c.query(...args);}finally{c.release();}};
 return {...actual,db:drizzle(scoped,{schema})};
});
const id=(n:number)=>`94000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const org=id(1),branch=id(2),bank=id(3),bankAccount=id(4),expense=id(5),vat=id(6),batch=id(7),actor='matching-test-user';
const tables=['organizations','organization_branches','accounts','bank_accounts','journal_entries','journal_entry_lines','bank_import_batches','bank_statement_transactions','bank_statement_events','accounting_sequence_counters','bank_adjustment_reversals','bank_adjustment_period_locks','bank_matching_groups','bank_matching_allocations'];
let client:any;
const request=(statements:{id:string;amount:string}[],lines:{id:string;amount:string}[],n=90)=>({requestKey:id(n),reason:'Reviewed test allocations',statements,lines});
async function fixture(statements:string[],lines:string[]){
 await client.query(statements.map((a,n)=>`insert into bank_statement_transactions(id,organization_id,branch_id,bank_account_id,batch_id,row_number,transaction_date,description,reference,amount,fingerprint) values('${id(20+n)}','${org}','${branch}','${bank}','${batch}',${n+1},'2026-10-04','Receipt','REF-${n}','${a}','hash-${n}')`).join(';')+';'+lines.map((a,n)=>`insert into journal_entries(id,organization_id,branch_id,entry_number,entry_date,posting_date,reference_number,description,status,total_debit,total_credit) values('${id(40+n)}','${org}','${branch}','TEST-${n}','2026-10-04T12:00:00+03:00','2026-10-04T12:00:00+03:00','REF-${n}','Receipt','POSTED',abs(${a}),abs(${a}));insert into journal_entry_lines(id,journal_entry_id,account_id,debit,credit) values('${id(60+n)}','${id(40+n)}','${bankAccount}',greatest(${a},0),greatest(-(${a}),0)),('${id(70+n)}','${id(40+n)}','${expense}',greatest(-(${a}),0),greatest(${a},0))`).join(';'));
}
describe('Reviewed bank groups: real PostgreSQL transactions',{timeout:120000},()=>{
 beforeAll(async()=>{
  client=await state.pool.connect();await client.query(`create schema ${state.schema};set search_path to ${state.schema},public;`+tables.map(t=>`create table ${t}(like public.${t} including defaults including identity including constraints including indexes)`).join(';'));
  await client.query(fs.readFileSync('../../lib/db/migrations/20261004_bank_matching_groups.sql','utf8'));
 },120000);
 beforeEach(async()=>{
  await client.query('truncate '+tables.join(',')+' cascade');
  await client.query(`insert into accounts(id,organization_id,code,name_english,name_arabic,type) values('${bankAccount}','${org}','10200','Bank','Bank','ASSET'),('${expense}','${org}','50500','Fee','Fee','EXPENSE'),('${vat}','${org}','10400','Input VAT','Input VAT','ASSET');
   insert into bank_accounts(id,organization_id,branch_id,account_id,account_code,name) values('${bank}','${org}','${branch}','${bankAccount}','10200','QA bank');
   insert into bank_import_batches(id,organization_id,branch_id,bank_account_id,filename,file_hash,columns,raw_rows,row_count,created_by) values('${batch}','${org}','${branch}','${bank}','qa.csv','hash','[]','[]',10,'${actor}');`);
 });
 afterAll(async()=>{if(client){await client.query('ROLLBACK');await client.query(`set search_path to public;drop schema ${state.schema} cascade`);client.release();}},120000);
 it('confirms one-to-many, retries once, preserves history and safely unmatches',async()=>{
  await fixture(['100'],['40','60']);const body=request([{id:id(20),amount:'100'}],[{id:id(60),amount:'40'},{id:id(61),amount:'60'}]);
  const results=await Promise.all([createMatchingGroup(org,bank,branch,actor,body),createMatchingGroup(org,bank,branch,actor,body)]);
  expect(results[0].id).toBe(results[1].id);expect(results.filter(r=>r.alreadyCreated)).toHaveLength(1);
  await expect(client.query("update bank_matching_groups set reversed_at=now(),reversed_by=$1,reversal_reason='Uncoordinated unmatch' where id=$2",[actor,results[0].id])).rejects.toMatchObject({code:'23514'});
  expect((await client.query('select count(*)::int as n from journal_entry_lines where reconciled_at is not null')).rows[0].n).toBe(2);
  await expect(createMatchingGroup(org,bank,branch,actor,{...body,reason:'Different review'})).rejects.toThrow('different matching');
  await unmatchMatchingGroup(org,bank,branch,actor,String(results[0].id),'Reviewed unmatch',undefined);
  expect((await unmatchMatchingGroup(org,bank,branch,actor,String(results[0].id),'Reviewed unmatch',undefined)).alreadyUnmatched).toBe(true);
  expect((await client.query('select count(*)::int as n from bank_matching_allocations where active=false')).rows[0].n).toBe(3);
  expect((await client.query('select count(*)::int as n from journal_entry_lines where reconciled_at is not null')).rows[0].n).toBe(0);
  await expect(client.query('delete from bank_matching_groups')).rejects.toMatchObject({code:'23514'});
 });
 it('allocates partial many-to-one without marking an incomplete line reconciled',async()=>{
  await fixture(['40','60'],['100']);const first=await createMatchingGroup(org,bank,branch,actor,request([{id:id(20),amount:'40'}],[{id:id(60),amount:'40'}]));
  expect((await client.query('select reconciled_at from journal_entry_lines where id=$1',[id(60)])).rows[0].reconciled_at).toBeNull();
  expect((await matchingItems(org,bank,branch,'lines',1,25,'')).items[0].remaining).toBe('60.00');
  const second=await createMatchingGroup(org,bank,branch,actor,request([{id:id(21),amount:'60'}],[{id:id(60),amount:'60'}],91));
  expect((await client.query('select reconciled_at from journal_entry_lines where id=$1',[id(60)])).rows[0].reconciled_at).not.toBeNull();
  await unmatchMatchingGroup(org,bank,branch,actor,String(first.id),'Undo first portion',undefined);
  expect((await matchingItems(org,bank,branch,'lines',1,25,'')).items[0].remaining).toBe('40.00');
  expect((await client.query('select active from bank_matching_allocations where group_id=$1',[second.id])).rows.every((r:any)=>r.active)).toBe(true);
 });
 it('serializes competing allocations, blocks excess and keeps legacy matching away',async()=>{
  await fixture(['100'],['100']);const body=request([{id:id(20),amount:'60'}],[{id:id(60),amount:'60'}]);
  const results=await Promise.allSettled([createMatchingGroup(org,bank,branch,actor,body),createMatchingGroup(org,bank,branch,actor,{...body,requestKey:id(91)})]);
  expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
  expect((await autoMatchBank(org,bank,branch,actor)).matched).toBe(0);
  await expect(adjustBankTransaction(org,bank,branch,id(20),expense,actor)).rejects.toThrow('reviewed allocations');
  await expect(client.query("update bank_statement_transactions set status='MATCHED',matched_line_id=$1 where id=$2",[id(60),id(20)])).rejects.toMatchObject({code:'23514'});
 });
 it('posts explicit fee plus VAT, atomically reverses, and preserves posted journals',async()=>{
  await fixture(['100'],['111.50']);const body={...request([{id:id(20),amount:'100'}],[{id:id(60),amount:'111.50'}]),fee:{net:'10',vat:'1.50',expenseAccountId:expense,vatAccountId:vat,taxInvoiceReference:'BANK-TAX-001',date:'2026-10-04'}};
  const group=await createMatchingGroup(org,bank,branch,actor,body);
  expect(await matchingFeeTaxTotals(org,branch,new Date('2026-10-01'),new Date('2026-10-31'))).toEqual({net:1000n,vat:150n});
  expect((await client.query('select total_debit,total_credit from journal_entries where id=$1',[group.feeJournalId])).rows[0]).toEqual({total_debit:'11.50',total_credit:'11.50'});
  await expect(client.query('update journal_entry_lines set debit=999 where journal_entry_id=$1',[group.feeJournalId])).rejects.toMatchObject({code:'23514'});
  const result=await unmatchMatchingGroup(org,bank,branch,actor,String(group.id),'Reverse reviewed fee','2026-10-05');
  expect(await matchingFeeTaxTotals(org,branch,new Date('2026-10-01'),new Date('2026-10-31'))).toEqual({net:0n,vat:0n});
  expect(await matchingFeeTaxTotals(org,id(99),new Date('2026-10-01'),new Date('2026-10-31'))).toEqual({net:0n,vat:0n});
  expect(result.reversalJournalId).toBeTruthy();
  expect((await client.query("select sum(l.debit-l.credit)::text as net from journal_entry_lines l join journal_entries j on j.id=l.journal_entry_id where j.source_document_type in ('BANK_MATCH_FEE','BANK_MATCH_FEE_REVERSAL') and l.account_id=$1",[bankAccount])).rows[0].net).toBe('0.00');
  expect((await unmatchMatchingGroup(org,bank,branch,actor,String(group.id),'Reverse reviewed fee','2026-10-05')).alreadyUnmatched).toBe(true);
 });
 it('rolls back fee unmatch in a closed period and validates scope and currency',async()=>{
  await fixture(['100'],['110']);const group=await createMatchingGroup(org,bank,branch,actor,{...request([{id:id(20),amount:'100'}],[{id:id(60),amount:'110'}]),fee:{net:'10',vat:'0',expenseAccountId:expense,date:'2026-10-04'}});
  await client.query(`insert into bank_adjustment_period_locks(organization_id,branch_id,start_date,end_date,reason,actor_id) values('${org}','${branch}','2026-10-04','2026-10-04','Closed month','${actor}')`);
  await expect(unmatchMatchingGroup(org,bank,branch,actor,String(group.id),'Reverse locked fee','2026-10-05')).rejects.toThrow('period is closed');
  expect((await client.query('select reversed_at from bank_matching_groups where id=$1',[group.id])).rows[0].reversed_at).toBeNull();
  await expect(createMatchingGroup(id(99),bank,branch,actor,request([{id:id(20),amount:'100'}],[{id:id(60),amount:'100'}]))).rejects.toThrow();
  await expect(createMatchingGroup(org,bank,id(99),actor,request([{id:id(20),amount:'100'}],[{id:id(60),amount:'100'}]))).rejects.toThrow();
  await expect(client.query("update bank_accounts set currency='USD' where id=$1",[bank])).rejects.toMatchObject({code:'23514'});
  await client.query(`insert into accounts(id,organization_id,code,name_english,name_arabic,type) values('${id(98)}','${org}','10298','USD','USD','ASSET');insert into bank_accounts(id,organization_id,account_id,account_code,name,currency) values('${id(99)}','${org}','${id(98)}','10298','USD bank','USD')`);
  const {db}=await import('@workspace/db');await expect(requireImportBank(db,org,id(99),branch)).rejects.toThrow('Foreign-currency');
 });
});
