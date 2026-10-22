import express from 'express';
import request from 'supertest';
import { describe,it,expect,vi,beforeEach } from 'vitest';
import router from './bankStatements';
import { db } from '@workspace/db';
const org='30000000-0000-4000-8000-000000000001',bank='30000000-0000-4000-8000-000000000002';
vi.mock('../middlewares/auth',()=>({
  requireAuthentication:(req:express.Request,res:express.Response,next:express.NextFunction)=>req.header('x-test-auth')?next():res.status(401).json({error:'Authentication required'}),
  getOrCreateLocalUser:async(req:express.Request)=>({id:req.header('x-test-auth')==='viewer'?'viewer':'test-user'}),getMembership:async(userId:string,id:string)=>id===org?{role:userId==='viewer'?'viewer':'owner',status:'ACTIVE'}:null,
}));
vi.mock('../lib/moduleEntitlements',()=>({hasModuleEntitlement:async()=>true}));
vi.mock('../lib/branchScope',()=>({getActiveBranchId:async()=> '30000000-0000-4000-8000-000000000003'}));
vi.mock('../lib/bankStatementService',()=>({
  requireImportBank:vi.fn(async()=>({id:bank})),requireBatch:vi.fn(),mapImport:vi.fn(),commitImport:vi.fn(),importLock:vi.fn(),
  candidatesQuery:vi.fn(),matchBankTransaction:vi.fn(),autoMatchBank:vi.fn(),unmatchBankTransaction:vi.fn(),adjustBankTransaction:vi.fn(),
}));
vi.mock('@workspace/db',async original=>({...await original<Record<string,unknown>>(),db:{execute:vi.fn(async()=>({rows:[{id:'batch',total:0}]}))}}));
const app=express();app.use(express.json());app.use(router);
const url=`/organizations/${org}/banking/accounts/${bank}`;
describe('Bank import HTTP validation',()=>{
  beforeEach(()=>vi.mocked(db.execute).mockClear());
  it('denies unauthenticated and cross-organization access before loading data',async()=>{
    expect((await request(app).get(url+'/transactions')).status).toBe(401);
    expect((await request(app).get(url.replace(org,bank)+'/transactions').set('x-test-auth','yes')).status).toBe(403);
    expect(db.execute).not.toHaveBeenCalled();
  });
  it('rejects oversized uploads and wrong file extensions without a batch',async()=>{
    expect((await request(app).post(url+'/imports').set('x-test-auth','yes').set('Content-Type','application/octet-stream').set('X-File-Name','file.csv').send(Buffer.alloc(2*1024*1024+1))).status).toBe(413);
    expect((await request(app).post(url+'/imports').set('x-test-auth','yes').set('Content-Type','application/octet-stream').set('X-File-Name','file.exe').send(Buffer.from('date,amount\n2026-10-03,1'))).status).toBe(400);
    expect(db.execute).not.toHaveBeenCalled();
  });
  it('accepts bounded raw CSV upload and returns batch metadata, not file bytes',async()=>{
    const response=await request(app).post(url+'/imports').set('x-test-auth','yes').set('Content-Type','application/octet-stream').set('X-File-Name','statement.csv').send(Buffer.from('Date,Amount\n2026-10-03,10'));
    expect(response.status).toBe(200);expect(response.body.id).toBe('batch');expect(response.body.rawRows).toBeUndefined();expect(db.execute).toHaveBeenCalledOnce();
  });
  it('validates pagination, commit revision and manual line IDs',async()=>{
    expect((await request(app).get(url+'/transactions?pageSize=999').set('x-test-auth','yes')).status).toBe(400);
    expect((await request(app).post(url+'/imports/'+bank+'/commit').set('x-test-auth','yes').send({})).status).toBe(400);
    expect((await request(app).post(url+'/transactions/'+bank+'/match').set('x-test-auth','yes').send({lineId:'bad'})).status).toBe(400);
    expect(db.execute).not.toHaveBeenCalled();
  });
  it('denies write operations to read-only membership roles',async()=>{
    const response=await request(app).post(url+'/auto-match').set('x-test-auth','viewer').send({});
    expect(response.status).toBe(403);expect(db.execute).not.toHaveBeenCalled();
    expect((await request(app).post(url+'/transactions/'+bank+'/reverse').set('x-test-auth','viewer').send({originalJournalId:bank,reason:'Wrong fee',date:'2026-10-03'})).status).toBe(403);
  });
  it('requires the original adjustment identity for reversal',async()=>{
    expect((await request(app).post(url+'/transactions/'+bank+'/reverse').set('x-test-auth','yes').send({reason:'Wrong fee',date:'2026-10-03'})).status).toBe(400);
    expect(db.execute).not.toHaveBeenCalled();
  });
  it('rejects group mutations from viewers, foreign organizations and invalid group IDs',async()=>{
    expect((await request(app).post(url+'/matching-groups').set('x-test-auth','viewer').send({})).status).toBe(403);
    expect((await request(app).post(url.replace(org,bank)+'/matching-groups').set('x-test-auth','yes').send({})).status).toBe(403);
    expect((await request(app).post(url+'/matching-groups/bad/unmatch').set('x-test-auth','yes').send({reason:'Review unmatch'})).status).toBe(400);
    expect((await request(app).post(url+'/matching-groups').set('x-test-auth','yes').send({})).status).toBe(400);
    expect(db.execute).not.toHaveBeenCalled();
  });
});
