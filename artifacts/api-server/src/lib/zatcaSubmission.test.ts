import {beforeAll,beforeEach,afterAll,describe,it,expect,vi} from 'vitest';
import {enqueueSubmissions,processSubmission,recoverSubmission,finalizeSubmission} from './zatcaSubmission';
const state=vi.hoisted(()=>({client:null as any,realPool:null as any,allowed:true,calls:[] as any[],response:{httpStatus:200,data:{reportingStatus:'REPORTED'},retryAfter:null} as any,network:false,fingerprint:'test-fingerprint'}));
vi.mock('@workspace/db',async original=>{
 const actual=await original<any>();state.realPool=actual.pool;
 return {...actual,pool:{query:(...args:any[])=>state.client.query(...args),connect:async()=>new Proxy(state.client,{get(t,k){if(k==='release')return()=>{};const v=t[k];return typeof v==='function'?v.bind(t):v;}})}};
});
vi.mock('./planAccess',()=>({loadPlanAccess:async()=>({active:state.allowed,modules:['zatca'],features:state.allowed?['bulk_zatca','basic_zatca']:[]})}));
vi.mock('./zatcaInvoicePayload',()=>({
 loadOrganizationContext:async()=>({organization:{},branch:{status:'ACTIVE'}}),
 sellerFromContext:()=>({vatNumber:'399999999900003'}),
 buildSignedPayloadForInvoice:async()=>({uuid:'test-uuid',invoiceHash:'test-hash',invoice:Buffer.from('<Invoice><UUID>test-uuid</UUID><AccountingSupplierParty><Party><PartyTaxScheme><CompanyID>399999999900003</CompanyID></PartyTaxScheme></Party></AccountingSupplierParty><SignatureValue>proof</SignatureValue></Invoice>').toString('base64'),qrCode:'test-qr'}),
}));
vi.mock('./zatcaCertificate',()=>({submissionError:(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode}),inspectSubmissionCertificate:()=>state.fingerprint}));
vi.mock('./zatcaGateway',()=>({
 baseUrlFor:()=> 'https://gw-fatoora.zatca.gov.sa/e-invoicing/developer-portal',joinUrl:(a:string,b:string)=>a+b,
 zatcaRequest:async(input:any)=>{state.calls.push(input);if(state.network)throw new Error('Connection lost after dispatch');return state.response;},
}));
const org='93000000-0000-4000-8000-000000000001',branch='93000000-0000-4000-8000-000000000002',invoice='93000000-0000-4000-8000-000000000003',actor='93000000-0000-4000-8000-000000000004',key='93000000-0000-4000-8000-000000000005',credential='93000000-0000-4000-8000-000000000006';
const schema='zatca_bulk_qa_'+Date.now().toString(16);
const tables=['invoices','invoice_items','organization_memberships','zatca_credentials','zatca_submission_jobs','zatca_submission_items','zatca_submission_logs','zatca_rate_gates'];
const item=async()=>(await state.client.query('select * from zatca_submission_items')).rows[0];
const queue=()=>enqueueSubmissions(org,branch,'sandbox',actor,[invoice],key);
const expireRate=()=>state.client.query("update zatca_rate_gates set next_allowed_at=now()-interval '1 second';update zatca_submission_items set retry_at=null where state in ('RETRY','READY')");
describe('Durable ZATCA queue and financial evidence',{timeout:120000},()=>{
 beforeAll(async()=>{
  state.client=await state.realPool.connect();
  await state.client.query(`create schema ${schema};set search_path to ${schema},public;`+tables.map(t=>`create table ${t}(like public.${t} including defaults including constraints including indexes)`).join(';'));
  await state.client.query(`create trigger item_history before update or delete on zatca_submission_items for each row execute function public.protect_zatca_acceptance();
   create trigger item_scope before insert on zatca_submission_items for each row execute function public.validate_zatca_item_scope();
   create trigger attempt_history before update or delete on zatca_submission_logs for each row execute function public.protect_zatca_attempt();
   create trigger invoice_guard before update or delete on invoices for each row execute function public.protect_queued_invoice();
   create trigger line_guard before insert or update or delete on invoice_items for each row execute function public.protect_queued_invoice_line();`);
 },60000);
 beforeEach(async()=>{
  state.allowed=true;state.calls=[];state.network=false;state.fingerprint='test-fingerprint';state.response={httpStatus:200,data:{reportingStatus:'REPORTED'},retryAfter:null};
  await state.client.query('truncate '+tables.join(','));
  await state.client.query("insert into organization_memberships(organization_id,user_id,role,status,branch_id) values($1,$2,'accountant','ACTIVE',$3)",[org,actor,branch]);
  await state.client.query("insert into invoices(id,organization_id,branch_id,invoice_number,customer_id,customer_name,issue_date,invoice_type,status,total_amount) values($1,$2,$3,'INV-QA-1',$4,'Customer',now(),'SIMPLIFIED','ISSUED','575.00')",[invoice,org,branch,key]);
  await state.client.query("insert into invoice_items(invoice_id,description,quantity,unit_price,tax_amount,line_total) values($1,'Service','1','500','75','575')",[invoice]);
  await state.client.query("insert into zatca_credentials(id,organization_id,environment,credential_type,status,vat_number) values($1,$2,'sandbox','production','ACTIVE','399999999900003')",[credential,org]);
 });
 afterAll(async()=>{if(state.client){await state.client.query('ROLLBACK');await state.client.query(`set search_path to public;drop schema ${schema} cascade`);state.client.release();}});
 it('creates idempotently, rejects changed keys, foreign branches and oversized selections',async()=>{
  const first=await queue();expect((await queue()).id).toBe(first.id);
  await expect(enqueueSubmissions(org,null,'sandbox',actor,[invoice],key)).rejects.toThrow('different');
  await expect(enqueueSubmissions(org,null,'sandbox',actor,[invoice],credential)).rejects.toThrow('Selection');
  await expect(enqueueSubmissions(org,branch,'sandbox',actor,Array(51).fill(invoice),credential)).rejects.toThrow('1-50');
  await expect(enqueueSubmissions(org,branch,'sandbox',actor,[invoice],credential)).rejects.toThrow('already');
 });
 it('accepts only explicit reporting evidence and preserves immutable results',async()=>{
  await queue();expect(await processSubmission()).toBe(true);expect((await item()).state).toBe('ACCEPTED');expect(state.calls).toHaveLength(1);
  expect((await state.client.query('select status,zatca_qr_code from invoices')).rows[0]).toEqual({status:'SUBMITTED',zatca_qr_code:'test-qr'});
  expect(await processSubmission()).toBe(false);
  await expect(state.client.query("update zatca_submission_items set response_payload='{}'")).rejects.toThrow('immutable');
  await expect(state.client.query("update zatca_submission_logs set response_payload='{}'")).rejects.toThrow('immutable');
  await expect(state.client.query("update invoices set total_amount='1'")).rejects.toThrow('protected');
  await expect(state.client.query("update invoice_items set unit_price='1'")).rejects.toThrow('protected');
  await state.client.query("update invoices set status='PAID'");expect((await item()).state).toBe('ACCEPTED');
 });
 it('keeps unknown HTTP successes and network losses uncertain without automatic retry',async()=>{
  await queue();state.response={httpStatus:200,data:{},retryAfter:null};await processSubmission();
  expect((await item()).state).toBe('UNCERTAIN');expect(await processSubmission()).toBe(false);expect(state.calls).toHaveLength(1);
  await expect(recoverSubmission(org,branch,(await item()).id,actor,'retry','Try again',true,'owner')).rejects.toThrow('Only blocked');
 });
 it('requires owner acknowledgement for recovery, preserves exact payload and enforces the window',async()=>{
  await queue();state.network=true;await processSubmission();const first=await item();expect(first.state).toBe('UNCERTAIN');
  await expect(recoverSubmission(org,branch,first.id,actor,'recover','Reviewed logs',true,'accountant')).rejects.toThrow('owner/admin');
  await expect(recoverSubmission(org,branch,first.id,actor,'recover','Reviewed logs',false,'owner')).rejects.toThrow('acknowledge');
  await recoverSubmission(org,branch,first.id,actor,'recover','Reviewed logs',true,'owner');
  state.network=false;await expireRate();await processSubmission();expect((await item()).state).toBe('ACCEPTED');
  expect(state.calls[1].body).toEqual(state.calls[0].body);
 });
 it('uses bounded rate-limit retries with the original payload, not a fresh signature',async()=>{
  await queue();state.response={httpStatus:429,data:{message:'rate limited'},retryAfter:'30'};await processSubmission();
  expect((await item()).state).toBe('RETRY');expect(await processSubmission()).toBe(false);
  await expireRate();state.response={httpStatus:200,data:{reportingStatus:'REPORTED'},retryAfter:null};await processSubmission();
  expect((await item()).state).toBe('ACCEPTED');expect(state.calls[1].body).toEqual(state.calls[0].body);
 });
 it('recovers expired preparation safely but never replays an expired outbound lease',async()=>{
  await queue();await state.client.query("update zatca_submission_items set state='SENDING',lease_until=now()-interval '1 minute'");
  expect(await processSubmission()).toBe(false);expect((await item()).state).toBe('UNCERTAIN');expect(state.calls).toHaveLength(0);
 });
 it('finishes a durably received response after restart without another HTTP call',async()=>{
  await queue();await state.client.query("update zatca_submission_items set state='RECEIVED',http_status=200,submission_type='REPORTING',seller_vat='399999999900003',signed_payload=$1,response_payload=$2",[JSON.stringify({uuid:'test-uuid'}),JSON.stringify({reportingStatus:'REPORTED'})]);
  await processSubmission();expect((await item()).state).toBe('ACCEPTED');expect(state.calls).toHaveLength(0);await finalizeSubmission((await item()).id);
 });
 it('rechecks worker plan, role, assigned branch and certificate pinning before dispatch',async()=>{
  await queue();state.allowed=false;await processSubmission();expect((await item()).state).toBe('BLOCKED');expect(state.calls).toHaveLength(0);
  state.allowed=true;await recoverSubmission(org,branch,(await item()).id,actor,'retry','Plan renewed',false,'accountant');
  await state.client.query("update organization_memberships set role='viewer'");await processSubmission();expect((await item()).state).toBe('BLOCKED');expect(state.calls).toHaveLength(0);
 });
 it('uses SKIP LOCKED to avoid concurrently claiming an active item',async()=>{
  await queue();const other=await state.realPool.connect();
  try{await other.query(`set search_path to ${schema},public`);await other.query('BEGIN');await other.query('select id from zatca_submission_items for update');
   expect(await processSubmission()).toBe(false);expect(state.calls).toHaveLength(0);
  }finally{await other.query('ROLLBACK');await other.query('set search_path to public');other.release();}
  await processSubmission();expect(state.calls).toHaveLength(1);
 });
 it('preserves returned clearance XML and the ZATCA-stamped QR',async()=>{
  await state.client.query("update invoices set invoice_type='STANDARD',status='PAID'");
  const xml='<Invoice><UUID>test-uuid</UUID><AccountingSupplierParty><Party><PartyTaxScheme><CompanyID>399999999900003</CompanyID></PartyTaxScheme></Party></AccountingSupplierParty><AdditionalDocumentReference><ID>QR</ID><Attachment><EmbeddedDocumentBinaryObject>stamped-qr</EmbeddedDocumentBinaryObject></Attachment></AdditionalDocumentReference><SignatureValue>stamp</SignatureValue></Invoice>';
  const encoded=Buffer.from(xml).toString('base64');state.response={httpStatus:200,data:{clearanceStatus:'CLEARED',clearedInvoice:encoded},retryAfter:null};
  await queue();await processSubmission();expect((await item()).cleared_xml).toBe(encoded);expect((await item()).state).toBe('ACCEPTED');
  expect((await state.client.query('select status,zatca_qr_code from invoices')).rows[0]).toEqual({status:'PAID',zatca_qr_code:'stamped-qr'});
  expect(state.calls[0].headers).toEqual({'Clearance-Status':'1'});
 });
 it('blocks recovery outside the guarded window and cross-branch item access',async()=>{
  await queue();state.network=true;await processSubmission();const row=await item();
  await state.client.query("update zatca_submission_items set first_sent_at=now()-interval '24 hours'");
  await expect(recoverSubmission(org,branch,row.id,actor,'recover','Review complete',true,'owner')).rejects.toThrow('window');
  await expect(recoverSubmission(org,null,row.id,actor,'recover','Review complete',true,'owner')).rejects.toThrow('not found');
 });
 it('blocks changed certificate identity during exact-payload rate-limit retry',async()=>{
  await queue();state.response={httpStatus:429,data:{},retryAfter:null};await processSubmission();await expireRate();state.fingerprint='rotated';
  await processSubmission();expect((await item()).state).toBe('BLOCKED');expect(state.calls).toHaveLength(1);
 });
 it('adopts late accepted evidence without replaying a request',async()=>{
  await queue();state.network=true;await processSubmission();const row=await item();
  await state.client.query('alter table zatca_submission_logs disable trigger attempt_history');
  await state.client.query("update zatca_submission_logs set status='ACCEPTED',http_status='200',response_payload=$1",[JSON.stringify({reportingStatus:'REPORTED'})]);
  await state.client.query('alter table zatca_submission_logs enable trigger attempt_history');
  await recoverSubmission(org,branch,row.id,actor,'recover','Late response reviewed',true,'owner');state.network=false;
  await processSubmission();expect((await item()).state).toBe('ACCEPTED');expect(state.calls).toHaveLength(1);
 });
 it('never converts a failed uncertain recovery into permission to generate a new payload',async()=>{
  await queue();state.network=true;await processSubmission();const row=await item();expect(row.uncertain_outcome).toBe(true);
  await recoverSubmission(org,branch,row.id,actor,'recover','Owner reviewed logs',true,'owner');
  state.network=false;state.fingerprint='changed-after-unknown-outcome';await processSubmission();
  expect((await item()).state).toBe('UNCERTAIN');expect((await item()).signed_payload).toEqual(row.signed_payload);
  await expect(recoverSubmission(org,branch,row.id,actor,'retry','Use new certificate',true,'owner')).rejects.toThrow('uncertain');
  expect(state.calls).toHaveLength(1);
 });
});
