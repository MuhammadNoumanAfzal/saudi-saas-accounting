import {sql} from 'drizzle-orm';
import {db} from '@workspace/db';
import {BankImportError} from './bankImportParser';
import {requireImportBank,importLock} from './bankStatementService';
import {assertBankPeriodOpen,bankDate,postExactBankJournal,type BankJournalLine} from './bankJournal';
export async function reverseBankAdjustment(org:string,bankId:string,branch:string|null,transactionId:string,originalId:string,reasonInput:unknown,dateInput:unknown,actor:string){
 const reason=typeof reasonInput==='string'?reasonInput.trim():'',date=bankDate(dateInput);
 if(reason.length<5||reason.length>1000)throw new BankImportError('Reversal reason must contain 5-1000 characters.');
 return db.transaction(async tx=>{
  await importLock(tx,org);const bank=await requireImportBank(tx,org,bankId,branch);
  const transactions=await tx.execute(sql`select * from bank_statement_transactions where id=${transactionId} and organization_id=${org} and bank_account_id=${bankId}
   ${branch?sql`and branch_id=${branch}`:sql``} for update`);
  const t=transactions.rows[0];if(!t)throw new BankImportError('Transaction not found in this scope.',404);
  const prior=await tx.execute(sql`select id,reason,reversal_date::text as date,reversal_journal_id from bank_adjustment_reversals where organization_id=${org} and transaction_id=${transactionId} and original_journal_id=${originalId}`);
  if(prior.rows.length){
   if(prior.rows[0].reason!==reason||prior.rows[0].date!==date)throw new BankImportError('This adjustment was already reversed with different details.',409);
   return {alreadyReversed:true,reversalId:prior.rows[0].id,reversalJournalId:prior.rows[0].reversal_journal_id};
  }
  if(t.status!=='ADJUSTED')throw new BankImportError('Only an adjusted transaction can be reversed.',409);
  const journals=await tx.execute(sql`select j.id,(j.entry_date at time zone 'Asia/Riyadh')::date::text as date,j.reference_number from journal_entries j
   join journal_entry_lines l on l.journal_entry_id=j.id and l.id=${t.matched_line_id} and l.account_id=${bank.account_id}
   where j.id=${originalId} and j.organization_id=${org} and j.branch_id is not distinct from ${t.branch_id}::uuid
    and j.source_document_type='BANK_ADJUSTMENT' and j.status='POSTED' and l.debit-l.credit=${t.amount}::numeric for update of j,l`);
  if(!journals.rows.length)throw new BankImportError('The current adjustment changed. Refresh before reversing.',409);
  const original=journals.rows[0];
  if(date<String(original.date))throw new BankImportError('Reversal date cannot precede the original posting date.');
  await assertBankPeriodOpen(tx,org,t.branch_id as string|null,String(original.date));
  await assertBankPeriodOpen(tx,org,t.branch_id as string|null,date);
  const lines=await tx.execute(sql`select account_id as "accountId",credit::text as debit,debit::text as credit,description,sort_order as "sortOrder",party_id as "partyId",statement_currency as currency
   from journal_entry_lines where journal_entry_id=${originalId} order by sort_order,id limit 1001 for update`);
  if(lines.rows.length>1000)throw new BankImportError('Adjustment exceeds the supported reversal line limit.',409);
  const reversal=await postExactBankJournal(tx,{org,branch:t.branch_id as string|null,type:'BANK_ADJUSTMENT_REVERSAL',source:originalId,date,
   reference:String(original.reference_number||originalId),description:'Reversal: '+reason,lines:lines.rows as BankJournalLine[]});
  const reversalRecord=await tx.execute(sql`insert into bank_adjustment_reversals(organization_id,branch_id,transaction_id,original_journal_id,reversal_journal_id,original_bank_line_id,reversal_date,reason,actor_id)
   values(${org},${t.branch_id},${transactionId},${originalId},${reversal.id},${t.matched_line_id},${date},${reason},${actor}) returning id,created_at`);
  // The original and opposite bank lines are reconciled as a zero-net offset pair, not against the statement.
  await tx.execute(sql`update journal_entry_lines set reconciled_at=now(),reconciled_by_user_id=${actor},reconciliation_note='Reversed bank adjustment offset pair'
   where id=${t.matched_line_id} or (journal_entry_id=${reversal.id} and account_id=${bank.account_id})`);
  await tx.execute(sql`update bank_statement_transactions set status='UNMATCHED',matched_line_id=null,matched_at=null,matched_by=null where id=${transactionId}`);
  const details={reversalId:reversalRecord.rows[0].id,originalJournalId:originalId,reversalJournalId:reversal.id,reason,date};
  await tx.execute(sql`insert into bank_statement_events(organization_id,transaction_id,action,line_id,actor_id,details)
   values(${org},${transactionId},'REVERSAL',${t.matched_line_id},${actor},${JSON.stringify(details)}::jsonb)`);
  return {alreadyReversed:false,...details};
 });
}
