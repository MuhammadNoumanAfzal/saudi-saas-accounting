import {sql} from 'drizzle-orm';
import {db} from '@workspace/db';
import {BankImportError} from './bankImportParser';
type Executor=Pick<typeof db,'execute'>;
export const bankDate=(value:unknown)=>{
 const date=String(value||'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw new BankImportError('Use a valid YYYY-MM-DD posting date.');
 return date;
};
export async function assertBankPeriodOpen(tx:Executor,org:string,branch:string|null,date:string){
 const locks=await tx.execute(sql`select id from bank_adjustment_period_locks where organization_id=${org}
  and (branch_id is null or branch_id=${branch}::uuid) and ${date}::date between start_date and end_date limit 1`);
 if(locks.rows.length)throw new BankImportError('The bank adjustment posting period is closed. No changes were saved.',409);
}
export type BankJournalLine={accountId:string;debit:string;credit:string;description?:string|null;sortOrder?:number;partyId?:string|null;currency?:string};
export async function postExactBankJournal(tx:Executor,input:{org:string;branch:string|null;type:string;source:string;date:string;reference:string;description:string;lines:BankJournalLine[]}){
 let debit=0n,credit=0n;
 const cents=(s:string)=>{if(!/^\d+\.\d{2}$/.test(s))throw new BankImportError('Invalid journal amount.');return BigInt(s.replace('.',''));};
 for(const l of input.lines){const d=cents(l.debit),c=cents(l.credit);if(d<0n||c<0n||(d>0n&&c>0n))throw new BankImportError('Invalid journal line.');debit+=d;credit+=c;}
 if(input.lines.length<2||debit===0n||debit!==credit||debit>999999999999999999n)throw new BankImportError('Adjustment journal must balance within supported precision.');
 const total=(debit/100n).toString()+'.'+(debit%100n).toString().padStart(2,'0');
 const accounts=await tx.execute(sql`select count(*)::int as count from accounts where organization_id=${input.org} and id in
   (select (value->>'accountId')::uuid from jsonb_array_elements(${JSON.stringify(input.lines)}::jsonb))`);
 // Ownership is checked without substituting or recreating missing accounts.
 if(Number(accounts.rows[0].count)!==new Set(input.lines.map(l=>l.accountId)).size)throw new BankImportError('Journal accounts do not belong to this organization.');
 const sequence=await tx.execute(sql`insert into accounting_sequence_counters(organization_id,last_sequence) values(${input.org},1)
  on conflict(organization_id) do update set last_sequence=accounting_sequence_counters.last_sequence+1 returning last_sequence`);
 const entry=await tx.execute(sql`insert into journal_entries(organization_id,branch_id,entry_number,entry_date,posting_date,reference_number,source_document_type,source_document_id,description,status,total_debit,total_credit)
  values(${input.org},${input.branch},${'JV-'+String(sequence.rows[0].last_sequence).padStart(5,'0')},${input.date+'T12:00:00+03:00'}::timestamptz,${input.date+'T12:00:00+03:00'}::timestamptz,
   ${input.reference.slice(0,100)},${input.type},${input.source},${input.description},'DRAFT',${total}::numeric,${total}::numeric) returning id`);
 const id=String(entry.rows[0].id);
 await tx.execute(sql`insert into journal_entry_lines(journal_entry_id,account_id,debit,credit,description,sort_order,party_id,statement_currency)
  select ${id}::uuid,r."accountId"::uuid,r.debit::numeric,r.credit::numeric,coalesce(r.description,${input.description}),coalesce(r."sortOrder",0),r."partyId"::uuid,coalesce(r.currency,'SAR')
  from jsonb_to_recordset(${JSON.stringify(input.lines)}::jsonb) r("accountId" text,debit text,credit text,description text,"sortOrder" int,"partyId" text,currency text)`);
 await tx.execute(sql`update journal_entries set status='POSTED' where id=${id}`);
 return {id};
}
