import express from 'express';
import request from 'supertest';
import { afterEach,beforeEach,describe,it,expect,vi } from 'vitest';
import { pool } from '@workspace/db';
import { resolvePlanAccess,loadPlanAccess } from './planAccess';
import { enforcePlanFeature } from '../middlewares/planFeature';
import { requireModule } from '../middlewares/moduleEntitlement';
import { featuresForPlan,featureForPath,featureForApi } from '@workspace/platform-core';

const org='70000000-0000-4000-8000-000000000001';
vi.mock('@workspace/db',async original=>({...await original<Record<string,unknown>>(),pool:{query:vi.fn()}}));
vi.mock('../middlewares/auth',()=>({
  getOrCreateLocalUser:async(req:express.Request)=>req.header('x-user')?{id:req.header('x-user')}:null,
  getMembership:async(user:string,id:string)=>id===org?{role:'owner',status:user==='inactive'?'SUSPENDED':'ACTIVE'}:null,
}));
const query=vi.mocked(pool.query);
const active=(plan='starter')=>({plan_key:plan,status:'ACTIVE',plan_active:true,modules:[],grants:[]});
const app=express();app.use(express.json());
let handled=0;
app.use('/organizations/:organizationId',requireModule('purchases',['/purchase-bills']),requireModule('banking',['/banking/reconciliation']));
app.use('/organizations/:organizationId',enforcePlanFeature,(_req,res)=>{handled++;res.json({allowed:true});});
const url='/organizations/'+org;
beforeEach(()=>{vi.stubEnv('ALL_MODULES_OPEN_BY_DEFAULT','false');handled=0;query.mockReset();query.mockResolvedValue({rows:[active()]} as never);});
afterEach(()=>vi.unstubAllEnvs());

describe('Open launch access',()=>{
  it('opens implemented modules and features for new and existing workspaces by default',()=>{
    vi.stubEnv('ALL_MODULES_OPEN_BY_DEFAULT',undefined);
    for(const row of [{},{...active(),status:'SUSPENDED',modules:[{key:'banking',enabled:false,suspended:true,plan:'starter'}]}]) {
      const access=resolvePlanAccess(row);
      expect(access.active).toBe(true);
      expect(access.planKey).toBe('open');
      expect(access.modules).toEqual(expect.arrayContaining(['purchases','accounting','banking','inventory']));
      expect(access.features).toEqual(expect.arrayContaining(['bulk_zatca','server_pdfs','approval_workflows','bank_import_matching']));
      expect(access.modules).not.toContain('fleet');
      expect(access.features).not.toContain('custom_api');
    }
  });
  it('allows advanced APIs while retaining membership boundaries',async()=>{
    vi.stubEnv('ALL_MODULES_OPEN_BY_DEFAULT','true');
    expect((await request(app).get(url+'/banking/accounts/bank/imports').set('x-user','owner')).status).toBe(200);
    expect((await request(app).get(url+'/invoices/'+org+'/pdf')).status).toBe(401);
    expect((await request(app).get(url+'/invoices/'+org+'/pdf').set('x-user','inactive')).status).toBe(403);
    expect((await request(app).get(url.replace(org,'70000000-0000-4000-8000-000000000002')+'/invoices/'+org+'/pdf').set('x-user','owner')).status).toBe(403);
  });
});

