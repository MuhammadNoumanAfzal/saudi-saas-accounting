import {Router,type RequestHandler} from 'express';
import {pool} from '@workspace/db';
import {requireAuthentication} from '../middlewares/auth';
import {requireModule} from '../middlewares/moduleEntitlement';
import {getActiveBranchId} from '../lib/branchScope';
import {isUuid} from '../lib/partyStatement';
import {recurringError} from '../lib/recurringCalendar';
import {createRecurringSchedule,changeRecurringState,recurringRoles} from '../lib/recurringInvoices';

const router=Router(),root='/organizations/:organizationId/recurring-invoices';
router.use(requireAuthentication);
router.use('/organizations/:organizationId',requireModule('sales',['/recurring-invoices']));
const wrap=(fn:(req:any,org:string,branch:string|null,actor:string)=>Promise<unknown>,write=false):RequestHandler=>async(req,res)=>{
 try{
  const org=String(req.params.organizationId);
  if(!isUuid(org)||req.params.scheduleId&&!isUuid(String(req.params.scheduleId)))throw recurringError('Valid organization/schedule IDs are required.');
  if(write&&!recurringRoles.includes(res.locals.partyMembership?.role))throw recurringError('Only owners, admins, accountants and sales staff can manage schedules.',403);
  if(![...recurringRoles,'viewer'].includes(res.locals.partyMembership?.role))throw recurringError('Your role cannot access recurring schedules.',403);
  const branch=await getActiveBranchId(req,res,org);
  res.set('Cache-Control','private, no-store');res.json(await fn(req,org,branch,res.locals.partyUser.id));
 }catch(e){const error=e as any;if(error.statusCode)return void res.status(error.statusCode).json({error:error.message});
  req.log?.error({err:e},'Recurring schedule request failed');res.status(error.code==='23505'?409:503).json({error:error.code==='23505'?'This schedule/run already exists. Refresh and retry.':'Recurring operation could not complete. No partial changes were saved.'});}
};
export function recurringPage(q:any){
 const page=Number(q.page??1),size=Number(q.pageSize??25);
 if(!Number.isInteger(page)||page<1||page>100000||!Number.isInteger(size)||size<1||size>100)throw recurringError('Invalid pagination.');return {page,size};
}
router.get(root,wrap(async(req,org,branch)=>{
 const {page,size}=recurringPage(req.query),status=String(req.query.status||'ALL'),search=String(req.query.search||'').trim().slice(0,100);
 if(!['ALL','ACTIVE','PAUSED','CANCELLED','COMPLETED'].includes(status))throw recurringError('Invalid schedule status.');
 const values=[org,branch,status,'%'+search.replace(/[\\%_]/g,'\\$&')+'%'];
 const scope="s.organization_id=$1 and s.branch_id is not distinct from $2::uuid and ($3='ALL' or s.status=$3) and s.title ilike $4";
 const rows=await pool.query(`select s.id,s.title,s.frequency,s.start_date::text as "startDate",s.end_date::text as "endDate",s.next_run::text as "nextRun",s.status,s.retry_at as "retryAt",
  p.display_name as "customerName",s.template->>'currency' as currency,s.template->>'totalAmount' as "totalAmount"
  from recurring_invoice_schedules s join business_parties p on p.id=s.customer_id where ${scope} order by s.created_at desc,s.id limit $5 offset $6`,[...values,size,(page-1)*size]);
 const count=await pool.query(`select count(*)::int as total from recurring_invoice_schedules s where ${scope}`,values);
 return {items:rows.rows,total:count.rows[0].total};
}));
router.get(root+'/templates',wrap(async(req,org,branch)=>{
 const {page,size}=recurringPage(req.query),search='%'+String(req.query.search||'').trim().slice(0,100).replace(/[\\%_]/g,'\\$&')+'%';
 const scope="organization_id=$1 and branch_id is not distinct from $2::uuid and invoice_type in ('STANDARD','SIMPLIFIED') and status<>'CANCELLED' and (invoice_number ilike $3 or customer_name ilike $3)";
 return {items:(await pool.query(`select id,invoice_number as "invoiceNumber",customer_name as "customerName",currency,total_amount as "totalAmount" from invoices where ${scope} order by created_at desc,id limit $4 offset $5`,[org,branch,search,size,(page-1)*size])).rows,
  total:(await pool.query(`select count(*)::int as total from invoices where ${scope}`,[org,branch,search])).rows[0].total};
}));
router.post(root,wrap(async(req,org,branch,actor)=>{
 if(!isUuid(String(req.body?.creationKey)))throw recurringError('An idempotency creation key is required.');
 if(req.body?.sourceInvoiceId&&!isUuid(String(req.body.sourceInvoiceId)))throw recurringError('Select a valid source invoice.');
 return createRecurringSchedule(org,branch,actor,req.body);
},true));
router.post(root+'/:scheduleId/state',wrap((req,org,branch,actor)=>changeRecurringState(org,branch,actor,String(req.params.scheduleId),req.body?.action),true));
router.get(root+'/:scheduleId/history',wrap(async(req,org,branch)=>{
 const {page,size}=recurringPage(req.query),values=[req.params.scheduleId,org,branch];
 const schedule=await pool.query('select id,title,template from recurring_invoice_schedules where id=$1 and organization_id=$2 and branch_id is not distinct from $3::uuid',values);
 if(!schedule.rows.length)throw recurringError('Schedule not found in this branch.',404);
 const runs=await pool.query(`select r.id,r.scheduled_date::text as "scheduledDate",r.status,r.attempts,r.error_message as error,r.executed_at as "executedAt",r.invoice_id as "invoiceId",i.invoice_number as "invoiceNumber"
  from recurring_invoice_runs r left join invoices i on i.id=r.invoice_id and i.organization_id=r.organization_id where r.schedule_id=$1 and r.organization_id=$2 order by r.scheduled_date desc,r.id limit $3 offset $4`,[values[0],org,size,(page-1)*size]);
 return {items:runs.rows,total:(await pool.query('select count(*)::int as total from recurring_invoice_runs where schedule_id=$1 and organization_id=$2',[values[0],org])).rows[0].total,
  template:schedule.rows[0].template};
}));
export default router;
