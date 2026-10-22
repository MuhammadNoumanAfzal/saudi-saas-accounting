import express from 'express';
import request from 'supertest';
import {beforeEach,describe,it,expect,vi} from 'vitest';
import router from './recurringInvoices';
import {enforcePlanFeature} from '../middlewares/planFeature';
import {createRecurringSchedule,changeRecurringState} from '../lib/recurringInvoices';
import {pool} from '@workspace/db';
const org='92000000-0000-4000-8000-000000000001',branch='92000000-0000-4000-8000-000000000002',id='92000000-0000-4000-8000-000000000003';
const state=vi.hoisted(()=>({plus:true}));
vi.mock('../middlewares/auth',()=>({
 requireAuthentication:(req:any,res:any,next:any)=>req.header('x-user')?next():res.status(401).json({error:'Unauthorized'}),
 getOrCreateLocalUser:async(req:any)=>req.header('x-user')?{id:req.header('x-user')}:null,
 getMembership:async(user:string,o:string)=>o===org?{role:user,status:'ACTIVE',branchId:branch}:null,
}));
vi.mock('../lib/branchScope',()=>({getActiveBranchId:async()=>branch}));
vi.mock('../lib/planAccess',()=>({loadPlanAccess:async()=>({active:true,planKey:state.plus?'plus':'starter',features:state.plus?['recurring_invoices']:[],modules:['sales'],grandfathered:[]})}));
vi.mock('../lib/recurringInvoices',()=>({recurringRoles:['owner','admin','accountant','sales'],createRecurringSchedule:vi.fn(async()=>({id})),changeRecurringState:vi.fn(async()=>({status:'PAUSED'}))}));
vi.mock('@workspace/db',async original=>({...await original<any>(),pool:{query:vi.fn(async()=>({rows:[{total:0}]}))}}));
const app=express();app.use(express.json());app.use('/organizations/:organizationId',enforcePlanFeature);app.use(router);
const url='/organizations/'+org+'/recurring-invoices';
beforeEach(()=>{state.plus=true;vi.mocked(createRecurringSchedule).mockClear();vi.mocked(changeRecurringState).mockClear();vi.mocked(pool.query).mockClear();});
describe('Recurring API plan, role and scope enforcement',()=>{
 it('rejects anonymous and foreign-organization requests without schedule queries',async()=>{
  expect((await request(app).get(url)).status).toBe(401);
  expect((await request(app).get(url.replace(org,id)).set('x-user','owner')).status).toBe(403);expect(pool.query).not.toHaveBeenCalled();
 });
 it('blocks Starter across schedules, templates, history and state changes',async()=>{
  state.plus=false;
  for(const suffix of ['', '/templates','/'+id+'/history'])expect((await request(app).get(url+suffix).set('x-user','owner')).status).toBe(403);
  expect((await request(app).post(url).set('x-user','owner').send({creationKey:id})).status).toBe(403);
  expect((await request(app).post(url+'/'+id+'/state').set('x-user','owner').send({action:'resume'})).status).toBe(403);
  expect(createRecurringSchedule).not.toHaveBeenCalled();expect(changeRecurringState).not.toHaveBeenCalled();
 });
 it('allows read-only history but denies viewer/purchasing mutations',async()=>{
  for(const role of ['viewer','purchasing'])expect((await request(app).post(url).set('x-user',role).send({creationKey:id})).status).toBe(403);
  expect(createRecurringSchedule).not.toHaveBeenCalled();
 });
 it('requires idempotency IDs and bounded pagination',async()=>{
  expect((await request(app).post(url).set('x-user','owner').send({})).status).toBe(400);
  expect((await request(app).get(url+'?pageSize=101').set('x-user','viewer')).status).toBe(400);
  expect((await request(app).get(url+'?status=BAD').set('x-user','viewer')).status).toBe(400);expect(pool.query).not.toHaveBeenCalled();
 });
 it('passes server-resolved organization, branch and actor to schedule mutations',async()=>{
  const body={creationKey:id,sourceInvoiceId:id,title:'Schedule'};
  expect((await request(app).post(url).set('x-user','sales').send(body)).status).toBe(200);
  expect(createRecurringSchedule).toHaveBeenCalledWith(org,branch,'sales',body);
  expect((await request(app).post(url+'/'+id+'/state').set('x-user','accountant').send({action:'pause',branchId:id})).status).toBe(200);
  expect(changeRecurringState).toHaveBeenCalledWith(org,branch,'accountant',id,'pause');
 });
});
