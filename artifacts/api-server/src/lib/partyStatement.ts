import { sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import { db } from '@workspace/db';

export type StatementKind = 'customer' | 'supplier';
export type StatementOptions = { startDate: string; endDate: string; currency: string; page: number; pageSize: number;
  overduePage: number; unappliedPage: number; format: 'json' | 'csv' | 'xlsx' | 'pdf' };
export type StatementEntry = { id: string; date: string; type: string; reference: string; description: string; debit: string; credit: string; balance: string };
export type OpenDocument = { id: string; reference: string; date: string; dueDate: string | null; outstanding: string; daysOverdue: number };
export type PartyStatement = { partyType: string; partyId: string; partyName: string; partyNameAr: string | null; organizationName: string;
  agingIncluded?: boolean; warnings?: string[]; legacyJournalCount?: number;
  currency: string; startDate: string; endDate: string; openingBalance: string; totalDebit: string; totalCredit: string; closingBalance: string;
  aging: { current: string; days1to30: string; days31to60: string; days61to90: string; days90plus: string };
  overdueAmount: string; unappliedAmount: string; entries: StatementEntry[]; overdue: OpenDocument[];
  unapplied: Array<{ id: string; reference: string; amount: string; type: string }>;
  total: number; overdueCount: number; unappliedCount: number; page: number; pageSize: number; unpostedDocumentCount: number };

export class StatementValidationError extends Error { statusCode = 400; }
const invalid = (message: string): never => { throw new StatementValidationError(message); };
export const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
function date(value: unknown, fallback: string) {
  if (value == null || value === '') return fallback;
  const text = String(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || !Number.isFinite(Date.parse(text)) || new Date(text).toISOString().slice(0, 10) !== text) invalid('Dates must be valid YYYY-MM-DD values.');
  return text;
}
export function statementOptions(query: Record<string, unknown>): StatementOptions {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const endDate = date(query.endDate, today), startDate = date(query.startDate, `${endDate.slice(0, 4)}-01-01`);
  if (startDate > endDate) invalid('Start date cannot be after end date.');
  const integer = (value: unknown, fallback: number, max: number) => {
    if (value == null) return fallback;
    if (!/^\d+$/.test(String(value)) || Number(value) < 1 || Number(value) > max) invalid(`Pagination must be between 1 and ${max}.`);
    return Number(value);
  };
  const currency = String(query.currency || 'SAR').toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) invalid('Currency must be a three-letter code.');
  const format = String(query.format || 'json');
  if (!['json', 'csv', 'xlsx', 'pdf'].includes(format)) invalid('Supported formats are json, csv, xlsx and pdf.');
  return { startDate, endDate, currency, page: integer(query.page, 1, 100000), pageSize: integer(query.pageSize, 25, 100),
    overduePage: integer(query.overduePage, 1, 100000), unappliedPage: integer(query.unappliedPage, 1, 100000), format: format as StatementOptions['format'] };
}