describe('Plan policy and visible navigation',()=>{
  it('requires Premium for all reviewed matching endpoints',async()=>{
    for(const path of ['/banking/accounts/bank/matching-groups','/banking/accounts/bank/matching-items','/banking/accounts/bank/matching-groups/group/unmatch']){
      expect(featureForApi('POST',path)).toBe('bank_import_matching');query.mockResolvedValue({rows:[active('plus')]} as never);
      expect((await request(app).post(url+path).set('x-user','owner')).status).toBe(403);
      query.mockResolvedValue({rows:[active('premium')]} as never);expect((await request(app).post(url+path).set('x-user','owner')).status).toBe(200);
    }
  });
  it('maps bulk navigation to Premium while retaining basic ZATCA in Starter',()=>{
    expect(featureForPath('/settings/zatca/bulk')).toBe('bulk_zatca');
    expect(resolvePlanAccess().features).not.toContain(featureForPath('/settings/zatca/bulk'));
    expect(resolvePlanAccess(active('plus')).features).not.toContain('bulk_zatca');
    expect(resolvePlanAccess(active('premium')).features).toContain('bulk_zatca');
    expect(featureForApi('GET','/zatca/bulk/jobs')).toBe('bulk_zatca');
  });
  it('defines cumulative plans without promoting unknown plans',()=>{
    expect(featuresForPlan('starter')).toContain('basic_zatca');
    expect(featuresForPlan('starter')).not.toContain('purchases');
    expect(featuresForPlan('plus')).toContain('reconciliation');
    expect(featuresForPlan('plus')).not.toContain('bank_import_matching');
    expect(featuresForPlan('premium')).toContain('server_pdfs');
    expect(featuresForPlan('enterprise')).toContain('custom_api');
    expect(featuresForPlan('professional')).toEqual(featuresForPlan('plus'));
    expect(featuresForPlan('invalid')).toEqual([]);
  });
  it('maps banking and ledger navigation to the correct lock, retaining core routes',()=>{
    const starter=resolvePlanAccess();
    for(const path of ['/finance/invoices','/finance/customers','/finance/items','/settings/zatca','/reports/profit-and-loss'])expect(starter.features).toContain(featureForPath(path));
    for(const path of ['/accounting/banking','/finance/bills','/reports/customer-statement'])expect(starter.features).not.toContain(featureForPath(path));
    const plus=resolvePlanAccess(active('plus'));
    expect(plus.features).toContain(featureForPath('/accounting/banking'));
    expect(plus.features).toContain(featureForPath('/reports/customer-statement'));
  });
  it('does not let disabled modules or suspended subscriptions fall back to direct grants',()=>{
    expect(resolvePlanAccess({...active('premium'),modules:[{key:'banking',enabled:false,suspended:false,plan:'premium'}]}).modules).not.toContain('banking');
    expect(resolvePlanAccess({...active('premium'),status:'SUSPENDED',grants:['server_pdfs']}).features).toEqual([]);
    expect(resolvePlanAccess({...active('premium'),plan_active:false}).modules).toEqual([]);
  });
  it('preserves explicit legacy grants without giving new Starter tenants Premium',()=>{
    expect(resolvePlanAccess({...active(),legacy_modules:['purchases','accounting']}).modules).toContain('accounting');
    expect(resolvePlanAccess({...active(),legacy_modules:['purchases']}).features).toContain('purchases');
    expect(resolvePlanAccess({...active(),grants:['server_pdfs','credit_debit_notes']}).features).toContain('server_pdfs');
    expect(resolvePlanAccess().features).not.toContain('server_pdfs');
    expect(resolvePlanAccess({modules:[{key:'purchases',enabled:true,suspended:false,plan:'starter'}]}).modules).toContain('purchases');
  });
  it('loads a complete access snapshot with one parameterized query',async()=>{
    await loadPlanAccess(org);expect(query).toHaveBeenCalledOnce();expect(query.mock.calls[0][1]).toEqual([org]);
  });
});
describe('Backend feature enforcement',()=>{
  it('blocks Starter Premium endpoints before their handlers execute',async()=>{
    for(const path of ['/invoices/'+org+'/pdf','/banking/accounts/'+org+'/imports','/banking/accounts/'+org+'/transactions']){
      const res=await request(app).get(url+path).set('x-user','owner');
      expect(res.status).toBe(403);expect(res.body.requiredPlan).toBe('premium');
    }
    expect((await request(app).post(url+'/invoices/'+org+'/notes').set('x-user','owner').send({})).status).toBe(403);
    expect(handled).toBe(0);
  });
  it('allows basic ZATCA and payments without exposing Plus bank CRUD',async()=>{
    expect((await request(app).get(url+'/zatca/status').set('x-user','owner')).status).toBe(200);
    expect((await request(app).get(url+'/banking/accounts').set('x-user','owner')).status).toBe(200);
    expect((await request(app).post(url+'/banking/accounts').set('x-user','owner').send({})).status).toBe(403);
    expect((await request(app).get(url+'/suppliers').set('x-user','owner')).status).toBe(403);
  });
  it('allows Plus reconciliation, denies import and explicit advanced aging',async()=>{
    query.mockResolvedValue({rows:[active('plus')]} as never);
    expect((await request(app).get(url+'/banking/reconciliation').set('x-user','owner')).status).toBe(200);
    expect((await request(app).get(url+'/reports/customer-statement').set('x-user','owner')).status).toBe(200);
    expect((await request(app).get(url+'/reports/customer-statement?includeAging=true').set('x-user','owner')).status).toBe(403);
    expect((await request(app).post(url+'/banking/accounts/'+org+'/auto-match').set('x-user','owner')).status).toBe(403);
  });
  it('allows Premium actions and restricts Enterprise-only APIs',async()=>{
    query.mockResolvedValue({rows:[active('premium')]} as never);
    expect((await request(app).post(url+'/invoices/'+org+'/notes').set('x-user','owner')).status).toBe(200);
    expect((await request(app).get(url+'/invoices/'+org+'/pdf').set('x-user','owner')).status).toBe(200);
    expect((await request(app).get(url+'/custom-api').set('x-user','owner')).status).toBe(403);
    query.mockResolvedValue({rows:[active('enterprise')]} as never);
    expect((await request(app).get(url+'/custom-api').set('x-user','owner')).status).toBe(200);
  });
  it('rejects unauthenticated/cross-org requests without querying entitlements',async()=>{
    expect((await request(app).get(url+'/invoices/'+org+'/pdf')).status).toBe(401);
    expect((await request(app).get(url.replace(org,'70000000-0000-4000-8000-000000000002')+'/invoices/'+org+'/pdf').set('x-user','owner')).status).toBe(403);
    expect(query).not.toHaveBeenCalled();expect(handled).toBe(0);
  });
  it('rejects suspended access even with legacy features',async()=>{
    query.mockResolvedValue({rows:[{...active(),status:'CANCELLED',grants:['server_pdfs']}]} as never);
    const res=await request(app).get(url+'/invoices/'+org+'/pdf').set('x-user','owner');
    expect(res.status).toBe(403);expect(res.body.upgradeRequired).toBe(false);
  });
  it('rejects inactive membership before querying the plan',async()=>{
    const res=await request(app).get(url+'/invoices/'+org+'/pdf').set('x-user','inactive');
    expect(res.status).toBe(403);expect(query).not.toHaveBeenCalled();expect(handled).toBe(0);
  });
  it('cannot bypass locks through Express case-insensitive or trailing-slash routing',async()=>{
    for(const path of ['/INVOICES/'+org+'/PDF/','/banking/accounts/'+org+'/IMPORTS/']){
      expect((await request(app).get(url+path).set('x-user','owner')).status).toBe(403);
    }
    expect(featureForApi('GET','/reports/customer-statement',{format:['pdf']})).toBe('server_pdfs');
    expect(handled).toBe(0);
  });
  it('classifies non-GET note creation and exports, including supplier-role assignment',()=>{
    expect(featureForApi('POST','/parties/'+org+'/roles/supplier')).toBe('purchases');
    expect(featureForApi('GET','/reports/customer-statement',{format:'pdf'})).toBe('server_pdfs');
  });
});
