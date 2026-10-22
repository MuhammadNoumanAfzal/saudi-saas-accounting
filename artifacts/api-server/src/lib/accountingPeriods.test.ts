import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { PgDialect } from 'drizzle-orm/pg-core';
import { randomUUID } from 'node:crypto';
import { periodAction, periodFailure } from './accountingPeriods';
const state=vi.hoisted(()=>({pool:null as any,client:null as any,schema:'period_service_qa_'+Date.now().toString(16)}));
vi.mock('@workspace/db',async original=>{
 const actual=await original<any>();state.pool=actual.pool;
 const execute=async(q:any)=>{const query=new PgDialect().sqlToQuery(q);return state.client.query(query.sql,query.params);};
 return {...actual,db:{execute,transaction:async(fn:any)=>{await state.client.query('begin');try{const result=await fn({execute});await state.client.query('commit');return result;}catch(e){await state.client.query('rollback');throw e;}}}};
});
const org=randomUUID(),foreign=randomUUID(),owner=randomUUID(),accountant=randomUUID(),branch=randomUUID();
const action=(kind:'create'|'review'|'close'|'reopen',id?:string,body:any={},role='owner',key=randomUUID())=>periodAction({org,branch:null,actor:role==='accountant'?accountant:owner,role,action:kind,id,requestKey:key,body:{reason:'Reviewed QA action',...body}});
describe('Period actions and close checklist',{timeout:120000},()=>{
 beforeAll(async()=>{
  state.client=await state.pool.connect();
  const tables=['organizations','users','organization_branches','organization_memberships','invoices','purchase_bills','expenses','journal_entries','journal_entry_lines','bank_accounts','zatca_submission_items','recurring_invoice_runs','recurring_invoice_schedules'];
  await state.client.query(`create schema ${state.schema};set search_path to ${state.schema},public;`+tables.map(t=>`create table ${t}(like public.${t} including defaults including constraints including indexes)`).join(';'));
  await state.client.query(readFileSync('../../lib/db/migrations/20261004_accounting_periods.sql','utf8'));
  await state.client.query("insert into organizations(id,legal_name_english) values($1,'QA'),($2,'Foreign')",[org,foreign]);
  await state.client.query("insert into users(id,clerk_user_id,email,display_name) values($1::uuid,$1::text,'owner@example.test','Owner'),($2::uuid,$2::text,'accountant@example.test','Accountant')",[owner,accountant]);
  await state.client.query("insert into organization_branches(id,organization_id,code,name_english) values($1,$2,'QA','QA')",[branch,org]);
  await state.client.query("insert into organization_memberships(organization_id,user_id,role,status) values($1,$2,'owner','ACTIVE'),($1,$3,'accountant','ACTIVE')",[org,owner,accountant]);
 },120000);
 afterAll(async()=>{
  if(state.client){await state.client.query('rollback');await state.client.query('set search_path to public');
   if(!/^period_service_qa_[a-f0-9]+$/.test(state.schema))throw new Error('Invalid cleanup scope');
   await state.client.query(`drop schema ${state.schema} cascade`);state.client.release();}
 },120000);
 it('replays requests exactly, rejects changed payloads and requires an accountant',async()=>{
  const key=randomUUID(),body={name:'January',startDate:'2026-01-01',endDate:'2026-01-31'};
  const p:any=await action('create',undefined,body,'owner',key);
  expect((await action('create',undefined,body,'owner',key) as any).id).toBe(p.id);
  await expect(action('create',undefined,{...body,name:'Changed'},'owner',key)).rejects.toThrow('different details');
  await expect(action('review',p.id,{version:1})).rejects.toThrow('Your role');
  await action('review',p.id,{version:1},'accountant');
  await action('close',p.id,{version:2});
  await expect(action('reopen',p.id,{version:3},'accountant')).rejects.toThrow('Your role');
  expect((await action('reopen',p.id,{version:3}) as any).reviewed_by).toBeNull();
  await expect(action('close',p.id,{version:3})).rejects.toThrow('Period changed');
  expect((await state.client.query('select count(*)::int n from accounting_period_events where period_id=$1',[p.id])).rows[0].n).toBe(4);
 });
 it('requires advisory warnings to be acknowledged and leaves the close atomic',async()=>{
  const p:any=await action('create',undefined,{name:'February',startDate:'2026-02-01',endDate:'2026-02-28'});
  await state.client.query("insert into journal_entries(organization_id,branch_id,entry_number,description,entry_date,posting_date,status) values($1,$2,'DRAFT-QA','QA draft','2026-02-15','2026-02-15','DRAFT')",[org,branch]);
  await action('review',p.id,{version:1},'accountant');
  await expect(action('close',p.id,{version:2})).rejects.toThrow('acknowledge');
  expect((await state.client.query('select status from accounting_periods where id=$1',[p.id])).rows[0].status).toBe('REVIEWED');
  await action('close',p.id,{version:2,acknowledgeWarnings:true});
 });
 it('rejects foreign period references and invalid dates',async()=>{
  const p:any=await action('create',undefined,{name:'March',startDate:'2026-03-01',endDate:'2026-03-31'});
  await expect(periodAction({org:foreign,branch:null,actor:owner,role:'owner',action:'review',id:p.id,requestKey:randomUUID(),body:{reason:'Foreign period attempt',version:1}})).rejects.toThrow('Your role');
  await expect(periodAction({org:foreign,branch:null,actor:owner,role:'owner',action:'close',id:p.id,requestKey:randomUUID(),body:{reason:'Foreign period attempt',version:1}})).rejects.toThrow('not found');
  await expect(action('create',undefined,{name:'Bad date',startDate:'2026-02-30',endDate:'2026-03-01'})).rejects.toThrow();
 });
 it('normalizes nested database lock and serialization failures without leaking SQL',()=>{
  expect(periodFailure({cause:{message:'ACCOUNTING_PERIOD_CLOSED: January is closed'}})).toMatchObject({statusCode:409,code:'ACCOUNTING_PERIOD_CLOSED'});
  expect(periodFailure({cause:{code:'40001',message:'internal query'}})).toMatchObject({statusCode:409,code:'ACCOUNTING_RETRY_REQUIRED'});
 });
});