// One SQL snapshot keeps page balances, aging and aggregate totals consistent during payment posting.
export function statementQuery(kind: StatementKind, organizationId: string, partyId: string, branchId: string | null, o: StatementOptions): SQL {
  const customer = kind === 'customer', controlCode = customer ? '10300' : '20100';
  const docs = customer ? sql`select id, invoice_number as reference, issue_date as date, due_date, invoice_type as type,
    original_invoice_id, currency, status from invoices where organization_id=${organizationId} and customer_id=${partyId}
    ${branchId ? sql`and branch_id=${branchId}` : sql``}` : sql`select id, bill_number as reference, bill_date as date, due_date,
    'BILL'::text as type, null::uuid as original_invoice_id, currency, status from purchase_bills where organization_id=${organizationId}
    and supplier_id=${partyId} ${branchId ? sql`and branch_id=${branchId}` : sql``}`;
  const sourceTypes = customer ? sql`('INVOICE','CUSTOMER_PAYMENT')` : sql`('PURCHASE_BILL','SUPPLIER_PAYMENT')`;
  const signed = customer ? sql`l.debit-l.credit` : sql`l.credit-l.debit`;
  const limit = o.format === 'json' ? o.pageSize : o.format === 'pdf' ? 1001 : 5001;
  const offset = o.format === 'json' ? (o.page - 1) * o.pageSize : 0;
  return sql`with documents as (${docs}), movements as (
    select l.id, j.entry_date as date,
      (j.entry_date at time zone 'Asia/Riyadh')::date as accounting_date,
      case when j.source_document_type in ('INVOICE','PURCHASE_BILL') then coalesce(d.date,j.created_at) else j.created_at end as event_at,
      j.created_at as posted_at, j.id as journal_id, l.sort_order,
      j.source_document_type as type, coalesce(j.reference_number,d.reference,j.entry_number) as reference,
      coalesce(l.description,j.description) as description, l.debit, l.credit, ${signed} as amount, d.id as document_id
    from journal_entries j join journal_entry_lines l on l.journal_entry_id=j.id
    join accounts a on a.id=l.account_id and a.organization_id=j.organization_id and a.code=${controlCode}
    left join documents d on d.id=j.source_document_id and j.source_document_type in ${sourceTypes}
    where j.organization_id=${organizationId} and j.status='POSTED'
      ${branchId ? sql`and j.branch_id=${branchId}` : sql``}
      and l.statement_currency=${o.currency}
      and ((d.id is not null and d.currency=${o.currency}) or (d.id is null and l.party_id=${partyId} and j.source_document_type not in ('INVOICE','CUSTOMER_PAYMENT','PURCHASE_BILL','SUPPLIER_PAYMENT')))
      and j.entry_date < (${o.endDate}::date+1)::timestamp at time zone 'Asia/Riyadh'
  ), summary as (
    select coalesce(sum(amount) filter(where date < ${o.startDate}::date::timestamp at time zone 'Asia/Riyadh'),0)::numeric(38,2)::text as opening,
      coalesce(sum(debit) filter(where date >= ${o.startDate}::date::timestamp at time zone 'Asia/Riyadh'),0)::numeric(38,2)::text as debit,
      coalesce(sum(credit) filter(where date >= ${o.startDate}::date::timestamp at time zone 'Asia/Riyadh'),0)::numeric(38,2)::text as credit,
      coalesce(sum(amount),0)::numeric(38,2)::text as closing from movements
  ), period as (
    select *, (sum(amount) over(order by accounting_date,event_at,posted_at,journal_id,sort_order,id rows unbounded preceding) + (select opening::numeric from summary))::numeric(38,2)::text as balance
    from movements where date >= ${o.startDate}::date::timestamp at time zone 'Asia/Riyadh'
  ), document_balances as (
    select document_id, sum(amount) as amount from movements where document_id is not null group by document_id
  ), outstanding as (
    select d.*, b.amount+coalesce(c.amount,0) as amount,
      greatest(0,${o.endDate}::date-coalesce((d.due_date at time zone 'Asia/Riyadh')::date,${o.endDate}::date)) as days
    from documents d join document_balances b on b.document_id=d.id
    left join (select n.original_invoice_id,sum(nb.amount) as amount from documents n join document_balances nb on nb.document_id=n.id
      where n.type='CREDIT_NOTE' and n.original_invoice_id is not null group by n.original_invoice_id) c on c.original_invoice_id=d.id
    where d.type <> 'CREDIT_NOTE' and d.currency=${o.currency}
  ), aging as (
    select coalesce(sum(amount) filter(where amount>0 and days=0),0)::numeric(38,2)::text as current,
      coalesce(sum(amount) filter(where amount>0 and days between 1 and 30),0)::numeric(38,2)::text as d30,
      coalesce(sum(amount) filter(where amount>0 and days between 31 and 60),0)::numeric(38,2)::text as d60,
      coalesce(sum(amount) filter(where amount>0 and days between 61 and 90),0)::numeric(38,2)::text as d90,
      coalesce(sum(amount) filter(where amount>0 and days>90),0)::numeric(38,2)::text as older,
      coalesce(sum(amount) filter(where amount>0 and days>0),0)::numeric(38,2)::text as overdue from outstanding
  ), overdue as (select id,reference,date,due_date as "dueDate",amount::numeric(38,2)::text as outstanding,days as "daysOverdue"
    from outstanding where amount>0 and days>0), unapplied as (
    select id,reference,(-amount)::numeric(38,2)::text as amount,'DOCUMENT_CREDIT'::text as type from outstanding where amount<0
    union all select ${partyId}::uuid,'Unallocated account credit',(-sum(amount))::numeric(38,2)::text,'UNALLOCATED_CREDIT'::text
      from movements where document_id is null having sum(amount)<0
    union all select d.id,d.reference,(-b.amount)::numeric(38,2)::text,'UNLINKED_CREDIT_NOTE' from documents d join document_balances b on b.document_id=d.id
      where d.type='CREDIT_NOTE' and d.original_invoice_id is null and b.amount<0
  ) select jsonb_build_object(
    'legacyJournalCount',(select count(*) from journal_entries j where j.organization_id=${organizationId}
      ${branchId ? sql`and j.branch_id=${branchId}` : sql``} and j.status in ('REVERSED','CANCELLED')
      and j.entry_date < (${o.endDate}::date+1)::timestamp at time zone 'Asia/Riyadh'
      and (j.source_document_id in (select id from documents) or exists(select 1 from journal_entry_lines l
        where l.journal_entry_id=j.id and l.party_id=${partyId} and l.statement_currency=${o.currency}))),
    'openingBalance',s.opening,'totalDebit',s.debit,'totalCredit',s.credit,'closingBalance',s.closing,
    'aging',jsonb_build_object('current',a.current,'days1to30',a.d30,'days31to60',a.d60,'days61to90',a.d90,'days90plus',a.older),
    'overdueAmount',a.overdue,'unappliedAmount',(select coalesce(sum(amount::numeric),0)::numeric(38,2)::text from unapplied),
    'total',(select count(*) from period),'overdueCount',(select count(*) from overdue),'unappliedCount',(select count(*) from unapplied),
    'unpostedDocumentCount',(select count(*) from documents d where d.currency=${o.currency} and d.status not in ('DRAFT','CANCELLED')
      and d.date < (${o.endDate}::date+1)::timestamp at time zone 'Asia/Riyadh' and not exists(select 1 from document_balances b where b.document_id=d.id)),
    'entries',coalesce((select jsonb_agg(to_jsonb(p)-'accounting_date'-'event_at'-'posted_at'-'journal_id'-'sort_order' order by p.accounting_date,p.event_at,p.posted_at,p.journal_id,p.sort_order,p.id) from (select id,date,type,reference,description,debit::text,credit::text,balance,accounting_date,event_at,posted_at,journal_id,sort_order from period order by accounting_date,event_at,posted_at,journal_id,sort_order,id limit ${limit} offset ${offset}) p),'[]'::jsonb),
    'overdue',coalesce((select jsonb_agg(to_jsonb(p) order by p."daysOverdue" desc,p.id) from (select * from overdue order by "daysOverdue" desc,id limit ${limit} offset ${o.format === 'json' ? (o.overduePage-1)*o.pageSize : 0}) p),'[]'::jsonb),
    'unapplied',coalesce((select jsonb_agg(to_jsonb(p) order by p.id) from (select * from unapplied order by id limit ${limit} offset ${o.format === 'json' ? (o.unappliedPage-1)*o.pageSize : 0}) p),'[]'::jsonb)
  ) as report from summary s cross join aging a`;
}

