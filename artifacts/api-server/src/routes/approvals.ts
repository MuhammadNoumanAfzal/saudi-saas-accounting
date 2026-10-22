import {Router,type RequestHandler} from 'express';
import {db,pool} from '@workspace/db';
import {sql} from 'drizzle-orm';
import {requireAuthentication} from '../middlewares/auth';
import {requireModule} from '../middlewares/moduleEntitlement';
import {getActiveBranchId} from '../lib/branchScope';
import {isUuid} from '../lib/partyStatement';
import {approvalKind,approvalError,approvalFailure,assertApprovalRole,lockApprovalDocument,requiredApproval,submitApproval,decideApproval,postApprovalDocument} from '../lib/documentApprovals';

const router=Router(),root='/organizations/:organizationId/approvals';
router.use(requireAuthentication);
router.use('/organizations/:organizationId',requireModule('accounting',['/approvals']));
const wrap=(fn:(req:any,org:string,branch:string|null,actor:string,role:string)=>Promise<unknown>):RequestHandler=>async(req,res)=>{
 try{
  const org=String(req.params.organizationId),role=res.locals.partyMembership?.role;
  if(!isUuid(org))throw approvalError('Invalid organization.');
  if(!['owner','admin','accountant','purchasing'].includes(role))throw approvalError('Your role cannot access approvals.',403);
  const branch=await getActiveBranchId(req,res,org);res.set('Cache-Control','private, no-store');
  res.json(await fn(req,org,branch,res.locals.partyUser.id,role));
 }catch(e){const err=approvalFailure(e);req.log?.error({err:e},'Approval operation failed');
  res.status(err.statusCode||(['23514','23505','40P01','40001'].includes(err.code)?409:503)).json({error:err.statusCode?err.message:err.code==='23514'?err.message:'Approval operation could not complete. Refresh and retry; no partial changes were saved.'});}
};
function page(q:any){const p=Number(q.page||1),size=Number(q.pageSize||25);if(!Number.isInteger(p)||p<1||p>100000||!Number.isInteger(size)||size<1||size>100)throw approvalError('Invalid pagination.');return {p,size};}
router.get(root+'/policies',wrap(async(req,org,branch)=>{
 const {p,size}=page(req.query);
 return {items:(await pool.query('select * from approval_policies where organization_id=$1 and branch_id is not distinct from $2::uuid order by kind,currency,id limit $3 offset $4',[org,branch,size,(p-1)*size])).rows,
  total:(await pool.query('select count(*)::int as total from approval_policies where organization_id=$1 and branch_id is not distinct from $2::uuid',[org,branch])).rows[0].total};
}));
router.get(root+'/approvers',wrap(async(req,org,branch)=>{
 const {p,size}=page(req.query),term='%'+String(req.query.search||'').trim().slice(0,100).replace(/[\\%_]/g,'\\$&')+'%';
 const scope="m.organization_id=$1 and m.status='ACTIVE' and m.role in ('owner','admin','accountant') and (m.branch_id is null or m.branch_id=$2::text) and (u.email ilike $3 or u.display_name ilike $3)";
 return {items:(await pool.query(`select u.id,u.display_name,u.email,m.role from organization_memberships m join users u on u.id=m.user_id where ${scope} order by u.display_name,u.id limit $4 offset $5`,[org,branch,term,size,(p-1)*size])).rows,
  total:(await pool.query(`select count(*)::int as total from organization_memberships m join users u on u.id=m.user_id where ${scope}`,[org,branch,term])).rows[0].total};
}));
router.put(root+'/policies',wrap(async(req,org,branch,actor,role)=>{
 if(!['owner','admin'].includes(role))throw approvalError('Only owners and admins can configure approval rules.',403);
 const kind=approvalKind(req.body?.kind),currency=String(req.body?.currency||'').toUpperCase(),threshold=String(req.body?.threshold??'');
 const ids=req.body?.approverIds;
 if(!/^[A-Z]{3}$/.test(currency)||!/^\d{1,16}(\.\d{1,2})?$/.test(threshold)||!Array.isArray(ids)||ids.length<1||ids.length>20||ids.some(id=>!isUuid(id))||new Set(ids).size!==ids.length)throw approvalError('Provide currency, a non-negative threshold with at most two decimals, and 1-20 distinct approvers.');
 if(typeof req.body.preventSelf!=='boolean'||typeof req.body.enabled!=='boolean')throw approvalError('Self-approval and enabled settings must be boolean.');
 return db.transaction(async tx=>{
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${org}),1)`);
  const valid=await tx.execute(sql`select user_id from organization_memberships where organization_id=${org}::uuid and user_id in (${sql.join(ids.map(id=>sql`${id}::uuid`),sql`,`)}) and status='ACTIVE' and role in ('owner','admin','accountant') and (branch_id is null or branch_id=${branch}::text) for share`);
  if(valid.rows.length!==ids.length)throw approvalError('All approvers must be active owners, admins or accountants with access to this branch.');
  const array=sql`ARRAY[${sql.join(ids.map(id=>sql`${id}::uuid`),sql`, `)}]`;
  const existing=await tx.execute(sql`select id from approval_policies where organization_id=${org}::uuid and branch_id is not distinct from ${branch}::uuid and kind=${kind} and currency=${currency} for update`);
  const result=existing.rows[0]?await tx.execute(sql`update approval_policies set threshold=${threshold}::numeric,approver_ids=${array},prevent_self=${req.body.preventSelf}::boolean,enabled=${req.body.enabled}::boolean,version=version+1,updated_at=now() where id=${existing.rows[0].id}::uuid returning *`)
   :await tx.execute(sql`insert into approval_policies(organization_id,branch_id,kind,currency,threshold,approver_ids,prevent_self,enabled) values(${org}::uuid,${branch}::uuid,${kind},${currency},${threshold}::numeric,${array},${req.body.preventSelf}::boolean,${req.body.enabled}::boolean) returning *`);
  await tx.execute(sql`insert into approval_events(organization_id,branch_id,kind,document_id,request_id,action,actor_id,reason)
   select organization_id,branch_id,kind,document_id,id,'INVALIDATE',${actor}::uuid,'Approval rule changed' from approval_requests where policy_id=${result.rows[0].id}::uuid and status in ('PENDING','APPROVED')`);
  await tx.execute(sql`update approval_requests set status='INVALIDATED',updated_at=now() where policy_id=${result.rows[0].id}::uuid and status in ('PENDING','APPROVED')`);
  await tx.execute(sql`insert into approval_events(organization_id,branch_id,kind,action,actor_id,details) values(${org}::uuid,${branch}::uuid,${kind},'POLICY_CHANGE',${actor}::uuid,${JSON.stringify(result.rows[0])}::jsonb)`);
  return result.rows[0];
 });
}));
router.get(root,wrap(async(req,org,branch,actor,role)=>{
 const {p,size}=page(req.query),status=String(req.query.status||'PENDING'),search='%'+String(req.query.search||'').trim().slice(0,100).replace(/[\\%_]/g,'\\$&')+'%';
 if(!['ALL','PENDING','APPROVED','REJECTED','INVALIDATED'].includes(status))throw approvalError('Invalid approval status.');
 const scope="r.organization_id=$1 and r.branch_id is not distinct from $2::uuid and ($3='ALL' or r.status=$3) and ($4::boolean or r.requester_id=$5::uuid or $5::uuid=any(r.approver_ids)) and coalesce(b.bill_number,j.entry_number,'') ilike $6";
 const join="from approval_requests r left join purchase_bills b on r.kind='BILL' and b.id=r.document_id and b.organization_id=r.organization_id left join journal_entries j on r.kind='JOURNAL' and j.id=r.document_id and j.organization_id=r.organization_id";
 const values=[org,branch,status,['owner','admin'].includes(role),actor,search];
 return {items:(await pool.query(`select r.*,coalesce(b.bill_number,j.entry_number) as number,coalesce(b.total_amount,j.total_debit)::text as amount,coalesce(b.currency,(select min(statement_currency) from journal_entry_lines where journal_entry_id=j.id)) as currency ${join} where ${scope} order by r.created_at desc,r.id limit $7 offset $8`,[...values,size,(p-1)*size])).rows,
  total:(await pool.query(`select count(*)::int as total ${join} where ${scope}`,values)).rows[0].total};
}));
router.get(root+'/:kind/:documentId',wrap(async(req,org,branch,_actor,role)=>{
 const kind=approvalKind(req.params.kind);assertApprovalRole(role,kind);const {p,size}=page(req.query);
 return db.transaction(async tx=>{
  const doc=await lockApprovalDocument(tx,org,branch,kind,String(req.params.documentId)),policy=await requiredApproval(tx,org,branch,kind,String(doc.currency),String(doc.amount));
  const requests=await tx.execute(sql`select r.*,coalesce((select jsonb_agg(actor_id) from approval_events e where e.request_id=r.id and action='APPROVE'),'[]') as approved_by from approval_requests r where organization_id=${org}::uuid and kind=${kind} and document_id=${doc.id}::uuid order by created_at desc,id desc limit 1`);
  const events=await tx.execute(sql`select id,action,actor_id,reason,created_at from approval_events where organization_id=${org}::uuid and branch_id is not distinct from ${branch}::uuid and kind=${kind} and document_id=${doc.id}::uuid order by id desc limit ${size} offset ${(p-1)*size}`);
  const count=await tx.execute(sql`select count(*)::int as total from approval_events where organization_id=${org}::uuid and kind=${kind} and document_id=${doc.id}::uuid`);
  return {document:doc,required:!!policy,request:requests.rows[0]||null,events:events.rows,total:count.rows[0].total};
 });
}));
router.post(root+'/:kind/:documentId/:action',wrap(async(req,org,branch,actor,role)=>{
 const kind=approvalKind(req.params.kind);assertApprovalRole(role,kind);
 const id=String(req.params.documentId),action=String(req.params.action);
 if(action==='submit')return submitApproval(org,branch,kind,id,actor);
 if(action==='post')return postApprovalDocument(org,branch,kind,id,actor);
 if(action==='approve'||action==='reject'){
  if(!isUuid(String(req.body?.requestId||'')))throw approvalError('The current approval request ID is required. Refresh the document.');
  if(!['owner','admin','accountant'].includes(role))throw approvalError('Your role cannot approve financial documents.',403);
  return decideApproval(org,branch,kind,id,actor,action==='approve'?'APPROVE':'REJECT',req.body?.reason,req.body.requestId);
 }
 throw approvalError('Unsupported approval action.');
}));
export default router;
