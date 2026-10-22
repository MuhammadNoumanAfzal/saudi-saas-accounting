import {createHash} from 'node:crypto';
import {pool} from '@workspace/db';
import {isUuid} from './partyStatement';
import {loadPlanAccess} from './planAccess';
import {FREQUENCIES,occurrenceDate,recurringDate,recurringError,recurringTotals,riyadhToday,type Frequency} from './recurringCalendar';

export const recurringRoles=['owner','admin','accountant','sales'];
const acquireClient=()=>pool.connect();
type PoolClient=Awaited<ReturnType<typeof acquireClient>>;
export async function recurringTransaction<T>(fn:(c:PoolClient)=>Promise<T>):Promise<T> {
 const c=await pool.connect();try{await c.query('BEGIN');const result=await fn(c);await c.query('COMMIT');return result;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
export async function requireRecurringCustomer(c:Pick<PoolClient,'query'>,org:string,branch:string|null,customer:string) {
 const result=await c.query(`select p.* from business_parties p where p.id=$1 and p.organization_id=$2 and p.branch_id is not distinct from $3::uuid
  and lower(p.status)='active' and exists(select 1 from party_roles r where r.party_id=p.id and r.organization_id=p.organization_id and lower(r.role)='customer')
  and ($3::uuid is null or exists(select 1 from organization_branches b where b.id=$3 and b.organization_id=$2 and b.status='ACTIVE'))`,[customer,org,branch]);
 if(!result.rows.length)throw recurringError('Select an active customer in the current organization and branch.',404);return result.rows[0];
}
export async function createRecurringSchedule(org:string,branch:string|null,actor:string,input:any) {
 if(input.autoSubmitZatca||input.autoEmail||input.generateStatus&&input.generateStatus!=='DRAFT')throw recurringError('This phase generates drafts only; automatic ZATCA submission and email are not supported.');
 if(typeof input.title!=='string'||!input.title.trim()||input.title.length>150)throw recurringError('Schedule name is required (maximum 150 characters).');
 if(!FREQUENCIES.includes(input.frequency))throw recurringError('Choose a supported frequency.');
 const start=recurringDate(input.startDate),end=input.endDate?recurringDate(input.endDate):null;
 if(end&&end<start)throw recurringError('End date cannot precede the start date.');
 const dueDays=input.dueDays??30;if(!Number.isInteger(dueDays)||dueDays<0||dueDays>365)throw recurringError('Payment terms must be 0-365 days.');
 const hash=createHash('sha256').update(JSON.stringify({branch,input})).digest('hex');
 return recurringTransaction(async c=>{
  await c.query('select pg_advisory_xact_lock(hashtextextended($1,0))',['recurring-create:'+org+':'+input.creationKey]);
  const prior=await c.query('select id,creation_hash from recurring_invoice_schedules where organization_id=$1 and creation_key=$2',[org,input.creationKey]);
  if(prior.rows.length){if(prior.rows[0].creation_hash!==hash)throw recurringError('Creation key was already used with different schedule details.',409);return {id:prior.rows[0].id,alreadyCreated:true};}
  let template=input.template;
  if(input.sourceInvoiceId){
   const source=await c.query(`select i.customer_id,i.currency,i.invoice_type,i.notes,i.terms from invoices i where i.id=$1 and i.organization_id=$2
    and i.branch_id is not distinct from $3::uuid and i.invoice_type in ('STANDARD','SIMPLIFIED') and i.status<>'CANCELLED' for share`,[input.sourceInvoiceId,org,branch]);
   if(!source.rows.length)throw recurringError('Select a standard or simplified invoice in this branch.',404);
   const lines=await c.query('select description,description_ar as "descriptionAr",quantity,unit_price as "unitPrice",discount_amount as "discountAmount",tax_category as "taxCategory" from invoice_items where invoice_id=$1 order by sort_order,id limit 201 for share',[input.sourceInvoiceId]);
   const s=source.rows[0];template={customerId:s.customer_id,currency:s.currency,invoiceType:s.invoice_type,notes:s.notes,terms:s.terms,items:lines.rows};
  }
  if(!template||!isUuid(String(template.customerId)))throw recurringError('Provide a customer and invoice template.');
  if(!/^[A-Z]{3}$/.test(template.currency||'SAR')||!['STANDARD','SIMPLIFIED'].includes(template.invoiceType||'STANDARD'))throw recurringError('Use a three-letter currency and standard/simplified invoice type.');
  await requireRecurringCustomer(c,org,branch,template.customerId);
  const totals=recurringTotals(template.items);
  const normalized={customerId:template.customerId,currency:template.currency||'SAR',invoiceType:template.invoiceType||'STANDARD',dueDays,
   notes:typeof template.notes==='string'?template.notes.slice(0,5000):null,terms:typeof template.terms==='string'?template.terms.slice(0,5000):null,...totals};
  const created=await c.query(`insert into recurring_invoice_schedules(organization_id,branch_id,customer_id,created_by,title,frequency,start_date,end_date,next_run,template,creation_key,creation_hash)
   values($1,$2,$3,$4,$5,$6,$7,$8,$7,$9,$10,$11) returning id`,[org,branch,template.customerId,actor,input.title.trim(),input.frequency,start,end,JSON.stringify(normalized),input.creationKey,hash]);
  await c.query("insert into recurring_invoice_events(schedule_id,organization_id,actor_id,action) values($1,$2,$3,'CREATED')",[created.rows[0].id,org,actor]);
  return {id:created.rows[0].id,alreadyCreated:false};
 });
}
export async function changeRecurringState(org:string,branch:string|null,actor:string,id:string,action:string) {
 if(!['pause','resume','cancel'].includes(action))throw recurringError('Choose pause, resume or cancel.');
 return recurringTransaction(async c=>{
  const result=await c.query('select * from recurring_invoice_schedules where id=$1 and organization_id=$2 and branch_id is not distinct from $3::uuid for update',[id,org,branch]);
  const s=result.rows[0];if(!s)throw recurringError('Schedule not found in this branch.',404);
  const target={pause:'PAUSED',resume:'ACTIVE',cancel:'CANCELLED'}[action];
  if(s.status===target)return {status:target,alreadyApplied:true};
  if(['CANCELLED','COMPLETED'].includes(s.status))throw recurringError('Cancelled/completed schedules cannot restart. Create a new schedule.',409);
  if(action==='resume')await requireRecurringCustomer(c,org,branch,s.customer_id);
  await c.query('update recurring_invoice_schedules set status=$2,retry_at=null,updated_at=now() where id=$1',[id,target]);
  await c.query('insert into recurring_invoice_events(schedule_id,organization_id,actor_id,action) values($1,$2,$3,$4)',[id,org,actor,action.toUpperCase()]);
  return {status:target,alreadyApplied:false};
 });
}

export async function processRecurringJob(c:PoolClient,today=riyadhToday()):Promise<boolean> {
 // The claim, draft, run key and next-run advancement commit together. A crash releases the row lock.
 const claim=await c.query(`select *,start_date::text as start,end_date::text as end,next_run::text as due from recurring_invoice_schedules
  where status='ACTIVE' and next_run<=$1::date and (retry_at is null or retry_at<=now()) order by updated_at,id limit 1 for update skip locked`,[today]);
 const s=claim.rows[0];if(!s)return false;
 await c.query('SAVEPOINT recurring_post');
 try{
  const access=await loadPlanAccess(s.organization_id,c);
  if(!access.active||!access.features.includes('recurring_invoices')||!access.modules.includes('sales'))throw recurringError('Recurring invoices are locked by the current plan or sales module.');
  const member=await c.query(`select 1 from organization_memberships where organization_id=$1 and user_id=$2 and status='ACTIVE'
   and role in ('owner','admin','accountant','sales') and (role in ('owner','admin') or branch_id is null or branch_id=$3::text)`,[s.organization_id,s.created_by,s.branch_id]);
  if(!member.rows.length)throw recurringError('Schedule creator no longer has permission for this branch.');
  const customer=await requireRecurringCustomer(c,s.organization_id,s.branch_id,s.customer_id);
  const existing=await c.query("select invoice_id from recurring_invoice_runs where schedule_id=$1 and scheduled_date=$2 and status='SUCCEEDED'",[s.id,s.due]);
  if(!existing.rows.length){
   const t=s.template,totals=recurringTotals(t.items);
   const sequence=await c.query(`insert into invoice_sequence_counters(organization_id,last_sequence) values($1,1)
    on conflict(organization_id) do update set last_sequence=invoice_sequence_counters.last_sequence+1 returning last_sequence`,[s.organization_id]);
   const due=occurrenceDate(s.due,'DAILY',t.dueDays);
   const invoice=await c.query(`insert into invoices(organization_id,branch_id,invoice_number,invoice_type,customer_id,customer_name,customer_vat_number,issue_date,due_date,currency,subtotal,discount_amount,tax_amount,total_amount,status,notes,terms)
    values($1,$2,$3,$4,$5,$6,$7,$8::timestamptz,$9::timestamptz,$10,$11,$12,$13,$14,'DRAFT',$15,$16) returning id`,
    [s.organization_id,s.branch_id,'INV-'+String(sequence.rows[0].last_sequence).padStart(5,'0'),t.invoiceType,s.customer_id,customer.business_name_english||customer.legal_name_english||customer.display_name,customer.vat_number,
     s.due+'T00:00:00+03:00',due+'T00:00:00+03:00',t.currency,totals.subtotal,totals.discountAmount,totals.taxAmount,totals.totalAmount,t.notes,t.terms]);
   await c.query(`insert into invoice_items(invoice_id,description,description_ar,quantity,unit_price,discount_amount,tax_category,tax_rate,tax_amount,line_total,sort_order)
    select $1::uuid,r.description,r."descriptionAr",r.quantity::numeric,r."unitPrice"::numeric,r."discountAmount"::numeric,r."taxCategory",r."taxRate"::numeric,r."taxAmount"::numeric,r."lineTotal"::numeric,r."sortOrder"
    from jsonb_to_recordset($2::jsonb) r(description text,"descriptionAr" text,quantity text,"unitPrice" text,"discountAmount" text,"taxCategory" text,"taxRate" text,"taxAmount" text,"lineTotal" text,"sortOrder" int)`,[invoice.rows[0].id,JSON.stringify(totals.items)]);
   await c.query(`insert into recurring_invoice_runs(schedule_id,organization_id,scheduled_date,status,invoice_id) values($1,$2,$3,'SUCCEEDED',$4)
    on conflict(schedule_id,scheduled_date) do update set status='SUCCEEDED',invoice_id=excluded.invoice_id,attempts=recurring_invoice_runs.attempts+1,error_message=null,executed_at=now()`,[s.id,s.organization_id,s.due,invoice.rows[0].id]);
  }
  const index=s.occurrence_index+1,next=occurrenceDate(s.start,s.frequency as Frequency,index),complete=next>'2099-12-31'||s.end&&next>s.end;
  await c.query("update recurring_invoice_schedules set occurrence_index=$2,next_run=$3,status=$4,retry_at=null,updated_at=now() where id=$1",[s.id,index,complete?null:next,complete?'COMPLETED':'ACTIVE']);
  await c.query('RELEASE SAVEPOINT recurring_post');
 }catch(error){
  await c.query('ROLLBACK TO SAVEPOINT recurring_post');await c.query('RELEASE SAVEPOINT recurring_post');
  const message=(error as any)?.statusCode?(error as Error).message:'Draft generation failed. Contact support with this schedule/run ID.';
  await c.query(`insert into recurring_invoice_runs(schedule_id,organization_id,scheduled_date,status,error_message) values($1,$2,$3,'FAILED',$4)
   on conflict(schedule_id,scheduled_date) do update set attempts=recurring_invoice_runs.attempts+1,error_message=excluded.error_message,executed_at=now()
   where recurring_invoice_runs.status='FAILED'`,[s.id,s.organization_id,s.due,message.slice(0,500)]);
  await c.query(`update recurring_invoice_schedules set retry_at=now()+make_interval(secs=>least(3600,30*power(2,least(7,(select attempts from recurring_invoice_runs where schedule_id=$1 and scheduled_date=$2))))::int),updated_at=now() where id=$1`,[s.id,s.due]);
 }
 return true;
}
