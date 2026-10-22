import { sql } from 'drizzle-orm';
import { db } from '@workspace/db';
import { BankImportError, mapBankRows, validateBankMapping, type MappedBankRow } from './bankImportParser';
import { randomUUID } from 'node:crypto';
import { assertBankPeriodOpen,postExactBankJournal } from './bankJournal';

type Executor=Pick<typeof db,'execute'>;
export type BankScope={id:string;account_id:string;account_code:string;branch_id:string|null;status:string;name:string;currency:string};
export async function requireImportBank(executor:Executor,organizationId:string,bankId:string,branchId:string|null) {
  const result=await executor.execute(sql`select b.id,b.account_id,b.account_code,b.branch_id,b.status,b.name,b.currency from bank_accounts b
    join accounts a on a.id=b.account_id and a.organization_id=b.organization_id and a.status='ACTIVE'
    where b.id=${bankId} and b.organization_id=${organizationId} and b.status='ACTIVE'
    ${branchId ? sql`and (b.branch_id=${branchId} or b.branch_id is null)` : sql``} limit 1`);
  if(!result.rows.length)throw new BankImportError('Active bank account not found in this organization/branch.',404);
  if(result.rows[0].currency!=='SAR')throw new BankImportError('Foreign-currency statement imports and matching are disabled until exchange-rate accounting is supported.',409);
  return result.rows[0] as BankScope;
}
export const importLock=(executor:Executor,org:string)=>executor.execute(sql`select pg_advisory_xact_lock(hashtext(${org}),1)`);
export async function requireBatch(executor:Executor,org:string,bankId:string,id:string,branch:string|null,lock=false) {
  const result=await executor.execute(sql`select * from bank_import_batches where id=${id} and organization_id=${org} and bank_account_id=${bankId}
    ${branch ? sql`and branch_id=${branch}` : sql``} ${lock ? sql`for update` : sql``}`);
  if(!result.rows.length)throw new BankImportError('Import batch not found in this scope.',404);
  return result.rows[0];
}
export async function mapImport(org:string,bankId:string,batchId:string,branch:string|null,input:unknown) {
  return db.transaction(async tx=>{
    await importLock(tx,org);await requireImportBank(tx,org,bankId,branch);
    const batch=await requireBatch(tx,org,bankId,batchId,branch,true);
    if(batch.status!=='PREVIEW')throw new BankImportError('Committed imports cannot be remapped.',409);
    const mapping=validateBankMapping(input,(batch.columns as string[]).length);
    const rows=mapBankRows(bankId,batch.raw_rows as string[][],mapping);
    const duplicates=await tx.execute(sql`select fingerprint from bank_statement_transactions where bank_account_id=${bankId}
      and fingerprint in (select value->>'fingerprint' from jsonb_array_elements(${JSON.stringify(rows)}::jsonb))`);
    const existing=new Set(duplicates.rows.map(row=>row.fingerprint));
    for(const row of rows)row.duplicate ||= existing.has(row.fingerprint);
    await tx.execute(sql`update bank_import_batches set mapping=${JSON.stringify(mapping)}::jsonb,mapped_rows=${JSON.stringify(rows)}::jsonb,revision=revision+1 where id=${batchId}`);
    return {valid:rows.filter(row=>!row.error && !row.duplicate).length,invalid:rows.filter(row=>row.error).length,duplicates:rows.filter(row=>row.duplicate).length};
  });
}
export async function commitImport(org:string,bankId:string,batchId:string,branch:string|null,revision:number) {
  return db.transaction(async tx=>{
    await importLock(tx,org);await requireImportBank(tx,org,bankId,branch);
    const batch=await requireBatch(tx,org,bankId,batchId,branch,true);
    if(batch.status==='COMMITTED')return {imported:Number(batch.imported_count),duplicates:Number(batch.duplicate_count),alreadyCommitted:true};
    if(Number(batch.revision)!==revision)throw new BankImportError('Preview changed. Refresh and review the latest mapping before confirming.',409);
    if(!batch.mapped_rows)throw new BankImportError('Map the columns and review the preview before importing.');
    const rows=batch.mapped_rows as MappedBankRow[];
    if(rows.some(row=>row.error))throw new BankImportError('Import contains invalid rows. Correct the source file and upload again; nothing was imported.',422);
    const saved=await tx.execute(sql`insert into bank_statement_transactions(organization_id,branch_id,bank_account_id,batch_id,row_number,transaction_date,description,reference,amount,fingerprint)
      select ${org}::uuid,${batch.branch_id}::uuid,${bankId}::uuid,${batchId}::uuid,r."rowNumber",r.date::date,r.description,r.reference,r.amount::numeric,r.fingerprint
      from jsonb_to_recordset(${JSON.stringify(rows.filter(row=>!row.duplicate))}::jsonb) as r("rowNumber" int,date text,description text,reference text,amount text,fingerprint text)
      on conflict(bank_account_id,fingerprint) do nothing returning id`);
    const imported=saved.rows.length,duplicates=rows.length-imported;
    await tx.execute(sql`update bank_import_batches set status='COMMITTED',committed_at=now(),imported_count=${imported},duplicate_count=${duplicates},raw_rows='[]'::jsonb where id=${batchId}`);
    return {imported,duplicates,alreadyCommitted:false};
  });
}
export function candidatesQuery(org:string,bank:BankScope,branch:string|null,transactionId:string,limit=25) {
  return sql`select l.id,j.entry_date as date,j.reference_number as reference,coalesce(l.description,j.description) as description,
    (l.debit-l.credit)::numeric(18,2)::text as amount,
    abs((j.entry_date at time zone 'Asia/Riyadh')::date-t.transaction_date) as "dateDistance",
    (upper(regexp_replace(trim(coalesce(j.reference_number,'')),'[[:space:]]+',' ','g'))=upper(regexp_replace(trim(t.reference),'[[:space:]]+',' ','g')) and trim(t.reference)<>'') as "referenceMatch"
    from bank_statement_transactions t join journal_entry_lines l on l.account_id=${bank.account_id}
    join journal_entries j on j.id=l.journal_entry_id and j.organization_id=t.organization_id
    where t.id=${transactionId} and t.organization_id=${org} and t.bank_account_id=${bank.id} and t.status='UNMATCHED'
    ${branch ? sql`and t.branch_id=${branch} and j.branch_id=${branch}` : sql`and j.branch_id is not distinct from t.branch_id`}
    and j.status='POSTED' and l.reconciled_at is null and l.debit-l.credit=t.amount
    and l.statement_currency='SAR' and j.source_document_type not in ('BANK_MATCH_FEE','BANK_MATCH_FEE_REVERSAL')
    and not exists(select 1 from bank_matching_allocations a where a.active and (a.transaction_id=t.id or a.line_id=l.id))
    and j.entry_date >= (t.transaction_date-3)::timestamp at time zone 'Asia/Riyadh'
    and j.entry_date < (t.transaction_date+4)::timestamp at time zone 'Asia/Riyadh'
    and not exists(select 1 from bank_statement_transactions linked where linked.matched_line_id=l.id)
    and not exists(select 1 from bank_adjustment_reversals r where r.original_journal_id=j.id or r.reversal_journal_id=j.id)
    order by "referenceMatch" desc,"dateDistance",l.id limit ${limit}`;
}
export async function matchBankTransaction(executor:Executor,org:string,bank:BankScope,branch:string|null,transactionId:string,lineId:string,actor:string,status='MATCHED') {
  const found=await executor.execute(sql`select t.id,l.id as line from bank_statement_transactions t
    join journal_entry_lines l on l.id=${lineId} and l.account_id=${bank.account_id} join journal_entries j on j.id=l.journal_entry_id
    where t.id=${transactionId} and t.organization_id=${org} and t.bank_account_id=${bank.id} and t.status='UNMATCHED'
      and j.organization_id=${org} and j.status='POSTED' and j.branch_id is not distinct from t.branch_id
      ${branch ? sql`and t.branch_id=${branch}` : sql``}
      and l.debit-l.credit=t.amount and l.reconciled_at is null
      and l.statement_currency='SAR' and j.source_document_type not in ('BANK_MATCH_FEE','BANK_MATCH_FEE_REVERSAL')
      and not exists(select 1 from bank_matching_allocations a where a.active and (a.transaction_id=t.id or a.line_id=l.id))
      and not exists(select 1 from bank_statement_transactions linked where linked.matched_line_id=l.id)
      and not exists(select 1 from bank_adjustment_reversals r where r.original_journal_id=j.id or r.reversal_journal_id=j.id) for update of t,l`);
  if(!found.rows.length)throw new BankImportError('Transaction/line is already matched, reconciled, outside this scope, or has a different signed amount.',409);
  await executor.execute(sql`update bank_statement_transactions set status=${status},matched_line_id=${lineId},matched_at=now(),matched_by=${actor} where id=${transactionId}`);
  await executor.execute(sql`update journal_entry_lines set reconciled_at=now(),reconciled_by_user_id=${actor},reconciliation_note='Bank statement match' where id=${lineId}`);
  await executor.execute(sql`insert into bank_statement_events(organization_id,transaction_id,action,line_id,actor_id) values(${org},${transactionId},${status},${lineId},${actor})`);
}
export async function autoMatchBank(org:string,bankId:string,branch:string|null,actor:string) {
  return db.transaction(async tx=>{
    await importLock(tx,org);const bank=await requireImportBank(tx,org,bankId,branch);
    const result=await tx.execute(sql`with eligible as (
      select t.id as transaction_id,l.id as line_id from bank_statement_transactions t
      join journal_entry_lines l on l.account_id=${bank.account_id} and l.debit-l.credit=t.amount
      join journal_entries j on j.id=l.journal_entry_id and j.organization_id=t.organization_id and j.status='POSTED'
      where t.organization_id=${org} and t.bank_account_id=${bankId} and t.status='UNMATCHED'
        ${branch ? sql`and t.branch_id=${branch}` : sql``} and j.branch_id is not distinct from t.branch_id
        and l.reconciled_at is null and not exists(select 1 from bank_statement_transactions linked where linked.matched_line_id=l.id)
        and l.statement_currency='SAR' and j.source_document_type not in ('BANK_MATCH_FEE','BANK_MATCH_FEE_REVERSAL')
        and not exists(select 1 from bank_matching_allocations a where a.active and (a.transaction_id=t.id or a.line_id=l.id))
        and not exists(select 1 from bank_adjustment_reversals r where r.original_journal_id=j.id or r.reversal_journal_id=j.id)
        and j.entry_date >= (t.transaction_date-3)::timestamp at time zone 'Asia/Riyadh' and j.entry_date < (t.transaction_date+4)::timestamp at time zone 'Asia/Riyadh'
        and ((trim(t.reference)<>'' and upper(regexp_replace(trim(t.reference),'[[:space:]]+',' ','g'))=upper(regexp_replace(trim(coalesce(j.reference_number,'')),'[[:space:]]+',' ','g')))
          or (trim(t.reference)='' and (j.entry_date at time zone 'Asia/Riyadh')::date=t.transaction_date))
    ), unique_matches as (select transaction_id,line_id from (
      select *,count(*) over(partition by transaction_id) as tc,count(*) over(partition by line_id) as lc from eligible
    ) p where tc=1 and lc=1 order by transaction_id limit 200), updated as (
      update bank_statement_transactions t set status='MATCHED',matched_line_id=u.line_id,matched_at=now(),matched_by=${actor}
      from unique_matches u where t.id=u.transaction_id returning t.id,t.matched_line_id
    ), reconciled as (
      update journal_entry_lines l set reconciled_at=now(),reconciled_by_user_id=${actor},reconciliation_note='Auto bank statement match'
      from updated u where l.id=u.matched_line_id returning l.id
    ), events as (
      insert into bank_statement_events(organization_id,transaction_id,action,line_id,actor_id)
      select ${org}::uuid,u.id,'AUTO_MATCH',u.matched_line_id,${actor} from updated u returning id
    ) select count(*)::int as matched from updated`);
    return {matched:Number(result.rows[0].matched)};
  });
}
export async function unmatchBankTransaction(org:string,bankId:string,branch:string|null,transactionId:string,actor:string) {
  return db.transaction(async tx=>{
    await importLock(tx,org);await requireImportBank(tx,org,bankId,branch);
    const rows=await tx.execute(sql`select * from bank_statement_transactions where id=${transactionId} and organization_id=${org} and bank_account_id=${bankId}
      ${branch ? sql`and branch_id=${branch}` : sql``} for update`);
    const t=rows.rows[0];if(!t)throw new BankImportError('Transaction not found.',404);
    if(t.status==='ADJUSTED')throw new BankImportError('Adjustment journals must be reversed through accounting; they cannot be detached and posted twice.',409);
    if(t.status==='UNMATCHED')return {unmatched:true};
    await tx.execute(sql`update journal_entry_lines set reconciled_at=null,reconciled_by_user_id=null,reconciliation_note=null where id=${t.matched_line_id}`);
    await tx.execute(sql`update bank_statement_transactions set status='UNMATCHED',matched_line_id=null,matched_at=null,matched_by=null where id=${transactionId}`);
    await tx.execute(sql`insert into bank_statement_events(organization_id,transaction_id,action,line_id,actor_id) values(${org},${transactionId},'UNMATCH',${t.matched_line_id},${actor})`);
    return {unmatched:true};
  });
}
export async function adjustBankTransaction(org:string,bankId:string,branch:string|null,transactionId:string,counterAccountId:string,actor:string,afterReversalId?:string) {
  return db.transaction(async tx=>{
    await importLock(tx,org);const bank=await requireImportBank(tx,org,bankId,branch);
    const rows=await tx.execute(sql`select *,transaction_date::text as bank_date from bank_statement_transactions where id=${transactionId} and organization_id=${org} and bank_account_id=${bankId}
      ${branch ? sql`and branch_id=${branch}` : sql``} for update`);
    const t=rows.rows[0];if(!t)throw new BankImportError('Transaction not found.',404);
    if(t.status==='ADJUSTED')return {adjusted:true,alreadyAdjusted:true};
    if(t.status!=='UNMATCHED')throw new BankImportError('Only unmatched transactions can create an adjustment.',409);
    const allocated=await tx.execute(sql`select id from bank_matching_allocations where transaction_id=${transactionId} and active limit 1`);
    if(allocated.rows.length)throw new BankImportError('This statement has reviewed allocations. Unmatch its groups before creating an adjustment.',409);
    const reversed=await tx.execute(sql`select id from bank_adjustment_reversals where transaction_id=${transactionId} and organization_id=${org} order by created_at desc,id desc limit 1`);
    const latest=reversed.rows[0]?.id;
    if((latest && latest!==afterReversalId)||(!latest && afterReversalId))throw new BankImportError('Review and acknowledge the latest reversal before posting a replacement adjustment.',409);
    await assertBankPeriodOpen(tx,org,t.branch_id as string|null,String(t.bank_date));
    const accounts=await tx.execute(sql`select code from accounts a where id=${counterAccountId} and organization_id=${org} and status='ACTIVE' and is_control_account=false
      and code not in ('10300','20100') and not exists(select 1 from bank_accounts b where b.account_id=a.id)`);
    if(!accounts.rows.length)throw new BankImportError('Select an active non-bank, non-control counter account in this organization. Invoice/bill settlements must use their payment flow.');
    const signed=String(t.amount),inflow=!signed.startsWith('-'),amount=signed.replace('-','');
    const entry=await postExactBankJournal(tx,{org,branch:t.branch_id as string|null,type:'BANK_ADJUSTMENT',source:latest?randomUUID():transactionId,
      reference:String(t.reference || `BANK-${transactionId}`),description:String(t.description || 'Bank statement adjustment'),date:String(t.bank_date),
      lines:[{accountId:bank.account_id,debit:inflow?amount:'0.00',credit:inflow?'0.00':amount},
        {accountId:counterAccountId,debit:inflow?'0.00':amount,credit:inflow?amount:'0.00'}]});
    const lines=await tx.execute(sql`select id from journal_entry_lines where journal_entry_id=${entry.id} and account_id=${bank.account_id}`);
    if(lines.rows.length!==1)throw new BankImportError('Adjustment bank line could not be identified.',409);
    await matchBankTransaction(tx,org,bank,branch,transactionId,String(lines.rows[0].id),actor,'ADJUSTED');
    return {adjusted:true,journalEntryId:entry.id};
  });
}
