import {db,journalEntriesTable,journalEntryLinesTable,auditLogsTable} from '@workspace/db';
import {sql,eq} from 'drizzle-orm';
import {isUuid,statementOptions} from './partyStatement';
import {approvalError,requiredApproval,setApprovalActor} from './documentApprovals';
import {normalizeManualLines,manualJournalTotal} from './manualJournalValidation';

export async function reverseManualJournal(org:string,branch:string|null,id:string,actor:string,input:any) {
 if(!isUuid(id))throw approvalError('A valid journal id is required.');
 const reason=String(input?.reason||'').trim();
 if(reason.length<5||reason.length>1000)throw approvalError('A reversal reason of 5-1000 characters is required.');
 if(!input?.entryDate)throw approvalError('Reversal date is required.');
 const day=statementOptions({startDate:input.entryDate,endDate:input.entryDate}).startDate;
 return db.transaction(async tx=>{
  await tx.execute(sql`select accounting_period_lock(${org}::uuid)`);
  await setApprovalActor(tx,actor);
  const original=(await tx.execute(sql`select * from journal_entries where id=${id}::uuid and organization_id=${org}::uuid
   and branch_id is not distinct from ${branch}::uuid and source_document_type='MANUAL_JOURNAL' and status='POSTED' for update`)).rows[0];
  if(!original)throw approvalError('Only a posted manual journal in this organization/branch can be reversed.',404);
  const prior=await tx.execute(sql`select id from journal_entries where organization_id=${org}::uuid and source_document_type='MANUAL_JOURNAL_REVERSAL' and source_document_id=${id}::uuid`);
  if(prior.rows.length)throw approvalError('This journal already has a linked reversal voucher.',409);
  const source=await tx.execute(sql`select account_id as "accountId",party_id as "partyId",statement_currency as "statementCurrency",description,credit as debit,debit as credit,sort_order from journal_entry_lines where journal_entry_id=${id}::uuid order by sort_order,id`);
  const lines=normalizeManualLines(source.rows);
  const seq=await tx.execute(sql`insert into accounting_sequence_counters(organization_id,last_sequence) values(${org}::uuid,1) on conflict(organization_id) do update set last_sequence=accounting_sequence_counters.last_sequence+1 returning last_sequence`);
  const total=manualJournalTotal(lines,'debit');
  const policy=await requiredApproval(tx,org,branch,'JOURNAL',lines[0].statementCurrency,total);
  const [entry]=await tx.insert(journalEntriesTable).values({organizationId:org,branchId:branch,entryNumber:`JV-${String(seq.rows[0].last_sequence).padStart(5,'0')}`,
   entryDate:new Date(day+'T00:00:00Z'),postingDate:new Date(day+'T00:00:00Z'),sourceDocumentType:'MANUAL_JOURNAL_REVERSAL',sourceDocumentId:id,
   referenceNumber:String(original.entry_number),description:`Reversal of ${original.entry_number}: ${reason}`,status:'DRAFT',createdByUserId:actor,
   totalDebit:total,totalCredit:manualJournalTotal(lines,'credit')}).returning();
  const saved=await tx.insert(journalEntryLinesTable).values(lines.map((line,index)=>({...line,journalEntryId:entry.id,sortOrder:Number(source.rows[index].sort_order)}))).returning();
  if(!policy){await tx.update(journalEntriesTable).set({status:'POSTED'}).where(eq(journalEntriesTable.id,entry.id));entry.status='POSTED';}
  await tx.insert(auditLogsTable).values({organizationId:org,userId:actor,action:'journal_entry.reversed',entityType:'journal_entry',entityId:id,newValues:{reversalId:entry.id,reason,status:entry.status}});
  return {...entry,entryDate:entry.entryDate.toISOString(),postingDate:entry.postingDate.toISOString(),createdAt:entry.createdAt.toISOString(),updatedAt:entry.updatedAt.toISOString(),lines:saved};
 });
}
