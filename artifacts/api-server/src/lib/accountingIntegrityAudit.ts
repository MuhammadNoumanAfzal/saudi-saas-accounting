import {sql} from 'drizzle-orm';
import {db} from '@workspace/db';

export async function journalIntegrityAudit(org:string,branch:string|null,page:number,pageSize:number) {
 const result=await db.execute(sql`with page as (
  select * from journal_entries where organization_id=${org}::uuid and status='POSTED'
   ${branch?sql`and branch_id=${branch}::uuid`:sql``}
   order by entry_date,id limit ${pageSize+1} offset ${(page-1)*pageSize}
 )
 select j.id,j.entry_number,j.source_document_type,j.source_document_id,j.entry_date,j.total_debit,j.total_credit,
  l.debit::text actual_debit,l.credit::text actual_credit,
  case when l.lines<2 or l.invalid>0 or l.debit<>l.credit or l.debit<>j.total_debit or l.credit<>j.total_credit then 'INVALID_JOURNAL'
   when l.foreign_parties>0 then 'FOREIGN_PARTY' when l.unattributed>0 then 'UNATTRIBUTED_PARTY'
   when j.source_document_type='INVOICE' and not exists(select 1 from invoices where id=j.source_document_id and organization_id=j.organization_id) then 'ORPHAN_SOURCE'
   when j.source_document_type='PURCHASE_BILL' and not exists(select 1 from purchase_bills where id=j.source_document_id and organization_id=j.organization_id) then 'ORPHAN_SOURCE'
   when j.source_document_type='EXPENSE' and not exists(select 1 from expenses where id=j.source_document_id and organization_id=j.organization_id) then 'ORPHAN_SOURCE'
   else null end issue
 from page j left join lateral(
  select coalesce(sum(l.debit),0) debit,coalesce(sum(l.credit),0) credit,count(*) lines,
   count(*) filter(where a.id is null or a.organization_id<>j.organization_id or l.debit<0 or l.credit<0 or (l.debit>0)=(l.credit>0)) invalid,
   count(*) filter(where l.party_id is not null and (p.id is null or p.organization_id<>j.organization_id or p.branch_id is not null and p.branch_id is distinct from j.branch_id)) foreign_parties,
   count(*) filter(where a.code in ('10300','20100') and l.party_id is null) unattributed
  from journal_entry_lines l left join accounts a on a.id=l.account_id left join business_parties p on p.id=l.party_id where l.journal_entry_id=j.id
 ) l on true order by j.entry_date,j.id`);
 return {items:result.rows.slice(0,pageSize),page,pageSize,hasMore:result.rows.length>pageSize,readOnly:true};
}

export async function accountingIntegrityAudit(org:string,branch:string|null,page:number,pageSize:number) {
  const scope=branch?sql`and j.branch_id=${branch}::uuid`:sql``;
  // Audit one bounded source page at a time; no repairs or historical attribution guesses.
  const result=await db.execute(sql`with sources as (
    select 'INVOICE'::text kind,id,branch_id,invoice_number number,total_amount,subtotal,tax_amount,status from invoices
      where organization_id=${org}::uuid ${branch?sql`and branch_id=${branch}::uuid`:sql``}
    union all select 'PURCHASE_BILL',id,branch_id,bill_number,total_amount,subtotal,tax_amount,status from purchase_bills
      where organization_id=${org}::uuid ${branch?sql`and branch_id=${branch}::uuid`:sql``}
    union all select 'EXPENSE',id,branch_id,expense_number,total_amount,subtotal,tax_amount,'PAID' from expenses
      where organization_id=${org}::uuid ${branch?sql`and branch_id=${branch}::uuid`:sql``}
  ), page as (select * from sources order by kind,id limit ${pageSize+1} offset ${(page-1)*pageSize})
  select s.*,coalesce(a.entries,0)::int as posted_entries,coalesce(a.debit,0)::text as posted_debit,
    coalesce(a.invalid,0)::int as invalid_journals,coalesce(a.unattributed,0)::int as unattributed_control_lines,
    case when s.total_amount<>s.subtotal+s.tax_amount then 'SOURCE_TOTAL_MISMATCH'
      when s.status not in ('DRAFT','CANCELLED') and coalesce(a.entries,0)=0 then 'MISSING_POSTING'
      when s.status in ('DRAFT','CANCELLED') and coalesce(a.entries,0)>0 then 'UNEXPECTED_POSTING'
      when a.entries>1 then 'DUPLICATE_POSTING' when a.invalid>0 then 'INVALID_JOURNAL'
      when a.debit<>s.total_amount then 'POSTING_TOTAL_MISMATCH'
      when a.unattributed>0 then 'UNATTRIBUTED_PARTY' else null end issue
  from page s left join lateral (
    select count(*) entries,sum(j.total_debit) debit,
      count(*) filter(where j.total_debit<>j.total_credit or l.debit<>j.total_debit or l.credit<>j.total_credit or l.invalid>0 or l.lines<2) invalid,
      sum(l.unattributed) unattributed
    from journal_entries j left join lateral(
      select coalesce(sum(l.debit),0) debit,coalesce(sum(l.credit),0) credit,count(*) lines,
        count(*) filter(where a.organization_id<>j.organization_id or a.id is null or l.debit<0 or l.credit<0 or (l.debit>0)=(l.credit>0)) invalid,
        count(*) filter(where a.code in ('10300','20100') and l.party_id is null) unattributed
      from journal_entry_lines l left join accounts a on a.id=l.account_id where l.journal_entry_id=j.id
    ) l on true where j.organization_id=${org}::uuid ${scope} and j.source_document_type=s.kind and j.source_document_id=s.id and j.status='POSTED'
  ) a on true order by s.kind,s.id`);
  const rows=result.rows;
  return {items:rows.slice(0,pageSize),page,pageSize,hasMore:rows.length>pageSize,readOnly:true,
    limitations:['This page audits document postings, not a complete historical trial balance or gateway certification.','Unattributed historical lines are flagged, never assigned automatically.']};
}
