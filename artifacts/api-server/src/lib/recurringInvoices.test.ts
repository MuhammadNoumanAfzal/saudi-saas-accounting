import {beforeAll,beforeEach,afterAll,describe,it,expect,vi} from 'vitest';
import {pool} from '@workspace/db';
import {processRecurringJob,createRecurringSchedule,changeRecurringState} from './recurringInvoices';
const state=vi.hoisted(()=>({client:null as any,realPool:null as any,allowed:true}));
vi.mock('./planAccess',()=>({loadPlanAccess:async()=>({active:state.allowed,features:state.allowed?['recurring_invoices']:[],modules:['sales']})}));
vi.mock('@workspace/db',async original=>{
 const actual=await original<any>();state.realPool=actual.pool;
 return {...actual,pool:{query:(...args:any[])=>state.client.query(...args),connect:async()=>new Proxy(state.client,{get(target,key){if(key==='release')return ()=>{};const value=target[key];return typeof value==='function'?value.bind(target):value;}})}};
});
const org='91000000-0000-4000-8000-000000000001',branch='91000000-0000-4000-8000-000000000002',customer='91000000-0000-4000-8000-000000000003',actor='91000000-0000-4000-8000-000000000004',key='91000000-0000-4000-8000-000000000005';
const schema='recurring_qa_'+Date.now().toString(16);
const tables=['business_parties','party_roles','organization_branches','organization_memberships','invoices','invoice_items','invoice_sequence_counters','recurring_invoice_schedules','recurring_invoice_runs','recurring_invoice_events'];
const body=()=>({creationKey:key,title:'Monthly support',frequency:'MONTHLY',startDate:'2026-01-31',endDate:'2026-03-31',dueDays:30,template:{customerId:customer,currency:'SAR',invoiceType:'STANDARD',items:[{description:'Support',quantity:'1',unitPrice:'10.25',taxCategory:'STANDARD'}]}});
describe('Durable recurring draft generation',{timeout:120000},()=>{
 beforeAll(async()=>{
  state.client=await state.realPool.connect();
  await state.client.query(`create schema ${schema};set search_path to ${schema},public;`+tables.map(t=>`create table ${t}(like public.${t} including defaults including constraints including indexes)`).join(';'));
  await state.client.query('create trigger validate_owner before insert or update on recurring_invoice_schedules for each row execute function public.validate_recurring_ownership()');
 },60000);
 beforeEach(async()=>{
  state.allowed=true;await state.client.query('truncate '+tables.join(','));
  await state.client.query(`insert into organization_branches(id,organization_id,code,name_english) values($1,$2,'HQ','HQ');`,[branch,org]);
  await state.client.query(`insert into business_parties(id,organization_id,branch_id,display_name) values($1,$2,$3,'Test customer')`,[customer,org,branch]);
  await state.client.query(`insert into party_roles(organization_id,party_id,role,party_number) values($1,$2,'customer','C-1')`,[org,customer]);
  await state.client.query(`insert into organization_memberships(organization_id,user_id,role,status,branch_id) values($1,$2,'accountant','ACTIVE',$3)`,[org,actor,branch]);
 });
 afterAll(async()=>{if(state.client){await state.client.query('ROLLBACK');await state.client.query(`set search_path to public;drop schema ${schema} cascade`);state.client.release();}});
 const job=async(today='2026-01-31',client=state.client)=>{await client.query('BEGIN');try{const result=await processRecurringJob(client,today);await client.query('COMMIT');return result;}catch(e){await client.query('ROLLBACK');throw e;}};
 it('creates once, keeps month-end anchor, catches up missed runs and completes inclusively',async()=>{
  const first=await createRecurringSchedule(org,branch,actor,body());expect((await createRecurringSchedule(org,branch,actor,body())).id).toBe(first.id);
  await expect(createRecurringSchedule(org,branch,actor,{...body(),title:'Different'})).rejects.toThrow('different');
  expect(await job('2026-03-31')).toBe(true);expect(await job('2026-03-31')).toBe(true);expect(await job('2026-03-31')).toBe(true);expect(await job('2026-03-31')).toBe(false);
  expect((await state.client.query('select scheduled_date::text as date from recurring_invoice_runs order by scheduled_date')).rows.map((r:any)=>r.date)).toEqual(['2026-01-31','2026-02-28','2026-03-31']);
  const invoices=(await state.client.query('select status,total_amount,zatca_qr_code from invoices')).rows;
  expect(invoices).toHaveLength(3);expect(invoices.every((i:any)=>i.status==='DRAFT'&&i.total_amount==='11.79'&&i.zatca_qr_code===null)).toBe(true);
  expect((await state.client.query('select status,next_run from recurring_invoice_schedules')).rows[0]).toEqual({status:'COMPLETED',next_run:null});
 });
 it('locks concurrent claims and rolls back a crashed generation before retrying',async()=>{
  const created=await createRecurringSchedule(org,branch,actor,body());const other=await state.realPool.connect();
  try{
   await other.query(`set search_path to ${schema},public`);await state.client.query('BEGIN');
   await state.client.query('select id from recurring_invoice_schedules where id=$1 for update',[created.id]);
   await other.query('BEGIN');expect(await processRecurringJob(other,'2026-01-31')).toBe(false);await other.query('COMMIT');
   expect(await processRecurringJob(state.client,'2026-01-31')).toBe(true);await state.client.query('ROLLBACK');
   expect((await state.client.query('select count(*)::int as n from invoices')).rows[0].n).toBe(0);
   await job();expect(await job()).toBe(false);
   expect((await state.client.query('select count(*)::int as n from invoices')).rows[0].n).toBe(1);
   await expect(state.client.query("insert into recurring_invoice_runs(schedule_id,organization_id,scheduled_date,status,error_message) values($1,$2,'2026-01-31','FAILED','duplicate')",[created.id,org])).rejects.toThrow();
  }finally{await state.client.query('ROLLBACK');await other.query('ROLLBACK');await other.query('set search_path to public');other.release();}
 });
 it('retains failed runs with backoff, resumes after permissions recover and preserves cancelled drafts',async()=>{
  const created=await createRecurringSchedule(org,branch,actor,body());state.allowed=false;await job();
  expect((await state.client.query('select status,attempts,error_message from recurring_invoice_runs')).rows[0]).toMatchObject({status:'FAILED',attempts:1});
  expect(await job()).toBe(false);expect((await state.client.query('select count(*)::int as n from invoices')).rows[0].n).toBe(0);
  await changeRecurringState(org,branch,actor,created.id,'pause');state.allowed=true;expect(await job()).toBe(false);
  await changeRecurringState(org,branch,actor,created.id,'resume');await job();
  expect((await state.client.query('select status,attempts from recurring_invoice_runs')).rows[0]).toEqual({status:'SUCCEEDED',attempts:2});
  await changeRecurringState(org,branch,actor,created.id,'cancel');expect(await job('2026-03-31')).toBe(false);
  await expect(changeRecurringState(org,branch,actor,created.id,'resume')).rejects.toThrow('cannot restart');
  expect((await state.client.query('select count(*)::int as n from invoices')).rows[0].n).toBe(1);
 });
 it('rejects cross-scope customers, inactive branches and automatic submission options',async()=>{
  await expect(createRecurringSchedule(org,null,actor,body())).rejects.toThrow('customer');
  await expect(createRecurringSchedule(org,branch,actor,{...body(),autoEmail:true})).rejects.toThrow('drafts only');
  await expect(createRecurringSchedule(org,branch,actor,{...body(),autoSubmitZatca:true})).rejects.toThrow('drafts only');
  await state.client.query("update organization_branches set status='INACTIVE'");
  await expect(createRecurringSchedule(org,branch,actor,body())).rejects.toThrow('customer');
 });
 it('copies an existing invoice template and rechecks creator roles before another occurrence',async()=>{
  const first=await createRecurringSchedule(org,branch,actor,body());await job();
  const invoice=(await state.client.query('select id from invoices')).rows[0].id;
  const copied=await createRecurringSchedule(org,branch,actor,{creationKey:'91000000-0000-4000-8000-000000000009',title:'Copied template',frequency:'MONTHLY',startDate:'2026-11-30',sourceInvoiceId:invoice,dueDays:15});
  const template=(await state.client.query('select template from recurring_invoice_schedules where id=$1',[copied.id])).rows[0].template;
  expect(template).toMatchObject({customerId:customer,currency:'SAR',dueDays:15,totalAmount:'11.79'});expect(template.items).toHaveLength(1);
  await state.client.query("update organization_memberships set role='viewer'");await job('2026-02-28');
  expect((await state.client.query("select status,error_message from recurring_invoice_runs where schedule_id=$1 and scheduled_date='2026-02-28'",[first.id])).rows[0]).toMatchObject({status:'FAILED',error_message:'Schedule creator no longer has permission for this branch.'});
  expect((await state.client.query('select count(*)::int as n from invoices')).rows[0].n).toBe(1);
 });
});