export async function loadPartyStatement(kind: StatementKind, organizationId: string, partyId: string, branchId: string | null, o: StatementOptions): Promise<PartyStatement | null> {
  const party = await db.execute(sql`select p.display_name as name,coalesce(p.business_name_arabic,p.legal_name_arabic,p.arabic_name) as arabic,
    org.legal_name_english as organization from business_parties p join organizations org on org.id=p.organization_id
    where p.organization_id=${organizationId} and p.id=${partyId}
      ${branchId ? sql`and (p.branch_id=${branchId} or p.branch_id is null)` : sql``}
      and exists(select 1 from party_roles r where r.organization_id=p.organization_id and r.party_id=p.id and lower(r.role)=${kind}) limit 1`);
  if (!party.rows.length) return null;
  const result = await db.execute(statementQuery(kind, organizationId, partyId, branchId, o));
  const report = result.rows[0].report as PartyStatement;
  report.warnings = [];
  if (report.unpostedDocumentCount) report.warnings.push('Issued documents without matching posted control-account movements require review. No document totals were synthesized.');
  if (report.legacyJournalCount) report.warnings.push('Legacy reversed/cancelled journal statuses were found. Historical cancellations cannot be reconstructed reliably from current status alone.');
  const localDate = (value: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
  report.entries = report.entries.map(row => ({ ...row, date: localDate(row.date) }));
  report.overdue = report.overdue.map(row => ({ ...row, date: localDate(row.date), dueDate: row.dueDate ? localDate(row.dueDate) : null }));
  return { ...report, partyType: kind.toUpperCase(), partyId,
    partyName: String(party.rows[0].name), partyNameAr: party.rows[0].arabic as string | null, organizationName: String(party.rows[0].organization),
    currency: o.currency, startDate: o.startDate, endDate: o.endDate, page: o.page, pageSize: o.pageSize };
}
