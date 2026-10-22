import express from 'express';
import request from 'supertest';
import {beforeEach,describe,it,expect,vi} from 'vitest';
import router from './approvals';
import {enforcePlanFeature} from '../middlewares/planFeature';
import {submitApproval,decideApproval,postApprovalDocument} from '../lib/documentApprovals';
import {pool} from '@workspace/db';
const org='93000000-0000-4000-8000-000000000001',branch='93000000-0000-4000-8000-000000000002',id='93000000-0000-4000-8000-000000000003';
const state=vi.hoisted(()=>({premium:true}));
vi.mock('../middlewares/auth',()=>({requireAuthentication:(req:any,res:any,next:any)=>req.header('x-user')?next():res.status(401).json({error:'Unauthorized'}),getOrCreateLocalUser:async(req:any)=>req.header('x-user')?{id:req.header('x-user')}:null,getMembership:async(user:string,o:string)=>o===org?{role:user,status:'ACTIVE',branchId:branch}:null}));
vi.mock('../lib/branchScope',()=>({getActiveBranchId:async()=>branch}));
vi.mock('../lib/planAccess',()=>({loadPlanAccess:async()=>({active:true,planKey:state.premium?'premium':'plus',features:state.premium?['approval_workflows']:[],modules:['accounting'],grandfathered:[]})}));
vi.mock('../lib/documentApprovals',async original=>({...await original<any>(),submitApproval:vi.fn(async()=>({id})),decideApproval:vi.fn(async()=>({id})),postApprovalDocument:vi.fn(async()=>({id}))}));
vi.mock('@workspace/db',async original=>({...await original<any>(),pool:{query:vi.fn(async()=>({rows:[{total:0}]}))}}));
const app=express();app.use(express.json());app.use('/organizations/:organizationId',enforcePlanFeature);app.use(router);
const url='/organizations/'+org+'/approvals';
beforeEach(()=>{state.premium=true;vi.clearAllMocks();});
describe('Approval API authorization and pagination',()=>{
 it('blocks anonymous, foreign organizations and lower plans without document queries',async()=>{
  expect((await request(app).get(url)).status).toBe(401);expect((await request(app).get(url.replace(org,id)).set('x-user','owner')).status).toBe(403);
  state.premium=false;expect((await request(app).get(url).set('x-user','owner')).status).toBe(403);expect((await request(app).post(url+'/BILL/'+id+'/submit').set('x-user','owner')).status).toBe(403);
  expect(pool.query).not.toHaveBeenCalled();expect(submitApproval).not.toHaveBeenCalled();
 });
 it('blocks viewer and sales access and purchasing journal/approval actions',async()=>{
  for(const role of ['viewer','sales'])expect((await request(app).get(url).set('x-user',role)).status).toBe(403);
  expect((await request(app).post(url+'/JOURNAL/'+id+'/submit').set('x-user','purchasing')).status).toBe(403);
  expect((await request(app).post(url+'/BILL/'+id+'/approve').set('x-user','purchasing').send({requestId:id})).status).toBe(403);
  expect(decideApproval).not.toHaveBeenCalled();
 });
 it('uses the server branch and requires the current approval round ID',async()=>{
  expect((await request(app).post(url+'/BILL/'+id+'/submit').set('x-user','purchasing').send({branchId:id})).status).toBe(200);
  expect(submitApproval).toHaveBeenCalledWith(org,branch,'BILL',id,'purchasing');
  expect((await request(app).post(url+'/BILL/'+id+'/approve').set('x-user','accountant').send({})).status).toBe(400);
  expect((await request(app).post(url+'/BILL/'+id+'/approve').set('x-user','accountant').send({requestId:id})).status).toBe(200);
  expect(decideApproval).toHaveBeenCalledWith(org,branch,'BILL',id,'accountant','APPROVE',undefined,id);
 });
 it('bounds pagination and restricts policy configuration to administrators',async()=>{
  for(const query of ['page=0','pageSize=1000','status=INVALID'])expect((await request(app).get(url+'?'+query).set('x-user','owner')).status).toBe(400);
  expect((await request(app).put(url+'/policies').set('x-user','accountant').send({})).status).toBe(403);
  expect((await request(app).put(url+'/policies').set('x-user','owner').send({kind:'BILL',currency:'SAR',threshold:'0.001',approverIds:[id],preventSelf:true,enabled:true})).status).toBe(400);
  expect(postApprovalDocument).not.toHaveBeenCalled();
 });
});
