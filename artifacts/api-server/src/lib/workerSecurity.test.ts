import {beforeEach,describe,it,expect,vi} from 'vitest';
const m=vi.hoisted(()=>({query:vi.fn(),access:vi.fn(),context:vi.fn()}));
vi.mock('@workspace/db',()=>({pool:{query:m.query}}));
vi.mock('./planAccess',()=>({loadPlanAccess:m.access}));
vi.mock('./recurringInvoices',()=>({recurringTransaction:vi.fn()}));
vi.mock('./zatcaInvoicePayload',()=>({buildSignedPayloadForInvoice:vi.fn(),loadOrganizationContext:m.context,sellerFromContext:()=>({vatNumber:'310998877600003'})}));
import {submissionPreflight} from './zatcaSubmission';
const org='20000000-0000-4000-8000-000000000001',branch='20000000-0000-4000-8000-000000000002';
describe('Worker dispatch live authorization preflight',()=>{
 beforeEach(()=>{vi.clearAllMocks();m.access.mockResolvedValue({active:true,modules:['zatca'],features:['bulk_zatca']});m.query.mockResolvedValue({rows:[]});});
 it('checks plan on each dispatch rather than trusting the queued job',async()=>{
  m.access.mockResolvedValue({active:false,modules:[],features:[]});
  await expect(submissionPreflight(org,branch,org,'sandbox',org,'BULK')).rejects.toThrow('locked');
  expect(m.query).not.toHaveBeenCalled();
 });
 it('rechecks active role and branch before reading an invoice or credentials',async()=>{
  await expect(submissionPreflight(org,branch,org,'sandbox',org,'BULK')).rejects.toThrow('no longer has access');
  const [query,params]=m.query.mock.calls[0];
  expect(query).toContain("status='ACTIVE'");expect(query).toContain("role in ('owner','admin','accountant','sales')");expect(query).toContain('branch_id=$3::text');expect(params).toEqual([org,org,branch]);expect(m.query).toHaveBeenCalledTimes(1);
 });
 it('rejects foreign/missing invoices without loading signing material',async()=>{
  m.query.mockResolvedValueOnce({rows:[{allowed:true}]}).mockResolvedValueOnce({rows:[]});
  await expect(submissionPreflight(org,branch,org,'sandbox',org,'BULK')).rejects.toThrow('not found');
  expect(m.context).not.toHaveBeenCalled();
 });
 it('blocks an inactive branch before credentials are fetched',async()=>{
  m.query.mockResolvedValueOnce({rows:[{allowed:true}]}).mockResolvedValueOnce({rows:[{status:'ISSUED',invoice_type:'STANDARD'}]});m.context.mockResolvedValue({branch:{status:'INACTIVE'}});
  await expect(submissionPreflight(org,branch,org,'sandbox',org,'BULK')).rejects.toThrow('branch is inactive');
  expect(m.query).toHaveBeenCalledTimes(2);
 });
});
