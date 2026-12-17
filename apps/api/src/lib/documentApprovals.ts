import {db,purchaseBillsTable,journalEntriesTable} from '@workspace/db';
import {sql,eq} from 'drizzle-orm';
import {postJournalEntry,buildPurchaseBillDebitLines} from './accountingPost';
import {isUuid} from './partyStatement';
import {normalizeManualLines,validateManualLineOwnership} from './manualJournalValidation';
import {periodFailure} from './accountingPeriods';

export type ApprovalKind='BILL'|'JOURNAL';
export type ApprovalExecutor=Pick<typeof db,'execute'|'select'|'insert'|'update'|'delete'>;
export function approvalError(message:string,statusCode=400){return Object.assign(new Error(message),{statusCode});}
export function approvalFailure(error:unknown):any{
 error=periodFailure(error);
 let current=error as any;
 while(current?.cause&&!current.statusCode&&!current.code)current=current.cause;
 return current||error;
}
export function approvalKind(value:unknown):ApprovalKind{if(value!=='BILL'&&value!=='JOURNAL')throw approvalError('Select a purchase bill or manual journal.');return value;}
export function assertApprovalRole(role:string,kind:ApprovalKind){if(!['owner','admin','accountant',...(kind==='BILL'?['purchasing']:[])].includes(role))throw approvalError('Your role cannot manage this document.',403);}
export async function lockApprovalDocument(tx:ApprovalExecutor,org:string,branch:string|null,kind:ApprovalKind,id:string){
 if(!isUuid(id))throw approvalError('A valid document ID is required.');
 const result=kind==='BILL'?await tx.execute(sql`select id,organization_id,branch_id,bill_number as number,status,currency,total_amount as amount,created_by_user_id from purchase_bills where id=${id}::uuid and organization_id=${org}::uuid and branch_id is not distinct from ${branch}::uuid for update`)
 :await tx.execute(sql`select id,organization_id,branch_id,entry_number as number,source_document_type,entry_date,posting_date,status,total_debit as amount,created_by_user_id from journal_entries where id=${id}::uuid and organization_id=${org}::uuid and branch_id is not distinct from ${branch}::uuid and source_document_type in ('MANUAL_JOURNAL','MANUAL_JOURNAL_REVERSAL') for update`);
 const doc=result.rows[0];if(!doc)throw approvalError('Document not found in this organization and branch.',404);
 if(kind==='JOURNAL'){
  const currency=await tx.execute(sql`select min(statement_currency) as currency,count(distinct statement_currency)::int as currencies,count(*)::int as lines,coalesce(sum(debit),0)::text as debit,coalesce(sum(credit),0)::text as credit from journal_entry_lines where journal_entry_id=${id}::uuid`);
  const c=currency.rows[0];if(c.currencies!==1||Number(c.lines)<2||c.debit!==c.credit||c.debit!==String(doc.amount))throw approvalError('Journal lines and header totals must balance exactly in one currency.',409);doc.currency=c.currency;
 }
 return doc;
}
export async function requiredApproval(tx:ApprovalExecutor,org:string,branch:string|null,kind:ApprovalKind,currency:string,amount:string){
 const rows=await tx.execute(sql`select * from approval_policies where id=approval_required_policy(${org}::uuid,${branch}::uuid,${kind},${currency},${amount}::numeric) for share`);return rows.rows[0]||null;
}
export async function setApprovalActor(tx:ApprovalExecutor,actor:string){
 await tx.execute(sql`select set_config('app.approval_actor',${actor},true),set_config('app.all_modules_open',${process.env.ALL_MODULES_OPEN_BY_DEFAULT==='false'?'false':'true'},true)`);
}
async function actorAccess(tx:ApprovalExecutor,org:string,branch:string|null,kind:ApprovalKind,actor:string,approving=false){
 const rows=await tx.execute(sql`select role from organization_memberships where organization_id=${org}::uuid and user_id=${actor}::uuid and status='ACTIVE' and (branch_id is null or branch_id=${branch}::text) for share`);
 const role=String(rows.rows[0]?.role||'');assertApprovalRole(role,kind);
 if(approving&&!['owner','admin','accountant'].includes(role))throw approvalError('Your role cannot approve financial documents.',403);
}
async function event(tx:ApprovalExecutor,doc:any,kind:ApprovalKind,actor:string,action:string,requestId:string|null,reason:string|null){
 await tx.execute(sql`insert into approval_events(organization_id,branch_id,kind,document_id,request_id,action,actor_id,reason) values(${doc.organization_id}::uuid,${doc.branch_id}::uuid,${kind},${doc.id}::uuid,${requestId}::uuid,${action},${actor}::uuid,${reason})`);
}
export async function submitApproval(org:string,branch:string|null,kind:ApprovalKind,id:string,actor:string){return db.transaction(async tx=>{
 await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${org}),1)`);
 await actorAccess(tx,org,branch,kind,actor);
 await setApprovalActor(tx,actor);const doc=await lockApprovalDocument(tx,org,branch,kind,id);
 if(doc.status!=='DRAFT')throw approvalError('Only draft documents can be submitted for approval.',409);
 const policy=await requiredApproval(tx,org,branch,kind,String(doc.currency),String(doc.amount));if(!policy)throw approvalError('This document does not require approval. It can be posted directly.',409);
 const existing=await tx.execute(sql`select * from approval_requests where organization_id=${org}::uuid and kind=${kind} and document_id=${id}::uuid and status in ('PENDING','APPROVED') for update`);
 const fingerprint=await tx.execute(sql`select approval_fingerprint(${kind},${id}::uuid) as value`);
 if(existing.rows[0]?.policy_version===policy.version&&existing.rows[0]?.policy_id===policy.id&&existing.rows[0]?.fingerprint===fingerprint.rows[0].value)return existing.rows[0];
 if(existing.rows.length){
  await tx.execute(sql`update approval_requests set status='INVALIDATED',updated_at=now() where id=${existing.rows[0].id}::uuid`);
  await event(tx,doc,kind,actor,'INVALIDATE',String(existing.rows[0].id),'Document or approval rule changed');
 }
 const request=await tx.execute(sql`insert into approval_requests(organization_id,branch_id,kind,document_id,policy_id,policy_version,fingerprint,requester_id,creator_id,approver_ids,prevent_self,status)
 values(${org}::uuid,${branch}::uuid,${kind},${id}::uuid,${policy.id}::uuid,${policy.version}::int,approval_fingerprint(${kind},${id}::uuid),${actor}::uuid,${doc.created_by_user_id||actor}::uuid,${sql`ARRAY[${sql.join((policy.approver_ids as string[]).map(a=>sql`${a}::uuid`),sql`, `)}]`},${policy.prevent_self}::boolean,'PENDING') returning *`);
 await event(tx,doc,kind,actor,'SUBMIT',String(request.rows[0].id),null);return request.rows[0];
});}
export async function decideApproval(org:string,branch:string|null,kind:ApprovalKind,id:string,actor:string,action:'APPROVE'|'REJECT',reason:unknown,expectedRequestId?:string){return db.transaction(async tx=>{
 await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${org}),1)`);
 await actorAccess(tx,org,branch,kind,actor,true);
 await setApprovalActor(tx,actor);const doc=await lockApprovalDocument(tx,org,branch,kind,id);
 const result=await tx.execute(sql`select * from approval_requests where organization_id=${org}::uuid and kind=${kind} and document_id=${id}::uuid order by created_at desc,id desc limit 1 for update`),r=result.rows[0];
 if(!r||!['PENDING','APPROVED','REJECTED'].includes(String(r.status)))throw approvalError('Submit the current document for approval first.',409);
 if(expectedRequestId&&expectedRequestId!==r.id)throw approvalError('This approval round changed. Refresh before deciding.',409);
 if(!(r.approver_ids as string[]).includes(actor))throw approvalError('You are not a configured approver.',403);
 if(r.prevent_self&&(r.requester_id===actor||r.creator_id===actor))throw approvalError('Self-approval is disabled for this rule.',403);
 const prior=await tx.execute(sql`select action from approval_events where request_id=${r.id}::uuid and actor_id=${actor}::uuid and action in ('APPROVE','REJECT')`);
 if(prior.rows[0]?.action===action)return r;
 if(r.status!=='PENDING'||doc.status!=='DRAFT')throw approvalError('This approval round is closed.',409);
 const policy=await requiredApproval(tx,org,branch,kind,String(doc.currency),String(doc.amount));
 const fp=await tx.execute(sql`select approval_fingerprint(${kind},${id}::uuid) as fingerprint`);
 if(!policy||policy.id!==r.policy_id||policy.version!==r.policy_version||fp.rows[0].fingerprint!==r.fingerprint)throw approvalError('Document or rule changed. Resubmit for approval.',409);
 const note=String(reason||'').trim();if(note.length>1000||action==='REJECT'&&note.length<3)throw approvalError('Rejection reason must contain 3-1000 characters; approval notes must not exceed 1000.');
 await event(tx,doc,kind,actor,action,String(r.id),note||null);
 const count=await tx.execute(sql`select count(*)::int as count from approval_events where request_id=${r.id}::uuid and action='APPROVE'`);
 const status=action==='REJECT'?'REJECTED':Number(count.rows[0].count)===(r.approver_ids as string[]).length?'APPROVED':'PENDING';
 return (await tx.execute(sql`update approval_requests set status=${status},updated_at=now() where id=${r.id}::uuid returning *`)).rows[0];
});}
export async function postApprovalDocument(org:string,branch:string|null,kind:ApprovalKind,id:string,actor:string){return db.transaction(async tx=>{
 // Use the existing posting lock before taking document locks to keep lock order consistent.
 await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${org}),1)`);await setApprovalActor(tx,actor);
 await actorAccess(tx,org,branch,kind,actor);
 const doc=await lockApprovalDocument(tx,org,branch,kind,id);
 if(kind==='JOURNAL'&&doc.status==='POSTED')return {id,status:doc.status};
 if(kind==='BILL'&&['RECEIVED','PAID','PARTIALLY_PAID'].includes(String(doc.status))){
  const posted=await tx.execute(sql`select id from journal_entries where organization_id=${org}::uuid and source_document_type='PURCHASE_BILL' and source_document_id=${id}::uuid and status='POSTED' limit 1`);
  if(!posted.rows.length)throw approvalError('This received bill has no posted journal. An accountant must investigate before retrying.',409);
  return {id,status:doc.status};
 }
 if(doc.status!=='DRAFT')throw approvalError('Only draft documents can be posted.',409);
 await tx.execute(sql`select approval_assert(${kind},${id}::uuid)`);
 if(kind==='JOURNAL'){
  const lines=await tx.execute(sql`select account_id as "accountId",party_id as "partyId",statement_currency as "statementCurrency",debit,credit,description from journal_entry_lines where journal_entry_id=${id}::uuid order by sort_order,id`);
  const normalized=normalizeManualLines(lines.rows);
  if(doc.source_document_type!=='MANUAL_JOURNAL_REVERSAL')await validateManualLineOwnership(org,branch,normalized,tx);
  await tx.update(journalEntriesTable).set({status:'POSTED',updatedAt:new Date()}).where(eq(journalEntriesTable.id,id));
 }
 else {
  const [b]=await tx.select().from(purchaseBillsTable).where(eq(purchaseBillsTable.id,id));
  const supplier=await tx.execute(sql`select p.id from business_parties p where p.id=${b.supplierId}::uuid and p.organization_id=${org}::uuid and lower(p.status)='active' and (p.branch_id is null or p.branch_id is not distinct from ${branch}::uuid) and exists(select 1 from party_roles r where r.party_id=p.id and r.organization_id=p.organization_id and lower(r.role)='supplier') for share of p`);
  if(!supplier.rows.length)throw approvalError('An active supplier in this organization and branch is required.');
  const billItems=await tx.execute(sql`select account_id as "accountId", line_total as "lineTotal", tax_amount as "taxAmount", description from purchase_bill_items where bill_id=${id}::uuid order by sort_order, id`);
  await postJournalEntry({organizationId:org,branchId:branch,sourceDocumentType:'PURCHASE_BILL',sourceDocumentId:id,referenceNumber:b.billNumber,description:`Purchase bill ${b.billNumber}`,entryDate:b.billDate,idempotent:true,statementCurrency:b.currency,partyId:b.supplierId,
   lines:[...buildPurchaseBillDebitLines(billItems.rows as any[],b.subtotal),{accountCode:'10400',debit:b.taxAmount},{accountCode:'20100',credit:b.totalAmount}]},tx);
  await tx.update(purchaseBillsTable).set({status:'RECEIVED',updatedAt:new Date()}).where(eq(purchaseBillsTable.id,id));
 }
 await event(tx,doc,kind,actor,'POST',null,null);return {id,status:kind==='BILL'?'RECEIVED':'POSTED'};
});}
