import express from 'express';
import request from 'supertest';
import {beforeEach,describe,it,expect,vi} from 'vitest';
import router from './zatcaBulk';
import {enforcePlanFeature} from '../middlewares/planFeature';
import {enqueueSubmissions,submissionPreflight,recoverSubmission} from '../lib/zatcaSubmission';
import {pool} from '@workspace/db';
const org='94000000-0000-4000-8000-000000000001',branch='94000000-0000-4000-8000-000000000002',id='94000000-0000-4000-8000-000000000003';
const state=vi.hoisted(()=>({premium:true}));
vi.mock('../middlewares/auth',()=>({
 requireAuthentication:(req:any,res:any,next:any)=>req.header('x-user')?next():res.status(401).json({error:'Unauthorized'}),
 getOrCreateLocalUser:async(req:any)=>req.header('x-user')?{id:req.header('x-user')}:null,
 getMembership:async(user:string,o:string)=>o===org?{role:user,status:'ACTIVE',branchId:branch}:null,
}));
vi.mock('../lib/branchScope',()=>({getActiveBranchId:async()=>branch}));
vi.mock('../lib/planAccess',()=>({loadPlanAccess:async()=>({active:true,planKey:state.premium?'premium':'plus',features:state.premium?['basic_zatca','bulk_zatca']:['basic_zatca'],modules:['zatca'],grandfathered:[]})}));
vi.mock('../lib/zatcaSubmission',async original=>({...await original<any>(),enqueueSubmissions:vi.fn(async()=>({id})),submissionPreflight:vi.fn(async()=>({})),recoverSubmission:vi.fn(async()=>({queued:true}))}));
vi.mock('@workspace/db',async original=>({...await original<any>(),pool:{query:vi.fn(async()=>({rows:[{total:0}]}))}}));
const app=express();app.use(express.json());app.use('/organizations/:organizationId',enforcePlanFeature);app.use(router);
const url='/organizations/'+org+'/zatca/bulk';
beforeEach(()=>{state.premium=true;vi.clearAllMocks();});
describe('Bulk ZATCA authorization and request bounds',()=>{
 it('denies anonymous and foreign organizations without financial queries',async()=>{
  expect((await request(app).get(url+'/jobs?envMode=sandbox')).status).toBe(401);
  expect((await request(app).get(url.replace(org,id)+'/jobs?envMode=sandbox').set('x-user','owner')).status).toBe(403);
  expect(pool.query).not.toHaveBeenCalled();
 });
 it('enforces Premium on reads and mutations, including recovery',async()=>{
  state.premium=false;
  for(const suffix of ['/candidates','/jobs','/jobs/'+id,'/items/'+id+'/logs'])expect((await request(app).get(url+suffix+'?envMode=sandbox').set('x-user','owner')).status).toBe(403);
  expect((await request(app).post(url+'/jobs').set('x-user','owner').send({})).status).toBe(403);
  expect((await request(app).post(url+'/items/'+id+'/retry').set('x-user','owner').send({})).status).toBe(403);
  expect(enqueueSubmissions).not.toHaveBeenCalled();expect(recoverSubmission).not.toHaveBeenCalled();
 });
 it('prevents viewer and purchasing mutations',async()=>{
  for(const role of ['viewer','purchasing'])expect((await request(app).post(url+'/jobs').set('x-user',role).send({invoiceIds:[id],envMode:'sandbox',creationKey:id})).status).toBe(403);
  expect(enqueueSubmissions).not.toHaveBeenCalled();
 });
 it('rejects oversized selections, missing keys, unknown environments and invalid pagination',async()=>{
  for(const body of [{invoiceIds:Array(51).fill(id),creationKey:id,envMode:'sandbox'},{invoiceIds:[id],envMode:'sandbox'},{invoiceIds:[id],creationKey:id,envMode:'bogus'}])expect((await request(app).post(url+'/jobs').set('x-user','owner').send(body)).status).toBe(400);
  expect((await request(app).get(url+'/jobs?envMode=sandbox&page=0').set('x-user','owner')).status).toBe(400);
  expect(enqueueSubmissions).not.toHaveBeenCalled();
 });
 it('passes server-resolved branch and actor, ignoring client ownership fields',async()=>{
  const body={invoiceIds:[id],creationKey:id,envMode:'sandbox',branchId:id,organizationId:id};
  expect((await request(app).post(url+'/jobs').set('x-user','accountant').send(body)).status).toBe(200);
  expect(submissionPreflight).toHaveBeenCalledWith(org,branch,id,'sandbox','accountant','BULK');
  expect(enqueueSubmissions).toHaveBeenCalledWith(org,branch,'sandbox','accountant',[id],id);
 });
});
