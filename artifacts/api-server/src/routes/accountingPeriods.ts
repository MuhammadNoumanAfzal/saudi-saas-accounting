import { Router } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '@workspace/db';
import { requireAuthentication } from '../middlewares/auth';
import { requireModule } from '../middlewares/moduleEntitlement';
import { getActiveBranchId,assertBranchAccess } from '../lib/branchScope';
import { isUuid,statementOptions } from '../lib/partyStatement';
import { periodAction,periodChecklist,periodError,periodFailure,periodPolicy } from '../lib/accountingPeriods';
const router=Router(),root='/organizations/:organizationId/accounting/periods';
router.use(requireAuthentication);
router.use('/organizations/:organizationId',requireModule('accounting',['/accounting/periods']));
router.use(root,async(req,res,next)=>{
 try{
  const org=String(req.params.organizationId),member=res.locals.partyMembership;
  if(!isUuid(org))throw periodError('A valid organization id is required.');
  if(!periodPolicy.read.includes(member?.role))throw periodError('Your role cannot access accounting periods.',403);
  if(req.query.branchId==='all'){
   if(!['owner','admin'].includes(member.role)&&member.branchId)throw periodError('Organization-wide periods are outside your assigned branch.',403);
   res.locals.periodBranch=null;
  }else {
   const explicit=String(req.query.branchId||req.headers['x-branch-id']||'');
   if(explicit){
    if(!isUuid(explicit))throw periodError('A valid branch id is required.');
    if(member.branchId&&!['owner','admin'].includes(member.role)&&member.branchId!==explicit)throw periodError('Period branch is outside your assigned scope.',403);
    await assertBranchAccess(org,explicit);res.locals.periodBranch=explicit;
   }else res.locals.periodBranch=await getActiveBranchId(req,res,org);
  }
  next();
 }catch(e){const err=periodFailure(e);res.status(err.statusCode||403).json({error:err.message});}
});
const where=(req:any,res:any)=>sql`p.organization_id=${String(req.params.organizationId)}::uuid ${res.locals.periodBranch?sql`and (p.branch_id=${res.locals.periodBranch}::uuid or p.branch_id is null)`:sql``}`;
router.get(root,async(req,res)=>{
 try{
  const o=statementOptions(req.query),scope=where(req,res);
  const rows=await db.execute(sql`with scoped as (select * from accounting_periods p where ${scope})
    select jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(r) order by r.start_date desc,r.id) from
      (select * from scoped order by start_date desc,id limit ${o.pageSize} offset ${(o.page-1)*o.pageSize}) r),'[]'::jsonb),
      'total',(select count(*) from scoped)) as report`);
  res.set('Cache-Control','private, no-store').json({...rows.rows[0].report as object,policy:periodPolicy});
 }catch(e){const err=periodFailure(e);res.status(err.statusCode||503).json({error:err.statusCode?err.message:'Period list could not be loaded.'});}
});
router.get(root+'/posting-check',async(req,res)=>{
 try {
  const dates=statementOptions({startDate:req.query.entryDate,endDate:req.query.postingDate||req.query.entryDate});
  if(!req.query.entryDate)throw periodError('Entry date is required.');
  await db.transaction(async tx=>{
   await tx.execute(sql`select accounting_period_lock(${String(req.params.organizationId)}::uuid)`);
   await tx.execute(sql`select accounting_assert_date_open(${String(req.params.organizationId)}::uuid,${res.locals.periodBranch}::uuid,${dates.startDate}::date)`);
   await tx.execute(sql`select accounting_assert_date_open(${String(req.params.organizationId)}::uuid,${res.locals.periodBranch}::uuid,${dates.endDate}::date)`);
  });
  res.set('Cache-Control','private, no-store').json({allowed:true});
 }catch(e){const err=periodFailure(e);res.status(err.statusCode||503).json({error:err.statusCode?err.message:'Posting period could not be verified.',code:err.code});}
});
router.get(root+'/:periodId',async(req,res)=>{
 try{
  const id=String(req.params.periodId);if(!isUuid(id))throw periodError('A valid period id is required.');
  const o=statementOptions(req.query),org=String(req.params.organizationId);
  const result=await db.transaction(async tx=>{
   await tx.execute(sql`set transaction isolation level repeatable read, read only`);
   const period=(await tx.execute(sql`select * from accounting_periods p where ${where(req,res)} and p.id=${id}::uuid`)).rows[0];
   if(!period)throw periodError('Period not found in this organization/branch.',404);
   const dates=(await tx.execute(sql`select start_date::text as start,end_date::text as end from accounting_periods where id=${id}::uuid`)).rows[0];
   const checklist=await periodChecklist(tx,org,period.branch_id as string|null,String(dates.start),String(dates.end));
   const events=await tx.execute(sql`with events as (select * from accounting_period_events where organization_id=${org}::uuid and period_id=${id}::uuid)
     select jsonb_build_object('total',(select count(*) from events),'items',coalesce((select jsonb_agg(to_jsonb(p) order by p.version desc) from
       (select * from events order by version desc limit ${o.pageSize} offset ${(o.page-1)*o.pageSize}) p),'[]'::jsonb)) as history`);
   return {period,checklist,history:events.rows[0].history,policy:periodPolicy};
  });res.set('Cache-Control','private, no-store').json(result);
 }catch(e){const err=periodFailure(e);res.status(err.statusCode||503).json({error:err.statusCode?err.message:'Period details could not be loaded.'});}
});
for(const action of ['create','review','close','reopen'] as const){
 router.post(action==='create'?root:root+'/:periodId/'+action,async(req,res)=>{
  try{
   const result=await periodAction({org:String(req.params.organizationId),branch:res.locals.periodBranch,actor:res.locals.partyUser.id,
    role:res.locals.partyMembership.role,action,id:action==='create'?undefined:String(req.params.periodId),requestKey:String(req.header('Idempotency-Key')||''),body:req.body});
   res.status(action==='create'?201:200).json(result);
  }catch(e:any){
   const err=periodFailure(e),database=err.cause||err;
   const status=err.statusCode||(database.code==='42501'?403:database.code==='23514'||database.code==='23505'?409:503);
   res.status(status).json({error:err.statusCode?err.message:status===409?'Period conflicts with an existing definition or its current state. Refresh before continuing.':status===403?'Your role or branch cannot perform this period action.':'Period action failed. No partial changes were saved.',code:err.code});
  }
 });
}
export default router;
