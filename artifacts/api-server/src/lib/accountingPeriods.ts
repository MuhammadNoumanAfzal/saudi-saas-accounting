import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { db } from '@workspace/db';
import { isUuid,statementOptions } from './partyStatement';
export const periodPolicy={define:['owner','accountant'],review:['accountant'],close:['owner'],reopen:['owner'],read:['owner','accountant','viewer','admin'],
  reversal:'Both original and reversal entry/posting dates must be open.',drafts:'Drafts and reports remain accessible.',reviewNotice:'Definition review is not financial certification; the owner acknowledges the current close checklist.'};
export const periodError=(message:string,statusCode=400)=>Object.assign(new Error(message),{statusCode});
export function periodFailure(error: any): any {
  const seen=new Set();let current=error;
  while(current&&!seen.has(current)){seen.add(current);
    if(String(current.message||'').includes('ACCOUNTING_PERIOD_REQUIRED:'))return Object.assign(periodError('An open accounting period covering the entry and posting dates is required. Define a period before posting.',409),{code:'ACCOUNTING_PERIOD_REQUIRED'});
    if(String(current.message||'').includes('ACCOUNTING_PERIOD_CLOSED:'))return Object.assign(periodError(String(current.message).slice(String(current.message).indexOf('ACCOUNTING_PERIOD_CLOSED:')),409),{code:'ACCOUNTING_PERIOD_CLOSED'});
    if(['40001','40P01'].includes(current.code))return Object.assign(periodError('Posting conflicted with a period change. Refresh and retry with the same request key; no partial changes were saved.',409),{code:'ACCOUNTING_RETRY_REQUIRED'});
    current=current.cause;
  }
  return error;
}
export async function periodChecklist(tx:Pick<typeof db,'execute'>,org:string,branch:string|null,start:string,end:string){
  const result=await tx.execute(sql`with movements as (
    select l.statement_currency,l.debit-l.credit as amount,l.reconciled_at from journal_entries j
    join journal_entry_lines l on l.journal_entry_id=j.id
    where j.organization_id=${org} and j.status='POSTED' ${branch?sql`and j.branch_id=${branch}::uuid`:sql``}
    and exists(select 1 from bank_accounts b where b.account_id=l.account_id and b.organization_id=j.organization_id
      and (b.branch_id is null or b.branch_id=j.branch_id))
    and j.entry_date>=${start}::date::timestamp at time zone 'Asia/Riyadh'
    and j.entry_date<(${end}::date+1)::timestamp at time zone 'Asia/Riyadh'
  ) select jsonb_build_object('unreconciled',coalesce((select jsonb_agg(to_jsonb(g)) from
    (select statement_currency as currency,count(*)::int as count,round(sum(amount),2)::text as balance from movements where reconciled_at is null group by statement_currency) g),'[]'::jsonb),
    'failedZatca',(select count(*)::int from zatca_submission_items q join invoices i on i.id=q.invoice_id and i.organization_id=q.organization_id
      where q.organization_id=${org} ${branch?sql`and q.branch_id=${branch}::uuid`:sql``} and q.state in ('FAILED','REJECTED','BLOCKED')
      and i.issue_date>=${start}::date::timestamp at time zone 'Asia/Riyadh' and i.issue_date<(${end}::date+1)::timestamp at time zone 'Asia/Riyadh'),
    'uncertainZatca',(select count(*)::int from zatca_submission_items q join invoices i on i.id=q.invoice_id and i.organization_id=q.organization_id
      where q.organization_id=${org} ${branch?sql`and q.branch_id=${branch}::uuid`:sql``} and (q.uncertain_outcome or q.state in ('SENDING','UNCERTAIN'))
      and i.issue_date>=${start}::date::timestamp at time zone 'Asia/Riyadh' and i.issue_date<(${end}::date+1)::timestamp at time zone 'Asia/Riyadh'),
    'failedRecurring',(select count(*)::int from recurring_invoice_runs r join recurring_invoice_schedules s on s.id=r.schedule_id and s.organization_id=r.organization_id
      where r.organization_id=${org} ${branch?sql`and s.branch_id=${branch}::uuid`:sql``} and r.status='FAILED' and r.scheduled_date between ${start}::date and ${end}::date),
    'draftJournals',(select count(*)::int from journal_entries j where j.organization_id=${org} ${branch?sql`and j.branch_id=${branch}::uuid`:sql``}
      and j.status='DRAFT' and (j.entry_date at time zone 'Asia/Riyadh')::date between ${start}::date and ${end}::date),
    'legacyJournals',(select count(*)::int from journal_entries j where j.organization_id=${org} ${branch?sql`and j.branch_id=${branch}::uuid`:sql``}
      and j.status in ('REVERSED','CANCELLED') and (j.entry_date at time zone 'Asia/Riyadh')::date between ${start}::date and ${end}::date)) as checklist`);
  return result.rows[0].checklist as {unreconciled:Array<{currency:string;count:number;balance:string}>;failedZatca:number;uncertainZatca:number;failedRecurring:number;draftJournals:number;legacyJournals:number};
}
export async function periodAction(input:{org:string;branch:string|null;actor:string;role:string;action:'create'|'review'|'close'|'reopen';id?:string;requestKey:string;body:any}){
  if(!periodPolicy[input.action==='create'?'define':input.action].includes(input.role))throw periodError('Your role cannot '+input.action+' accounting periods.',403);
  if(!isUuid(input.org)||!isUuid(input.actor)||!isUuid(input.requestKey)||input.id&&!isUuid(input.id))throw periodError('Valid ids and an Idempotency-Key UUID are required.');
  const reason=typeof input.body?.reason==='string'?input.body.reason.trim():'';
  if(reason.length<5||reason.length>1000)throw periodError('Reason must contain 5-1000 characters.');
  const name=typeof input.body?.name==='string'?input.body.name.trim():'';
  let dates;
  if(input.action==='create'){
    if(!name||name.length>100)throw periodError('Period name must contain 1-100 characters.');
    if(!input.body.startDate||!input.body.endDate)throw periodError('Start and end dates are required.');
    dates=statementOptions({startDate:input.body.startDate,endDate:input.body.endDate});
  }else if(!Number.isInteger(input.body?.version)||input.body.version<1)throw periodError('The current period version is required.');
  const fingerprint=createHash('sha256').update(JSON.stringify({action:input.action,id:input.id||null,branch:input.branch,actor:input.actor,
    name:input.action==='create'?name:null,start:dates?.startDate,end:dates?.endDate,reason,version:input.body.version||null,acknowledged:input.body.acknowledgeWarnings===true})).digest('hex');
  return db.transaction(async tx=>{
    await tx.execute(sql`select accounting_period_lock(${input.org}::uuid)`);
    await tx.execute(sql`select set_config('app.period_actor_id',${input.actor},true)`);
    const previous=await tx.execute(sql`select fingerprint,result from accounting_period_requests where organization_id=${input.org}::uuid and request_key=${input.requestKey}::uuid`);
    if(previous.rows.length){if(previous.rows[0].fingerprint!==fingerprint)throw periodError('Request key was already used for different details.',409);return previous.rows[0].result;}
    let period:any;
    if(input.action==='create'){
      period=(await tx.execute(sql`insert into accounting_periods(organization_id,branch_id,name,start_date,end_date,last_reason,created_by)
        values(${input.org}::uuid,${input.branch}::uuid,${name},${dates!.startDate}::date,${dates!.endDate}::date,${reason},${input.actor}::uuid) returning *`)).rows[0];
    }else{
      const found=await tx.execute(sql`select * from accounting_periods where organization_id=${input.org}::uuid and id=${input.id}::uuid
        ${input.branch?sql`and branch_id=${input.branch}::uuid`:sql``} for update`);
      period=found.rows[0];if(!period)throw periodError('Period not found in this organization/branch.',404);
      if(period.version!==input.body.version)throw periodError('Period changed. Refresh before continuing.',409);
      const target={review:'REVIEWED',close:'CLOSED',reopen:'OPEN'}[input.action];
      if(input.action==='close'){
        const checklist=await periodChecklist(tx,input.org,period.branch_id,period.start_date.toISOString?.().slice(0,10)||String(period.start_date),period.end_date.toISOString?.().slice(0,10)||String(period.end_date));
        if((checklist.unreconciled.length||checklist.failedZatca||checklist.uncertainZatca||checklist.failedRecurring||checklist.draftJournals||checklist.legacyJournals)&&input.body.acknowledgeWarnings!==true)throw periodError('Review and explicitly acknowledge the close checklist warnings. They are advisory, not mandatory blockers.',409);
      }
      period=(await tx.execute(sql`update accounting_periods set status=${target},last_reason=${reason}
        where id=${input.id}::uuid and organization_id=${input.org}::uuid returning *`)).rows[0];
    }
    await tx.execute(sql`insert into accounting_period_requests(organization_id,request_key,fingerprint,result)
      values(${input.org}::uuid,${input.requestKey}::uuid,${fingerprint},${JSON.stringify(period)}::jsonb)`);
    return period;
  });
}
