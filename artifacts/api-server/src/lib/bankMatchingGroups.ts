import {sql} from 'drizzle-orm';
import {db} from '@workspace/db';
import {createHash,randomUUID} from 'node:crypto';
import {BankImportError} from './bankImportParser';
import {importLock,requireImportBank} from './bankStatementService';
import {bankDate,assertBankPeriodOpen,postExactBankJournal,type BankJournalLine} from './bankJournal';
import {matchingInput,matchingCents,matchingText} from './bankMatchingAmounts';
type Executor=Pick<typeof db,'execute'>;
export async function matchingFeeTaxTotals(org:string,branch:string|null,start:Date,end:Date){
 const rows=await db.execute(sql`select coalesce(sum((case when j.source_document_type='BANK_MATCH_FEE' then 1 else -1 end)*(g.fee_details->>'net')::numeric),0)::text as net,
  coalesce(sum((case when j.source_document_type='BANK_MATCH_FEE' then 1 else -1 end)*(g.fee_details->>'vat')::numeric),0)::text as vat
  from journal_entries j join bank_matching_groups g on g.id=j.source_document_id and g.organization_id=j.organization_id
  where j.organization_id=${org} and j.branch_id is not distinct from ${branch}::uuid and j.status='POSTED'
  and j.source_document_type in ('BANK_MATCH_FEE','BANK_MATCH_FEE_REVERSAL') and (g.fee_details->>'vat')::numeric>0
  and j.entry_date>=${start.toISOString()}::timestamptz and j.entry_date<=${end.toISOString()}::timestamptz`);
 return {net:matchingCents(rows.rows[0].net),vat:matchingCents(rows.rows[0].vat)};
}
export const allocatedStatement=sql`coalesce((select sum(a.amount) from bank_matching_allocations a where a.transaction_id=t.id and a.active),0)`;
export const allocatedLine=sql`coalesce((select sum(a.amount) from bank_matching_allocations a where a.line_id=l.id and a.active),0)`;
export async function matchingItems(org:string,bankId:string,branch:string|null,side:string,page:number,size:number,search:string){
 const bank=await requireImportBank(db,org,bankId,branch);
 if(side!=='statements'&&side!=='lines')throw new BankImportError('Select statements or lines.');
 const term='%'+search.slice(0,100)+'%';
 if(side==='statements'){
  const scope=sql`t.organization_id=${org} and t.bank_account_id=${bankId} and t.branch_id is not distinct from ${branch}::uuid and t.status='UNMATCHED'
   and abs(${allocatedStatement})<abs(t.amount) and (t.reference ilike ${term} or t.description ilike ${term})`;
  return {items:(await db.execute(sql`select t.id,t.transaction_date as date,t.reference,t.description,t.amount::text,(${allocatedStatement})::text as allocated,
   (t.amount-${allocatedStatement})::text as remaining from bank_statement_transactions t where ${scope} order by t.transaction_date desc,t.id limit ${size} offset ${(page-1)*size}`)).rows,
   total:(await db.execute(sql`select count(*)::int as total from bank_statement_transactions t where ${scope}`)).rows[0].total};
 }
 const scope=sql`j.organization_id=${org} and j.branch_id is not distinct from ${branch}::uuid and j.status='POSTED' and l.account_id=${bank.account_id}
  and l.statement_currency='SAR' and l.reconciled_at is null and abs(${allocatedLine})<abs(l.debit-l.credit)
  and j.source_document_type not in ('BANK_MATCH_FEE','BANK_MATCH_FEE_REVERSAL')
  and not exists(select 1 from bank_statement_transactions where matched_line_id=l.id)
  and not exists(select 1 from bank_adjustment_reversals r where r.original_journal_id=j.id or r.reversal_journal_id=j.id)
  and (coalesce(j.reference_number,'') ilike ${term} or coalesce(l.description,'') ilike ${term})`;
 return {items:(await db.execute(sql`select l.id,j.entry_date as date,j.reference_number as reference,l.description,(l.debit-l.credit)::text as amount,
  (${allocatedLine})::text as allocated,(l.debit-l.credit-${allocatedLine})::text as remaining from journal_entry_lines l join journal_entries j on j.id=l.journal_entry_id
  where ${scope} order by j.entry_date desc,l.id limit ${size} offset ${(page-1)*size}`)).rows,
  total:(await db.execute(sql`select count(*)::int as total from journal_entry_lines l join journal_entries j on j.id=l.journal_entry_id where ${scope}`)).rows[0].total};
}
async function refreshLines(tx:Executor,ids:string[],actor:string){
 if(!ids.length)return;
 await tx.execute(sql`update journal_entry_lines l set
  reconciled_at=case when abs(${allocatedLine})=abs(l.debit-l.credit) then now() else null end,
  reconciled_by_user_id=case when abs(${allocatedLine})=abs(l.debit-l.credit) then ${actor} else null end,
  reconciliation_note=case when abs(${allocatedLine})=abs(l.debit-l.credit) then 'Reviewed matching allocations' else null end
  where l.id in(select value::uuid from jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))`);
}
export async function createMatchingGroup(org:string,bankId:string,branch:string|null,actor:string,body:unknown){
 const input=matchingInput(body),hash=createHash('sha256').update(JSON.stringify({...input,requestKey:undefined})).digest('hex');
 return db.transaction(async tx=>{
  await importLock(tx,org);const bank=await requireImportBank(tx,org,bankId,branch);
  const prior=await tx.execute(sql`select id,request_hash,bank_account_id,branch_id from bank_matching_groups where organization_id=${org} and request_key=${input.requestKey}`);
  if(prior.rows.length){const row=prior.rows[0];if(row.request_hash!==hash||row.bank_account_id!==bankId||row.branch_id!==branch)throw new BankImportError('This request key was already used with different matching details.',409);return {id:row.id,alreadyCreated:true};}
  for(const [side,rows] of [['statements',input.statements],['lines',input.lines]] as const){
   const ids=JSON.stringify(rows.map(row=>row.id));
   const found=side==='statements'?await tx.execute(sql`select t.id,t.amount::text,(${allocatedStatement})::text as allocated from bank_statement_transactions t
    where t.id in(select value::uuid from jsonb_array_elements_text(${ids}::jsonb)) and t.organization_id=${org} and t.bank_account_id=${bankId}
    and t.branch_id is not distinct from ${branch}::uuid and t.status='UNMATCHED' for update of t`):await tx.execute(sql`select l.id,(l.debit-l.credit)::text as amount,(${allocatedLine})::text as allocated
    from journal_entry_lines l join journal_entries j on j.id=l.journal_entry_id where l.id in(select value::uuid from jsonb_array_elements_text(${ids}::jsonb))
    and j.organization_id=${org} and j.branch_id is not distinct from ${branch}::uuid and j.status='POSTED' and l.account_id=${bank.account_id}
    and l.statement_currency='SAR' and l.reconciled_at is null and j.source_document_type not in ('BANK_MATCH_FEE','BANK_MATCH_FEE_REVERSAL')
    and not exists(select 1 from bank_statement_transactions where matched_line_id=l.id)
    and not exists(select 1 from bank_adjustment_reversals r where r.original_journal_id=j.id or r.reversal_journal_id=j.id) for update of l`);
   if(found.rows.length!==rows.length)throw new BankImportError('Selected movements changed or are outside this organization/branch. Refresh and review.',409);
   const indexed=new Map(found.rows.map(row=>[String(row.id),row]));
   for(const allocation of rows){const row=indexed.get(allocation.id)!,available=matchingCents(row.amount)-matchingCents(row.allocated),amount=matchingCents(allocation.amount);
    if(available===0n||amount>0n!==available>0n||(amount<0n?-amount:amount)>(available<0n?-available:available))throw new BankImportError('Allocation exceeds the remaining movement amount.',409);
    if(input.fee&&amount!==available)throw new BankImportError('Fee matching requires full remaining allocations on both sides; partial fee matching is not supported.');
   }
  }
  const groupId=randomUUID();let feeJournal:string|null=null;const lineAllocations=[...input.lines];
  if(input.fee){const fee=input.fee,date=bankDate(fee.date),net=matchingCents(fee.net),vat=matchingCents(fee.vat),total=matchingText(net+vat);
   await assertBankPeriodOpen(tx,org,branch,date);
   const accounts=await tx.execute(sql`select id,code,type,is_control_account from accounts where organization_id=${org} and status='ACTIVE' and (id=${fee.expenseAccountId}::uuid or id=${fee.vatAccountId}::uuid)
    and not exists(select 1 from bank_accounts b where b.account_id=accounts.id)`);
   const expense=accounts.rows.find(row=>row.id===fee.expenseAccountId),tax=accounts.rows.find(row=>row.id===fee.vatAccountId);
   if(!expense||expense.type!=='EXPENSE'||expense.is_control_account||vat>0n&&(!tax||tax.code!=='10400'))throw new BankImportError('Select a non-control expense account and the Input VAT Recoverable account (10400).');
   const lines:BankJournalLine[]=[{accountId:bank.account_id,debit:'0.00',credit:total},{accountId:fee.expenseAccountId,debit:fee.net,credit:'0.00'}];
   if(vat>0n)lines.push({accountId:fee.vatAccountId!,debit:fee.vat,credit:'0.00'});
   feeJournal=(await postExactBankJournal(tx,{org,branch,type:'BANK_MATCH_FEE',source:groupId,date,reference:fee.taxInvoiceReference||groupId,description:'Reviewed bank fee: '+input.reason,lines})).id;
   const feeLine=await tx.execute(sql`select id from journal_entry_lines where journal_entry_id=${feeJournal} and account_id=${bank.account_id}`);
   lineAllocations.push({id:String(feeLine.rows[0].id),amount:matchingText(-net-vat)});
  }
  await tx.execute(sql`insert into bank_matching_groups(id,organization_id,bank_account_id,branch_id,request_key,request_hash,reason,actor_id,fee_journal_id,fee_details)
   values(${groupId},${org},${bankId},${branch},${input.requestKey},${hash},${input.reason},${actor},${feeJournal},${JSON.stringify(input.fee)}::jsonb)`);
  const allocations=[...input.statements.map(row=>({transactionId:row.id,lineId:null,amount:row.amount})),...lineAllocations.map(row=>({transactionId:null,lineId:row.id,amount:row.amount}))];
  await tx.execute(sql`insert into bank_matching_allocations(group_id,transaction_id,line_id,amount)
   select ${groupId}::uuid,r."transactionId"::uuid,r."lineId"::uuid,r.amount::numeric from jsonb_to_recordset(${JSON.stringify(allocations)}::jsonb) r("transactionId" text,"lineId" text,amount text)`);
  await refreshLines(tx,lineAllocations.map(row=>row.id),actor);
  await tx.execute(sql`insert into bank_statement_events(organization_id,transaction_id,action,actor_id,details)
   select ${org}::uuid,a.transaction_id,'GROUP_MATCH',${actor},${JSON.stringify({groupId,reason:input.reason,feeJournalId:feeJournal})}::jsonb from bank_matching_allocations a where a.group_id=${groupId} and a.transaction_id is not null`);
  return {id:groupId,feeJournalId:feeJournal,alreadyCreated:false};
 });
}
export async function unmatchMatchingGroup(org:string,bankId:string,branch:string|null,actor:string,id:string,reasonInput:unknown,dateInput:unknown){
 const reason=typeof reasonInput==='string'?reasonInput.trim():'';
 if(reason.length<5||reason.length>1000)throw new BankImportError('Unmatch reason must contain 5-1000 characters.');
 return db.transaction(async tx=>{
  await importLock(tx,org);const bank=await requireImportBank(tx,org,bankId,branch);
  const rows=await tx.execute(sql`select * from bank_matching_groups where id=${id} and organization_id=${org} and bank_account_id=${bankId} and branch_id is not distinct from ${branch}::uuid for update`);
  const group=rows.rows[0];if(!group)throw new BankImportError('Matching group not found in this scope.',404);
  if(group.reversed_at){if(group.reversal_reason!==reason||group.fee_journal_id&&group.reversal_date!==String(dateInput))throw new BankImportError('This group was already unmatched with different details.',409);return {id,alreadyUnmatched:true};}
  const allocations=await tx.execute(sql`select * from bank_matching_allocations where group_id=${id} order by id for update`);
  let reversalId:string|null=null,date:string|null=null,feeLineId:string|null=null;
  if(group.fee_journal_id){date=bankDate(dateInput);
   const journals=await tx.execute(sql`select (entry_date at time zone 'Asia/Riyadh')::date::text as date from journal_entries where id=${group.fee_journal_id} and organization_id=${org} and status='POSTED' for update`);
   if(!journals.rows.length||date<String(journals.rows[0].date))throw new BankImportError('Fee reversal date must not precede the original posting.');
   await assertBankPeriodOpen(tx,org,branch,String(journals.rows[0].date));await assertBankPeriodOpen(tx,org,branch,date);
   const lines=await tx.execute(sql`select account_id as "accountId",credit::text as debit,debit::text as credit,statement_currency as currency from journal_entry_lines where journal_entry_id=${group.fee_journal_id} order by id for update`);
   const bankLine=await tx.execute(sql`select id from journal_entry_lines where journal_entry_id=${group.fee_journal_id} and account_id=${bank.account_id}`);feeLineId=String(bankLine.rows[0].id);
   reversalId=(await postExactBankJournal(tx,{org,branch,type:'BANK_MATCH_FEE_REVERSAL',source:id,date,reference:id,description:'Matching fee reversal: '+reason,lines:lines.rows as BankJournalLine[]})).id;
  }
  await tx.execute(sql`update bank_matching_groups set reversed_at=now(),reversed_by=${actor},reversal_reason=${reason},reversal_date=${date},reversal_journal_id=${reversalId} where id=${id}`);
  await tx.execute(sql`update bank_matching_allocations set active=false where group_id=${id}`);
  await refreshLines(tx,allocations.rows.filter(row=>row.line_id&&row.line_id!==feeLineId).map(row=>String(row.line_id)),actor);
  if(reversalId)await tx.execute(sql`update journal_entry_lines set reconciled_at=now(),reconciled_by_user_id=${actor},reconciliation_note='Reversed matching fee offset pair'
   where account_id=${bank.account_id} and journal_entry_id in(${group.fee_journal_id}::uuid,${reversalId}::uuid)`);
  await tx.execute(sql`insert into bank_statement_events(organization_id,transaction_id,action,actor_id,details)
   select ${org}::uuid,a.transaction_id,'GROUP_UNMATCH',${actor},${JSON.stringify({groupId:id,reason,reversalJournalId:reversalId})}::jsonb from bank_matching_allocations a where a.group_id=${id} and a.transaction_id is not null`);
  return {id,alreadyUnmatched:false,reversalJournalId:reversalId};
 });
}
