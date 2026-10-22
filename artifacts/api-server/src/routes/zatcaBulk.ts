import {Router,type RequestHandler} from 'express';
import {pool} from '@workspace/db';
import {requireAuthentication} from '../middlewares/auth';
import {requireModule} from '../middlewares/moduleEntitlement';
import {getActiveBranchId} from '../lib/branchScope';
import {isUuid} from '../lib/partyStatement';
import {submissionError} from '../lib/zatcaCertificate';
import {checkedEnvironment,enqueueSubmissions,recoverSubmission,submissionPreflight,submissionRoles} from '../lib/zatcaSubmission';

const router=Router(),root='/organizations/:organizationId/zatca/bulk';
router.use(requireAuthentication);
router.use('/organizations/:organizationId',requireModule('zatca',['/zatca/bulk']));
function page(q:any){const p=Number(q.page||1);if(!Number.isInteger(p)||p<1||p>100000)throw submissionError('Invalid page.',400);return {limit:25,offset:(p-1)*25};}
const wrap=(fn:(req:any,org:string,branch:string|null,actor:string,role:string)=>Promise<unknown>,write=false):RequestHandler=>async(req,res)=>{
 try{
  const org=String(req.params.organizationId),role=res.locals.partyMembership?.role;
  if(!isUuid(org)||Object.entries(req.params).some(([k,v])=>k!=='organizationId'&&!isUuid(String(v))))throw submissionError('Invalid organization/job/item ID.',400);
  if(!(write?submissionRoles:[...submissionRoles,'viewer']).includes(role))throw submissionError('Your role cannot access this action.',403);
  const branch=await getActiveBranchId(req,res,org);
  res.set('Cache-Control','private, no-store');res.json(await fn(req,org,branch,res.locals.partyUser.id,role));
 }catch(e){const error=e as any;req.log?.error({err:e},'ZATCA bulk request failed');
  res.status(error.statusCode|| (error.code==='23505'?409:503)).json({error:error.statusCode?error.message:error.code==='23505'?'A submission already exists. Open its history.':'Submission operation could not complete. Refresh its history before retrying.'});}
};
router.get(root+'/candidates',wrap(async(req,org,branch)=>{
 const env=checkedEnvironment(req.query.envMode),{limit,offset}=page(req.query),search='%'+String(req.query.search||'').trim().slice(0,100).replace(/[\\%_]/g,'\\$&')+'%';
 const scope=`i.organization_id=$1 and i.branch_id is not distinct from $2::uuid and i.status not in ('DRAFT','CANCELLED') and (i.invoice_number ilike $4 or i.customer_name ilike $4)
  and not exists(select 1 from zatca_submission_items s where s.organization_id=$1 and s.invoice_id=i.id and s.environment=$3)`;
 const values=[org,branch,env,search];
 return {items:(await pool.query(`select i.id,i.invoice_number as "invoiceNumber",i.customer_name as "customerName",i.invoice_type as "invoiceType",i.total_amount as "totalAmount",i.currency,i.status from invoices i where ${scope} order by i.created_at desc,i.id limit $5 offset $6`,[...values,limit,offset])).rows,
  total:(await pool.query(`select count(*)::int as total from invoices i where ${scope}`,values)).rows[0].total};
}));
router.post(root+'/jobs',wrap(async(req,org,branch,actor)=>{
 const ids=req.body?.invoiceIds,env=checkedEnvironment(req.body?.envMode),key=String(req.body?.creationKey||'');
 if(!isUuid(key)||!Array.isArray(ids)||!ids.length||ids.length>50||!ids.every(id=>typeof id==='string'&&isUuid(id)))throw submissionError('Select 1-50 invoice IDs and supply an idempotency key.',400);
 await submissionPreflight(org,branch,ids[0],env,actor,'BULK');
 return enqueueSubmissions(org,branch,env,actor,ids,key);
},true));
router.get(root+'/jobs',wrap(async(req,org,branch)=>{
 const env=checkedEnvironment(req.query.envMode),{limit,offset}=page(req.query);
 const jobs=await pool.query(`select j.id,j.created_at as "createdAt",j.environment,j.mode,
  (select jsonb_object_agg(state,n) from (select state,count(*)::int n from zatca_submission_items where job_id=j.id and organization_id=j.organization_id group by state) c) as counts
  from zatca_submission_jobs j where organization_id=$1 and branch_id is not distinct from $2::uuid and environment=$3 order by created_at desc,id limit $4 offset $5`,[org,branch,env,limit,offset]);
 return {items:jobs.rows,total:(await pool.query('select count(*)::int as total from zatca_submission_jobs where organization_id=$1 and branch_id is not distinct from $2::uuid and environment=$3',[org,branch,env])).rows[0].total};
}));
router.get(root+'/jobs/:jobId',wrap(async(req,org,branch)=>{
 const {limit,offset}=page(req.query),values=[req.params.jobId,org,branch];
 if(!(await pool.query('select 1 from zatca_submission_jobs where id=$1 and organization_id=$2 and branch_id is not distinct from $3::uuid',values)).rows.length)throw submissionError('Job not found.',404);
 return {items:(await pool.query(`select s.id,s.invoice_id as "invoiceId",i.invoice_number as "invoiceNumber",s.state,s.attempts,s.last_error as error,s.retry_at as "retryAt",s.first_sent_at as "firstSentAt",s.response_payload->'validationResults' as validation,s.recovery_reason as "recoveryReason"
  from zatca_submission_items s join invoices i on i.id=s.invoice_id and i.organization_id=s.organization_id where s.job_id=$1 and s.organization_id=$2 order by s.id limit $3 offset $4`,[values[0],org,limit,offset])).rows,
  total:(await pool.query('select count(*)::int as total from zatca_submission_items where job_id=$1 and organization_id=$2',[values[0],org])).rows[0].total};
}));
router.get(root+'/items/:itemId/logs',wrap(async(req,org,branch)=>{
 const {limit,offset}=page(req.query),values=[req.params.itemId,org,branch];
 const item=(await pool.query('select state,last_error,recovery_reason,recovery_actor,first_sent_at from zatca_submission_items where id=$1 and organization_id=$2 and branch_id is not distinct from $3::uuid',values)).rows[0];
 if(!item)throw submissionError('Submission item not found.',404);
 return {item,items:(await pool.query(`select id,status,http_status as "httpStatus",uuid,invoice_hash as "invoiceHash",
  jsonb_build_object('validationResults',response_payload->'validationResults','clearanceStatus',response_payload->'clearanceStatus','reportingStatus',response_payload->'reportingStatus') as response,
  error_message as error,submitted_at as "submittedAt",request_payload->>'recoveryReason' as "recoveryReason" from zatca_submission_logs where queue_item_id=$1 and organization_id=$2 order by submitted_at desc,id limit $3 offset $4`,[values[0],org,limit,offset])).rows,
  total:(await pool.query('select count(*)::int as total from zatca_submission_logs where queue_item_id=$1 and organization_id=$2',[values[0],org])).rows[0].total};
}));
router.post(root+'/items/:itemId/retry',wrap((req,org,branch,actor,role)=>recoverSubmission(org,branch,String(req.params.itemId),actor,req.body?.action,req.body?.reason,req.body?.acknowledge===true,role),true));
router.get(root+'/items/:itemId/artifact',wrap(async(req,org,branch)=>{
 const item=(await pool.query('select signed_payload,cleared_xml,state from zatca_submission_items where id=$1 and organization_id=$2 and branch_id is not distinct from $3::uuid',[req.params.itemId,org,branch])).rows[0];
 if(!item)throw submissionError('Submission item not found.',404);
 const encoded=item.state==='ACCEPTED'&&item.cleared_xml?item.cleared_xml:item.signed_payload?.invoice;
 if(!encoded)throw submissionError('The original XML is not stored for this attempt. Do not regenerate accepted or uncertain evidence.');
 return {xml:Buffer.from(encoded,'base64').toString('utf8'),uuid:item.signed_payload?.uuid,invoiceHash:item.signed_payload?.invoiceHash,state:item.state};
}));
export default router;
