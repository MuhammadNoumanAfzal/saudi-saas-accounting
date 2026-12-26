import {createHash,randomUUID} from 'node:crypto';
import {pool} from '@workspace/db';
import {loadPlanAccess} from './planAccess';
import {recurringTransaction} from './recurringInvoices';
import {buildSignedPayloadForInvoice,loadOrganizationContext,sellerFromContext} from './zatcaInvoicePayload';
import {zatcaRequest,baseUrlFor,joinUrl} from './zatcaGateway';
import {inspectSubmissionCertificate,resolveCredentialPrivateKeyPem,submissionError} from './zatcaCertificate';
import {classifyZatcaResponse,clearedQr,clearedXmlMatches,retryDelay,type SubmissionType} from './zatcaAcceptance';

export const submissionRoles=['owner','admin','accountant','sales'];
export function checkedEnvironment(value:unknown):'sandbox'|'simulation'|'production' {
 if(!['sandbox','simulation','production'].includes(String(value)))throw submissionError('Select sandbox, simulation or production.',400);return value as any;
}
export async function submissionPreflight(org:string,branch:string|null,invoiceId:string,env:string,actor:string,mode:string) {
 const access=await loadPlanAccess(org);
 if(!access.active||!access.modules.includes('zatca')||!access.features.includes(mode==='BULK'?'bulk_zatca':'basic_zatca'))throw submissionError('The selected ZATCA feature is locked by the plan/module.',403);
 const member=await pool.query(`select 1 from organization_memberships where organization_id=$1 and user_id=$2 and status='ACTIVE'
  and role in ('owner','admin','accountant','sales') and (role in ('owner','admin') or branch_id is null or branch_id=$3::text)`,[org,actor,branch]);
 if(!member.rows.length)throw submissionError('The submitting user no longer has access to this branch.',403);
 const rows=await pool.query(`select i.*,o.invoice_type as original_type from invoices i left join invoices o on o.id=i.original_invoice_id and o.organization_id=i.organization_id and o.branch_id is not distinct from i.branch_id
  where i.id=$1 and i.organization_id=$2 and i.branch_id is not distinct from $3::uuid`,[invoiceId,org,branch]);
 const invoice=rows.rows[0];if(!invoice)throw submissionError('Invoice not found in this organization/branch.',404);
 if(['DRAFT','CANCELLED'].includes(invoice.status))throw submissionError('Only issued invoices/notes can be submitted.');
 if(!['STANDARD','SIMPLIFIED','CREDIT_NOTE','DEBIT_NOTE'].includes(invoice.invoice_type)||['CREDIT_NOTE','DEBIT_NOTE'].includes(invoice.invoice_type)&&!invoice.original_type)throw submissionError('Invalid invoice/note billing reference.');
 const context=await loadOrganizationContext(org,branch),vat=String(sellerFromContext(context).vatNumber||'');
 if(branch&&context.branch?.status!=='ACTIVE')throw submissionError('Selected branch is inactive.');
 const creds=await pool.query("select * from zatca_credentials where organization_id=$1 and environment=$2 and credential_type='production' and status='ACTIVE'",[org,env]);
 const credential=creds.rows[0];if(!credential)throw submissionError('Issue a production CSID for this environment first.');
 let complianceCred:any=null;
 if(!credential.metadata?.privateKeyEncrypted){
  const comp=await pool.query("select metadata from zatca_credentials where organization_id=$1 and environment=$2 and credential_type='compliance' order by updated_at desc limit 1",[org,env]);
  complianceCred=comp.rows[0]||null;
 }
 const privateKeyPem=resolveCredentialPrivateKeyPem(credential,complianceCred);
 const fingerprint=inspectSubmissionCertificate(credential,vat,privateKeyPem);
 const endpoint=new URL(baseUrlFor(env as any));
 if(endpoint.protocol!=='https:'||endpoint.hostname!=='gw-fatoora.zatca.gov.sa')throw submissionError('Gateway must use the official HTTPS ZATCA host.');
 const expectedPath=env==='production'?'/e-invoicing/core':env==='simulation'?'/e-invoicing/simulation':'/e-invoicing/developer-portal';
 if(endpoint.pathname.replace(/\/$/,'')!==expectedPath)throw submissionError('Gateway URL does not match the selected environment.');
 return {invoice,credential,fingerprint,vat,privateKeyPem,type:((invoice.original_type||invoice.invoice_type)==='STANDARD'?'CLEARANCE':'REPORTING') as SubmissionType};
}
export async function enqueueSubmissions(org:string,branch:string|null,env:string,actor:string,ids:string[],key:string,mode='BULK') {
 const ordered=[...new Set(ids)].sort();if(!ordered.length||ordered.length>50||ordered.length!==ids.length)throw submissionError('Select 1-50 distinct invoices.',400);
 const hash=createHash('sha256').update(JSON.stringify({branch,env,ordered,mode})).digest('hex');
 return recurringTransaction(async c=>{
  await c.query('select pg_advisory_xact_lock(hashtextextended($1,0))',['zatca-enqueue:'+org]);
  const old=await c.query('select id,creation_hash from zatca_submission_jobs where organization_id=$1 and creation_key=$2',[org,key]);
  if(old.rows.length){if(old.rows[0].creation_hash!==hash)throw submissionError('Creation key was used with a different selection.');return {id:old.rows[0].id,alreadyQueued:true};}
  const invoices=await c.query(`select id from invoices where organization_id=$1 and branch_id is not distinct from $2::uuid and id=any($3::uuid[]) and status not in ('DRAFT','CANCELLED') for share`,[org,branch,ordered]);
  if(invoices.rowCount!==ordered.length)throw submissionError('Selection includes a foreign-branch, missing, draft or cancelled invoice.');
  const existing=await c.query('select id,state from zatca_submission_items where organization_id=$1 and environment=$2 and invoice_id=any($3::uuid[]) limit 1',[org,env,ordered]);
  if(existing.rows.length)throw submissionError('An invoice already has a submission job or accepted result. Use its existing job history/recovery action.');
  const job=await c.query('insert into zatca_submission_jobs(organization_id,branch_id,environment,mode,created_by,creation_key,creation_hash) values($1,$2,$3,$4,$5,$6,$7) returning id',[org,branch,env,mode,actor,key,hash]);
  await c.query('insert into zatca_submission_items(job_id,organization_id,branch_id,invoice_id,environment) select $1,$2,$3,id,$4 from unnest($5::uuid[]) id',[job.rows[0].id,org,branch,env,ordered]);
  return {id:job.rows[0].id,alreadyQueued:false};
 });
}
export async function recoverSubmission(org:string,branch:string|null,id:string,actor:string,action:string,reason:string,ack:boolean,role:string) {
 if(!['retry','recover'].includes(action)||typeof reason!=='string'||reason.trim().length<5||reason.length>1000)throw submissionError('A 5-1000 character reason and retry/recover action are required.',400);
 return recurringTransaction(async c=>{
  const rows=await c.query('select * from zatca_submission_items where id=$1 and organization_id=$2 and branch_id is not distinct from $3::uuid for update',[id,org,branch]);
  const item=rows.rows[0];if(!item)throw submissionError('Submission item not found.',404);
  if(action==='recover'){
   if(!['owner','admin'].includes(role)||!ack)throw submissionError('An owner/admin must acknowledge uncertain-outcome recovery.',403);
   if(item.state!=='UNCERTAIN'||!item.signed_payload||!item.first_sent_at||Date.now()-new Date(item.first_sent_at).getTime()>23*3600000)throw submissionError('Recovery requires an uncertain item and its original payload within the guarded duplicate window. Contact ZATCA support for older outcomes.');
  }else if(item.uncertain_outcome||!['BLOCKED','REJECTED'].includes(item.state))throw submissionError('Only blocked/rejected items can retry; uncertain items require owner/admin recovery.');
  await c.query(`update zatca_submission_items set state='QUEUED',signed_payload=case when $2='recover' then signed_payload else null end,
   first_sent_at=case when $2='retry' then null else first_sent_at end,retry_at=null,lease_until=null,recovery_reason=$3,recovery_actor=$4,last_error=null,updated_at=now() where id=$1`,[id,action,reason.trim(),actor]);
  return {queued:true};
 });
}
export async function finalizeSubmission(id:string) {
 return recurringTransaction(async c=>{
  const r=await c.query('select * from zatca_submission_items where id=$1 and state=\'RECEIVED\' for update',[id]);const item=r.rows[0];if(!item)return;
  const decision=classifyZatcaResponse(item.http_status,item.response_payload,item.submission_type,item.signed_payload.uuid,item.seller_vat);
  if(decision.state==='ACCEPTED'){
   await c.query(`update invoices set status=case when status in ('PAID','PARTIALLY_PAID') then status else $3 end,zatca_qr_code=$4,updated_at=now() where id=$1 and organization_id=$2`,[item.invoice_id,item.organization_id,item.submission_type==='CLEARANCE'?'CLEARED':'SUBMITTED',item.submission_type==='CLEARANCE'&&item.cleared_xml?clearedQr(item.cleared_xml)||item.qr_code:item.qr_code]);
  }
  await c.query("update zatca_submission_items set state=$2,uncertain_outcome=($2='UNCERTAIN'),last_error=$3,lease_until=null,updated_at=now() where id=$1",[id,decision.state,decision.message]);
 });
}
export async function processSubmission(id?:string) {
 const token=randomUUID();
 const claim=await recurringTransaction(async c=>{
  await c.query("with expired as (select id from zatca_submission_items where state in ('SENDING','PREPARING') and lease_until<now() order by lease_until limit 100 for update skip locked) update zatca_submission_items i set uncertain_outcome=i.uncertain_outcome or i.state='SENDING',state=case when i.state='SENDING' then 'UNCERTAIN' else 'QUEUED' end,last_error='Worker lease expired; outbound outcomes are never blindly retried.',lease_until=null,updated_at=now() from expired e where i.id=e.id");
  const r=await c.query(`select i.*,j.mode,j.created_by from zatca_submission_items i join zatca_submission_jobs j on j.id=i.job_id
   where i.state in ('QUEUED','READY','RETRY','RECEIVED') and (i.retry_at is null or i.retry_at<=now()) and ($1::uuid is null or i.id=$1)
   order by i.updated_at,i.id limit 1 for update of i skip locked`,[id||null]);
  const item=r.rows[0];if(!item)return null;
  await c.query('select id from invoices where id=$1 for update',[item.invoice_id]);
  if(item.state!=='RECEIVED')await c.query("update zatca_submission_items set state='PREPARING',lease_token=$2,lease_until=now()+interval '5 minutes',updated_at=now() where id=$1",[item.id,token]);
  return item;
 });
 if(!claim)return false;
 if(claim.state==='RECEIVED'){await finalizeSubmission(claim.id);return true;}
 let started=false;
 try{
  const actor=claim.recovery_actor||claim.created_by;
  if(claim.uncertain_outcome&&(!claim.first_sent_at||Date.now()-new Date(claim.first_sent_at).getTime()>23*3600000))throw submissionError('The guarded duplicate recovery window expired before dispatch. Contact ZATCA support; no request was replayed.');
  const current=await submissionPreflight(claim.organization_id,claim.branch_id,claim.invoice_id,claim.environment,actor,claim.mode);
  const legacy=await pool.query(`select * from zatca_submission_logs where organization_id=$1 and invoice_id=$2 and environment=$3 and (queue_item_id is null or status in ('ACCEPTED','ACCEPTED_WITH_WARNINGS'))
   and (status in ('ACCEPTED','ACCEPTED_WITH_WARNINGS','PENDING') or http_status in ('500','502','503','504')) order by submitted_at desc limit 1`,[claim.organization_id,claim.invoice_id,claim.environment]);
  if(legacy.rows.length){
   const l=legacy.rows[0],d=classifyZatcaResponse(Number(l.http_status),l.response_payload,current.type,l.uuid,current.vat);
   if(d.state==='ACCEPTED'){
    await pool.query("update zatca_submission_items set state='RECEIVED',signed_payload=$2,seller_vat=$3,submission_type=$4,response_payload=$5,http_status=$6,cleared_xml=$7,log_id=$8,lease_until=null where id=$1 and state='PREPARING' and lease_token=$9",[claim.id,JSON.stringify(claim.signed_payload||{uuid:l.uuid,invoiceHash:l.invoice_hash}),current.vat,current.type,JSON.stringify(l.response_payload),Number(l.http_status),l.response_payload?.clearedInvoice||null,l.id,token]);
    await finalizeSubmission(claim.id);return true;
   }
   await pool.query("update zatca_submission_items set state='UNCERTAIN',uncertain_outcome=true,lease_until=null,last_error='Historical submission outcome cannot be verified. Review old logs before any resubmission.' where id=$1 and state='PREPARING' and lease_token=$2",[claim.id,token]);return true;
  }
  if(claim.signed_payload&&claim.certificate_fingerprint!==current.fingerprint)throw submissionError('Certificate changed after payload preparation. Review this submission before retrying.');
  const signed=claim.signed_payload||await buildSignedPayloadForInvoice(claim.organization_id,claim.invoice_id,current.privateKeyPem);
  const payload={uuid:signed.uuid,invoiceHash:signed.invoiceHash,invoice:signed.invoice};
  if(!clearedXmlMatches(payload.invoice,payload.uuid,current.vat))throw submissionError('Signed payload UUID/seller VAT does not match this job or exceeds the safe XML size limit.');
  const path=current.type==='CLEARANCE'?(process.env.ZATCA_CLEARANCE_PATH||'/invoices/clearance/single'):(process.env.ZATCA_REPORTING_PATH||'/invoices/reporting/single');
  if(!['/invoices/clearance/single','/invoices/reporting/single'].includes(path))throw submissionError('Bulk jobs require the official single-invoice endpoint path.');
  const dispatch=await recurringTransaction(async c=>{
   const row=await c.query("select state,lease_token from zatca_submission_items where id=$1 for update",[claim.id]);if(row.rows[0]?.state!=='PREPARING'||row.rows[0].lease_token!==token)return null;
   await c.query('insert into zatca_rate_gates(organization_id,environment) values($1,$2) on conflict do nothing',[claim.organization_id,claim.environment]);
   const gate=await c.query('select next_allowed_at>now() as delayed,next_allowed_at from zatca_rate_gates where organization_id=$1 and environment=$2 for update',[claim.organization_id,claim.environment]);
   if(gate.rows[0].delayed){await c.query("update zatca_submission_items set state='READY',signed_payload=$2,certificate_fingerprint=$3,retry_at=$4,lease_until=null,qr_code=$5,seller_vat=$6,submission_type=$7,credential_id=$8 where id=$1",[claim.id,JSON.stringify(payload),current.fingerprint,gate.rows[0].next_allowed_at,signed.qrCode||claim.qr_code,current.vat,current.type,current.credential.id]);return null;}
   await c.query("update zatca_rate_gates set next_allowed_at=now()+interval '2 seconds' where organization_id=$1 and environment=$2",[claim.organization_id,claim.environment]);
   const log=await c.query(`insert into zatca_submission_logs(organization_id,invoice_id,environment,submission_type,endpoint,status,uuid,invoice_hash,request_payload,submitted_by_user_id,queue_item_id,retry_count)
    values($1,$2,$3,$4,$5,'PENDING',$6,$7,$8,$9,$10,$11) returning id`,[claim.organization_id,claim.invoice_id,claim.environment,current.type,joinUrl(baseUrlFor(claim.environment),path),payload.uuid,payload.invoiceHash,JSON.stringify({uuid:payload.uuid,invoiceHash:payload.invoiceHash,invoiceBytes:payload.invoice.length,recoveryReason:claim.recovery_reason||null}),actor,claim.id,claim.attempts]);
   await c.query("update zatca_submission_items set state='SENDING',signed_payload=$2,qr_code=$3,credential_id=$4,certificate_fingerprint=$5,seller_vat=$6,submission_type=$7,attempts=attempts+1,first_sent_at=coalesce(first_sent_at,now()),lease_until=now()+interval '5 minutes',log_id=$8,retry_at=null where id=$1",[claim.id,JSON.stringify(payload),signed.qrCode||claim.qr_code,current.credential.id,current.fingerprint,current.vat,current.type,log.rows[0].id]);return log.rows[0].id;
  });
  if(!dispatch)return true;started=true;
  const credential={...current.credential,binarySecurityTokenEncrypted:current.credential.binary_security_token_encrypted,secretEncrypted:current.credential.secret_encrypted} as any;
  const result=await zatcaRequest({envMode:claim.environment,path,body:payload,authCredential:credential,rawResponse:true,headers:current.type==='CLEARANCE'?{'Clearance-Status':'1'}:{}});
  const decision=classifyZatcaResponse(result.httpStatus,result.data,current.type,payload.uuid,current.vat);
  const retry=decision.state==='RETRY'&&claim.attempts+1<5,recordState=retry?'RETRY':decision.state==='RETRY'?(claim.uncertain_outcome?'UNCERTAIN':'BLOCKED'):'RECEIVED';
  await recurringTransaction(async c=>{
   await c.query('update zatca_submission_logs set status=$2,response_payload=$3,http_status=$4,error_message=$5,zatca_status=$6,updated_at=now() where id=$1',[dispatch,decision.state==='ACCEPTED'?(decision.warnings?'ACCEPTED_WITH_WARNINGS':'ACCEPTED'):decision.state,JSON.stringify(result.data),String(result.httpStatus),decision.message,result.data?.clearanceStatus||result.data?.reportingStatus||decision.state]);
   await c.query("update zatca_submission_items set state=$2,response_payload=$3,http_status=$4,cleared_xml=$5,last_error=$6,lease_until=null,retry_at=case when $2='RETRY' then now()+make_interval(secs=>$7) else null end,updated_at=now() where id=$1 and state='SENDING' and lease_token=$8 and log_id=$9",[claim.id,recordState,JSON.stringify(result.data),result.httpStatus,result.data?.clearedInvoice||null,decision.message,retryDelay(claim.attempts+1,result.retryAfter),token,dispatch]);
  });
  if(recordState==='RECEIVED')await finalizeSubmission(claim.id);
 }catch(error){
  const safe=(error as any).statusCode?(error as Error).message:started?'Gateway outcome is uncertain. Review the stored payload and logs.':'Signing/preflight failed. Verify device configuration and certificate.';
  const state=started||claim.uncertain_outcome?'UNCERTAIN':'BLOCKED';
  await recurringTransaction(async c=>{
   const row=await c.query('select state,log_id,lease_token from zatca_submission_items where id=$1 for update',[claim.id]);
   if(!['PREPARING','SENDING'].includes(row.rows[0]?.state)||row.rows[0].lease_token!==token)return;
   await c.query("update zatca_submission_items set state=$2,uncertain_outcome=uncertain_outcome or $2='UNCERTAIN',last_error=$3,lease_until=null,updated_at=now() where id=$1",[claim.id,state,safe]);
   if(started&&row.rows[0].log_id)await c.query("update zatca_submission_logs set status='UNCERTAIN',error_message=$2,updated_at=now() where id=$1 and status='PENDING'",[row.rows[0].log_id,safe]);
  });
 }
 return true;
}
