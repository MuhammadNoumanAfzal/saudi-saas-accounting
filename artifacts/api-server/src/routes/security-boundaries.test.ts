import {beforeEach,describe,it,expect,vi} from 'vitest';
import express from 'express';
import request from 'supertest';
const m=vi.hoisted(()=>({member:null as any,access:true,admin:null as any,profile:null as any,download:vi.fn(),upload:vi.fn(),insert:vi.fn()}));
vi.mock('../middlewares/moduleEntitlement',()=>({requireModule:()=>((_req:any,res:any,next:any)=>{
 if(!m.member||m.member.status!=='ACTIVE'||!m.access)return res.status(403).json({error:'Organization or module access denied'});
 res.locals.partyMembership=m.member;next();
})}));
vi.mock('../middlewares/auth',()=>({
 requireAuthentication:(req:any,res:any,next:any)=>req.header('x-auth')?next():res.status(401).json({error:'Unauthorized'}),
 getAuthenticatedClerkUserId:(req:any)=>req.header('x-auth')?'user_self':null,
 getOrCreateLocalUser:async(req:any)=>req.header('x-auth')?{id:'20000000-0000-4000-8000-000000000001',clerkUserId:'user_self',email:'owner@example.test'}:null,
 getMembership:async()=>m.member
}));
vi.mock('@clerk/express',()=>({clerkClient:{users:{getUser:async()=>m.profile}}}));
vi.mock('../lib/objectStorage',()=>({ObjectNotFoundError:class extends Error{},ObjectStorageService:class {getObjectEntityFile=m.download;getObjectEntityUploadURL=m.upload;}}));
vi.mock('@workspace/db',async original=>{
 const actual=await original<any>();
 return {...actual,db:{select:()=>({from:()=>({where:()=>({limit:async()=>[m.admin]})})}),insert:(...args:any[])=>{m.insert(...args);return {values:()=>({onConflictDoNothing:async()=>{}})}}}};
});
import storage from './storage';
import foundation from './foundation';
import platform from './platformAdmin';
import audit from './auditLogs';
const app=express();app.use(express.json(),storage,foundation,platform,audit);
const org='20000000-0000-4000-8000-000000000010';
describe('Scoped legacy and platform security boundaries',()=>{
 beforeEach(()=>{vi.clearAllMocks();m.member=null;m.access=true;m.admin=null;m.profile={primaryEmailAddress:{emailAddress:'owner@example.test',verification:{status:'verified'}}};});
 it('fails closed for anonymous and authenticated unregistered private objects',async()=>{
  expect((await request(app).get('/storage/objects/uploads/file')).status).toBe(401);
  expect((await request(app).get('/storage/objects/uploads/file').set('x-auth','yes')).status).toBe(403);
  expect(m.download).not.toHaveBeenCalled();
 });
 it('never mints unscoped upload URLs',async()=>{
  expect((await request(app).post('/storage/uploads/request-url').set('x-auth','yes').send({name:'invoice.pdf',size:100,contentType:'application/pdf'})).status).toBe(503);
  expect(m.upload).not.toHaveBeenCalled();
 });
 it('blocks unsafe legacy membership mutation entry points before database access',async()=>{
  for(const method of ['post','patch','delete'] as const){
   const path='/organizations/'+org+'/members'+(method==='post'?'':'/20000000-0000-4000-8000-000000000011');
   expect((await request(app)[method](path).set('x-auth','yes').send({role:'owner'})).status).toBe(410);
  }expect(m.insert).not.toHaveBeenCalled();
 });
 it('denies foreign, inactive and insufficient-role legacy member reads',async()=>{
  for(const member of [null,{role:'owner',status:'SUSPENDED'},{role:'viewer',status:'ACTIVE'},{role:'sales',status:'ACTIVE'}]){
   m.member=member;expect((await request(app).get('/organizations/'+org+'/members').set('x-auth','yes')).status).toBe(403);
  }
 });
 it('denies organization reads and changes by inactive memberships',async()=>{
  m.member={role:'owner',status:'SUSPENDED'};
  expect((await request(app).get('/organizations/'+org).set('x-auth','yes')).status).toBe(403);
  expect((await request(app).patch('/organizations/'+org).set('x-auth','yes').send({legalNameEnglish:'No change'})).status).toBe(403);
 });
 it('does not turn organization ownership into platform administration',async()=>{
  m.member={role:'owner',status:'ACTIVE'};
  expect((await request(app).get('/platform-admin/me').set('x-auth','yes')).status).toBe(403);
 });
 it('requires a live verified email and a correctly bound active platform account',async()=>{
  m.profile.primaryEmailAddress.verification.status='unverified';
  expect((await request(app).get('/platform-admin/me').set('x-auth','yes')).status).toBe(403);
  m.profile.primaryEmailAddress.verification.status='verified';m.admin={status:'ACTIVE',userId:'foreign'};
  expect((await request(app).get('/platform-admin/me').set('x-auth','yes')).status).toBe(403);
  m.admin={status:'SUSPENDED',userId:'20000000-0000-4000-8000-000000000001'};
  expect((await request(app).get('/platform-admin/me').set('x-auth','yes')).status).toBe(403);
 });
 it('delegates audit aliases to the guarded router and rejects branch-wide leaks',async()=>{
  for(const member of [{role:'sales',status:'ACTIVE'},{role:'purchasing',status:'ACTIVE'},{role:'accountant',status:'ACTIVE',branchId:org},{role:'owner',status:'SUSPENDED'}]){
   m.member=member;expect((await request(app).get('/organizations/'+org+'/audit-logs').set('x-auth','yes')).status).toBe(403);
  }
  m.member={role:'owner',status:'ACTIVE'};
  expect((await request(app).get('/organizations/'+org+'/audit-logs?pageSize=101').set('x-auth','yes')).status).toBe(400);
  m.access=false;
  expect((await request(app).get('/organizations/'+org+'/audit-logs?pageSize=101').set('x-auth','yes')).status).toBe(403);
 });
});
