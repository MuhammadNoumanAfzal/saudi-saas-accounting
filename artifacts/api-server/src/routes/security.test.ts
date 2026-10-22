import {beforeEach,describe,it,expect,vi} from 'vitest';
import express from 'express';
import request from 'supertest';
const mocks=vi.hoisted(()=>({list:vi.fn(),revoke:vi.fn(),execute:vi.fn(),audit:[] as any[]}));
vi.mock('@clerk/express',()=>({getAuth:()=>({userId:'user_self',sessionId:'sess_current'}),clerkClient:{sessions:{getSessionList:mocks.list,revokeSession:mocks.revoke}}}));
vi.mock('@workspace/db',()=>({db:{execute:mocks.execute}}));
vi.mock('../middlewares/auth',()=>({requireAuthentication:(req:any,res:any,next:any)=>req.header('x-test-auth')?next():res.status(401).json({error:'Unauthorized'}),getOrCreateLocalUser:async()=>({id:'20000000-0000-4000-8000-000000000001'})}));
vi.mock('../middlewares/rateLimit',()=>({rateLimit:()=>((_req:any,_res:any,next:any)=>next())}));
import router from './security';
const app=express();app.use(express.json(),router);
describe('Self-service Clerk session controls',()=>{
 beforeEach(()=>{vi.clearAllMocks();mocks.audit=[];mocks.execute.mockResolvedValue({rows:[]});mocks.list.mockResolvedValue({data:[{id:'sess_current',status:'active',lastActiveAt:1,createdAt:1},{id:'sess_other',status:'active',lastActiveAt:2,createdAt:1}],totalCount:2});mocks.revoke.mockResolvedValue({status:'revoked'});});
 it('denies unauthenticated access',async()=>{expect((await request(app).get('/security/sessions')).status).toBe(401);expect(mocks.list).not.toHaveBeenCalled();});
 it('lists only the authenticated user with bounded pagination and no tokens',async()=>{
  const r=await request(app).get('/security/sessions?page=2').set('x-test-auth','yes');
  expect(r.status).toBe(200);expect(mocks.list).toHaveBeenCalledWith({userId:'user_self',status:'active',limit:25,offset:25});
  expect(r.headers['cache-control']).toBe('private, no-store');expect(r.body.items[0].current).toBe(true);
 });
 it('requires an explicit current-session choice',async()=>{const r=await request(app).post('/security/sessions/revoke').set('x-test-auth','yes').send({});expect(r.status).toBe(400);expect(mocks.revoke).not.toHaveBeenCalled();});
 it('preserves current session only on explicit choice and ignores caller user ids',async()=>{
  const r=await request(app).post('/security/sessions/revoke').set('x-test-auth','yes').send({preserveCurrent:true,userId:'foreign'});
  expect(r.body).toMatchObject({revoked:1,preservedCurrent:true,currentRevoked:false});expect(mocks.revoke).toHaveBeenCalledExactlyOnceWith('sess_other');expect(mocks.execute).toHaveBeenCalledTimes(2);
 });
 it('revokes current last when not preserved',async()=>{
  const r=await request(app).post('/security/sessions/revoke').set('x-test-auth','yes').send({preserveCurrent:false});
  expect(r.body.currentRevoked).toBe(true);expect(mocks.revoke.mock.calls.map(c=>c[0])).toEqual(['sess_other','sess_current']);
 });
 it('reports partial failure without fake success or credential leakage',async()=>{
  mocks.revoke.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('SECRET provider credential'));
  const r=await request(app).post('/security/sessions/revoke').set('x-test-auth','yes').send({preserveCurrent:false});
  expect(r.status).toBe(502);expect(r.body).toMatchObject({partial:true,revoked:1});expect(JSON.stringify(r.body)).not.toContain('SECRET');
 });
 it('rejects foreign origins, cross-site requests and missing cookie origins',async()=>{
  for(const headers of [{Origin:'https://evil.example'},{'Sec-Fetch-Site':'cross-site'},{Cookie:'__session=test'}]){
   const r=await request(app).post('/security/sessions/revoke').set('x-test-auth','yes').set(headers).send({preserveCurrent:false});expect(r.status).toBe(403);
  }expect(mocks.revoke).not.toHaveBeenCalled();
 });
 it('does not partially revoke when a bounded snapshot is insufficient',async()=>{
  mocks.list.mockResolvedValue({data:[],totalCount:501});const r=await request(app).post('/security/sessions/revoke').set('x-test-auth','yes').send({preserveCurrent:false});
  expect(r.status).toBe(409);expect(mocks.revoke).not.toHaveBeenCalled();
 });
 it('fails before revocation if audit evidence cannot be saved',async()=>{
  mocks.execute.mockRejectedValue(new Error('SQL secret'));const r=await request(app).post('/security/sessions/revoke').set('x-test-auth','yes').send({preserveCurrent:false});
  expect(r.status).toBe(503);expect(mocks.revoke).not.toHaveBeenCalled();expect(JSON.stringify(r.body)).not.toContain('SQL secret');
 });
});
