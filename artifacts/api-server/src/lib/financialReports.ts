import { sql, type SQL } from 'drizzle-orm';
import { statementOptions, type StatementOptions } from './partyStatement';

export type ReportKind = 'trial-balance' | 'profit-and-loss' | 'balance-sheet' | 'account-ledger' | 'zatca-vat-return';
export type ReportOptions = StatementOptions;
export type AccountAggregate = { accountId: string; code: string; nameEnglish: string; nameArabic: string;
  type: string; subtype: string; opening: string; debit: string; credit: string; balance: string };
export function reportOptions(query: Record<string, unknown>): ReportOptions {
  const normalized = { ...query };
  for (const key of ['startDate', 'endDate', 'asOfDate']) {
    const value = normalized[key];
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value))) {
      normalized[key] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
    }
  }
  if (normalized.asOfDate) normalized.endDate = normalized.asOfDate;
  return statementOptions(normalized);
}
export function units(value: string): bigint {
  if (!/^-?\d+(\.\d{1,2})?$/.test(value)) throw new Error('Invalid database monetary value.');
  const negative = value.startsWith('-'), [whole, fraction = ''] = value.replace(/^-/, '').split('.');
  const result = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  return negative ? -result : result;
}
export function text(value: bigint): string {
  const absolute = value < 0n ? -value : value;
  return (value < 0n ? '-' : '') + absolute / 100n + '.' + String(absolute % 100n).padStart(2, '0');
}
const sum = (rows: AccountAggregate[], select: (a: AccountAggregate) => bigint) => rows.reduce((total, row) => total + select(row), 0n);
const debitNormal = (a: AccountAggregate) => ['ASSET', 'EXPENSE'].includes(a.type);
const natural = (a: AccountAggregate, period: boolean) => period
  ? (units(a.debit) - units(a.credit)) * (debitNormal(a) ? 1n : -1n)
  : units(a.balance) * (debitNormal(a) ? 1n : -1n);

export function aggregateQuery(organizationId: string, branchId: string | null, o: ReportOptions): SQL {
  return sql`with movements as (
    select l.account_id, l.debit, l.credit, j.entry_date from journal_entries j
    join journal_entry_lines l on l.journal_entry_id=j.id
    join accounts a on a.id=l.account_id and a.organization_id=j.organization_id
    where j.organization_id=${organizationId} and j.status='POSTED' and l.statement_currency=${o.currency}
    ${branchId ? sql`and j.branch_id=${branchId}` : sql``}
    and j.entry_date < (${o.endDate}::date+1)::timestamp at time zone 'Asia/Riyadh'
  ), totals as (
    select account_id,
      coalesce(sum(debit-credit) filter(where entry_date < ${o.startDate}::date::timestamp at time zone 'Asia/Riyadh'),0)::text as opening,
      coalesce(sum(debit) filter(where entry_date >= ${o.startDate}::date::timestamp at time zone 'Asia/Riyadh'),0)::text as debit,
      coalesce(sum(credit) filter(where entry_date >= ${o.startDate}::date::timestamp at time zone 'Asia/Riyadh'),0)::text as credit,
      sum(debit-credit)::text as balance from movements group by account_id
  ) select a.id as "accountId",a.code,a.name_english as "nameEnglish",a.name_arabic as "nameArabic",a.type,a.subtype,
    coalesce(t.opening,'0.00') as opening,coalesce(t.debit,'0.00') as debit,coalesce(t.credit,'0.00') as credit,
    coalesce(t.balance,'0.00') as balance from accounts a left join totals t on t.account_id=a.id
    where a.organization_id=${organizationId} order by a.code,a.id limit 5001`;
}

export function aggregateReport(kind: ReportKind, accounts: AccountAggregate[], o: ReportOptions): Record<string, any> {
  if (accounts.length > 5000) throw new Error('Chart of accounts exceeds the supported report limit of 5000 accounts.');
  const base = { currency: o.currency, startDate: o.startDate, endDate: o.endDate, asOfDate: o.endDate,
    source: 'POSTED_JOURNAL_LINES', timezone: 'Asia/Riyadh' };
  if (kind === 'trial-balance') {
    const items = accounts.map(a => {
      const amount = units(a.balance);
      return { ...a, debit: text(amount > 0n ? amount : 0n), credit: text(amount < 0n ? -amount : 0n),
        netBalance: text(natural(a, false)), openingBalance: text(natural({ ...a, balance: a.opening }, false)),
        periodDebit: text(units(a.debit)), periodCredit: text(units(a.credit)) };
    });
    const debit = items.reduce((n, a) => n + units(a.debit), 0n), credit = items.reduce((n, a) => n + units(a.credit), 0n);
    return { ...base, items, totalDebit: text(debit), totalCredit: text(credit),
      difference: text(debit - credit), isBalanced: debit === credit };
  }
  const revenue = accounts.filter(a => a.type === 'REVENUE'), costs = accounts.filter(a => a.type === 'EXPENSE' && (a.code === '50100' || a.subtype === 'COST_OF_SALES')),
    expenses = accounts.filter(a => a.type === 'EXPENSE' && !costs.includes(a));
  if (kind === 'profit-and-loss') {
    const r = sum(revenue, a => natural(a, true)), c = sum(costs, a => natural(a, true)), e = sum(expenses, a => natural(a, true));
    const categories = (rows: AccountAggregate[]) => [...new Set(rows.map(a => a.subtype))].map(key => {
      const group = rows.filter(a => a.subtype === key);
      return { categoryKey: key, categoryNameEn: key.replaceAll('_', ' '), categoryNameAr: key,
        totalAmount: text(sum(group, a => natural(a, true))),
        items: group.map(a => ({ ...a, amount: text(natural(a, true)) })) };
    });
    return { ...base, totalRevenue: text(r), totalCostOfSales: text(c), grossProfit: text(r-c), totalExpenses: text(e),
      netOperatingIncome: text(r-c-e), netProfit: text(r-c-e), revenueCategories: categories(revenue),
      costOfSalesCategories: categories(costs), expenseCategories: categories(expenses) };
  }
  const assets = accounts.filter(a => a.type === 'ASSET'), liabilities = accounts.filter(a => a.type === 'LIABILITY'), equity = accounts.filter(a => a.type === 'EQUITY');
  const unclosed = sum(revenue, a => natural(a, false)) - sum([...costs, ...expenses], a => natural(a, false));
  const sections = (rows: AccountAggregate[], fallback: string) => [...new Set(rows.map(a => a.subtype || fallback))].map(key => {
    const group = rows.filter(a => (a.subtype || fallback) === key);
    return { sectionKey: key, titleEn: key.replaceAll('_',' '), titleAr: key,
      totalBalance: text(sum(group, a => natural(a, false))), accounts: group.map(a => ({ ...a, balance: text(natural(a, false)) })) };
  });
  const a = sum(assets, r => natural(r, false)), l = sum(liabilities, r => natural(r, false)), e = sum(equity, r => natural(r, false)) + unclosed;
  return { ...base, totalAssets: text(a), totalLiabilities: text(l), totalEquity: text(e), totalLiabilitiesAndEquity: text(l+e),
    difference: text(a-l-e), isBalanced: a === l+e, assetsSections: sections(assets,'ASSETS'), liabilitiesSections: sections(liabilities,'LIABILITIES'),
    equitySections: [...sections(equity,'EQUITY'), { sectionKey: 'UNCLOSED_EARNINGS',titleEn: 'Unclosed ledger earnings',titleAr: 'Unclosed ledger earnings',
      totalBalance: text(unclosed),accounts:[{accountId:'unclosed-earnings',code:'',nameEnglish:'Unclosed ledger earnings',nameArabic:'Unclosed ledger earnings',balance:text(unclosed)}] }] };
}

export function ledgerQuery(organizationId: string, accountId: string, branchId: string | null, o: ReportOptions): SQL {
  const limit = o.format === 'json' ? o.pageSize : o.format === 'pdf' ? 1001 : 5001;
  return sql`with account as (select * from accounts where organization_id=${organizationId} and id=${accountId}),
    movements as (
      select l.id,j.entry_date as date,(j.entry_date at time zone 'Asia/Riyadh')::date as accounting_date,
        coalesce(i.issue_date,b.bill_date,j.created_at) as event_at,j.created_at as posted_at,j.id as journal_id,l.sort_order,
        coalesce(j.reference_number,j.entry_number) as reference,j.source_document_type as source,
        coalesce(l.description,j.description) as description,l.debit,l.credit,
        (l.debit-l.credit)*case when a.type in ('ASSET','EXPENSE') then 1 else -1 end as amount
      from journal_entries j join journal_entry_lines l on l.journal_entry_id=j.id join account a on a.id=l.account_id
      left join invoices i on j.source_document_type='INVOICE' and i.id=j.source_document_id and i.organization_id=j.organization_id
      left join purchase_bills b on j.source_document_type='PURCHASE_BILL' and b.id=j.source_document_id and b.organization_id=j.organization_id
      where j.organization_id=${organizationId} and j.status='POSTED' and l.statement_currency=${o.currency}
      ${branchId ? sql`and j.branch_id=${branchId}` : sql``}
      and j.entry_date < (${o.endDate}::date+1)::timestamp at time zone 'Asia/Riyadh'
    ), summary as (
      select coalesce(sum(amount) filter(where date < ${o.startDate}::date::timestamp at time zone 'Asia/Riyadh'),0) as opening,
        coalesce(sum(debit) filter(where date >= ${o.startDate}::date::timestamp at time zone 'Asia/Riyadh'),0) as debit,
        coalesce(sum(credit) filter(where date >= ${o.startDate}::date::timestamp at time zone 'Asia/Riyadh'),0) as credit,
        coalesce(sum(amount),0) as closing from movements
    ), period as (
      select *,((select opening from summary)+sum(amount) over(order by accounting_date,event_at,posted_at,journal_id,sort_order,id rows unbounded preceding))::text as "runningBalance"
      from movements where date >= ${o.startDate}::date::timestamp at time zone 'Asia/Riyadh'
    ) select jsonb_build_object('accountId',a.id,'accountCode',a.code,'accountNameEn',a.name_english,'accountNameAr',a.name_arabic,
      'openingBalance',round(s.opening,2)::text,'totalDebit',round(s.debit,2)::text,'totalCredit',round(s.credit,2)::text,'closingBalance',round(s.closing,2)::text,
      'total',(select count(*) from period),'page',${o.page}::integer,'pageSize',${o.pageSize}::integer,
      'entries',coalesce((select jsonb_agg(to_jsonb(p)-'accounting_date'-'event_at'-'posted_at'-'journal_id'-'sort_order' order by p.accounting_date,p.event_at,p.posted_at,p.journal_id,p.sort_order,p.id) from
        (select id,accounting_date,event_at,posted_at,journal_id,sort_order,to_char(period.date at time zone 'Asia/Riyadh','YYYY-MM-DD') as date,reference,source,description,debit::text,credit::text,"runningBalance"
        from period order by accounting_date,event_at,posted_at,journal_id,sort_order,id limit ${limit} offset ${o.format === 'json' ? (o.page-1)*o.pageSize : 0}) p),'[]'::jsonb)) as report
      from account a cross join summary s`;
}

export function historyQuery(organizationId: string, branchId: string | null, o: ReportOptions): SQL {
  return sql`select
    (select count(*) from journal_entries j where j.organization_id=${organizationId}
      ${branchId ? sql`and j.branch_id=${branchId}` : sql``} and j.status in ('REVERSED','CANCELLED')
      and exists(select 1 from journal_entry_lines l where l.journal_entry_id=j.id and l.statement_currency=${o.currency})
      and j.entry_date < (${o.endDate}::date+1)::timestamp at time zone 'Asia/Riyadh') as "legacyJournalCount",
    (select count(*) from invoices i where i.organization_id=${organizationId} and i.currency=${o.currency}
      ${branchId ? sql`and i.branch_id=${branchId}` : sql``} and i.issue_date < (${o.endDate}::date+1)::timestamp at time zone 'Asia/Riyadh'
      and ((i.status='CANCELLED') or (i.status<>'DRAFT' and not exists
        (select 1 from journal_entries j where j.organization_id=i.organization_id and j.source_document_type='INVOICE'
          and j.source_document_id=i.id and j.status='POSTED')))) as "invoiceHistoryReviewCount",
    (select count(*) from purchase_bills b where b.organization_id=${organizationId} and b.currency=${o.currency}
      ${branchId ? sql`and b.branch_id=${branchId}` : sql``} and b.bill_date < (${o.endDate}::date+1)::timestamp at time zone 'Asia/Riyadh'
      and ((b.status='CANCELLED') or (b.status<>'DRAFT' and not exists
        (select 1 from journal_entries j where j.organization_id=b.organization_id and j.source_document_type='PURCHASE_BILL'
          and j.source_document_id=b.id and j.status='POSTED')))) as "billHistoryReviewCount"`;
}

export function vatQuery(organizationId: string, branchId: string | null, o: ReportOptions): SQL {
  return sql`with posted as (
    select j.* from journal_entries j where j.organization_id=${organizationId} and j.status='POSTED'
    ${branchId ? sql`and j.branch_id=${branchId}` : sql``}
    and j.entry_date >= ${o.startDate}::date::timestamp at time zone 'Asia/Riyadh'
    and j.entry_date < (${o.endDate}::date+1)::timestamp at time zone 'Asia/Riyadh'
  ), vat as (
    select coalesce(sum(l.credit-l.debit) filter(where a.code='20200'),0) as output,
      coalesce(sum(l.debit-l.credit) filter(where a.code='10400'),0) as input
    from posted j join journal_entry_lines l on l.journal_entry_id=j.id
    join accounts a on a.id=l.account_id and a.organization_id=j.organization_id
    where l.statement_currency=${o.currency}
  ), sources as (
    select source_document_type,source_document_id,count(*) as count from posted
      where exists(select 1 from journal_entry_lines l where l.journal_entry_id=posted.id and l.statement_currency=${o.currency})
        and not exists(select 1 from journal_entry_lines l where l.journal_entry_id=posted.id and l.statement_currency<>${o.currency})
      group by source_document_type,source_document_id
  ), classified as (
    select 'SALE' as side,it.tax_category as category,
      (it.line_total-it.tax_amount)*case when i.invoice_type='CREDIT_NOTE' then -1 else 1 end as net,
      it.tax_amount*case when i.invoice_type='CREDIT_NOTE' then -1 else 1 end as vat
    from sources s join invoices i on s.source_document_type='INVOICE' and s.source_document_id=i.id
      and i.organization_id=${organizationId} and i.currency=${o.currency} and s.count=1
    join invoice_items it on it.invoice_id=i.id
    union all select 'PURCHASE',it.tax_category,it.line_total-it.tax_amount,it.tax_amount from sources s
      join purchase_bills b on s.source_document_type='PURCHASE_BILL' and s.source_document_id=b.id
      and b.organization_id=${organizationId} and b.currency=${o.currency} and s.count=1
      join purchase_bill_items it on it.bill_id=b.id
    union all select 'PURCHASE',e.tax_category,e.subtotal,e.tax_amount from sources s join expenses e
      on s.source_document_type='EXPENSE' and s.source_document_id=e.id and e.organization_id=${organizationId} and s.count=1
      where ${o.currency}='SAR'
    union all select 'PURCHASE','STANDARD', (g.fee_details->>'net')::numeric * case when s.source_document_type='BANK_MATCH_FEE_REVERSAL' then -1 else 1 end,
      (g.fee_details->>'vat')::numeric * case when s.source_document_type='BANK_MATCH_FEE_REVERSAL' then -1 else 1 end
      from sources s join bank_matching_groups g on s.source_document_id=g.id and g.organization_id=${organizationId}
      where s.source_document_type in ('BANK_MATCH_FEE','BANK_MATCH_FEE_REVERSAL') and s.count=1
        and ${o.currency}='SAR' and (g.fee_details->>'vat')::numeric>0
  ) select jsonb_build_object('outputVat',v.output::text,'inputVat',v.input::text,
    'duplicateSourceCount',(select count(*) from sources where count>1 and source_document_type in ('INVOICE','PURCHASE_BILL','EXPENSE','BANK_MATCH_FEE','BANK_MATCH_FEE_REVERSAL')),
    'categories',coalesce((select jsonb_agg(to_jsonb(c)) from
      (select side,category,sum(net)::text as net,sum(vat)::text as vat from classified group by side,category) c),'[]'::jsonb)) as report from vat v`;
}
export function vatReport(data: { outputVat: string; inputVat: string; duplicateSourceCount: number; categories: Array<{side:string;category:string;net:string;vat:string}> }, o: ReportOptions) {
  const category = (side: string, names: string[]) => data.categories.filter(c => c.side===side && names.includes(c.category));
  const amount = (side: string, names: string[], field: 'net'|'vat') => text(category(side,names).reduce((n,c)=>n+units(c[field]),0n));
  const standard = ['STANDARD'], zero = ['ZERO','ZERO_RATED'], exempt = ['EXEMPT'];
  const box = (number: number,title: string,side: string,names: string[]) => ({boxNumber:number,titleEn:title,titleAr:title,taxableAmount:amount(side,names,'net'),vatAmount:amount(side,names,'vat')});
  const output = units(data.outputVat), input = units(data.inputVat), net = output-input;
  const classifiedOutput = data.categories.filter(c=>c.side==='SALE').reduce((n,c)=>n+units(c.vat),0n),
    classifiedInput = data.categories.filter(c=>c.side==='PURCHASE').reduce((n,c)=>n+units(c.vat),0n);
  const warnings: string[] = [];
  if (output!==classifiedOutput || input!==classifiedInput) warnings.push('VAT control balances differ from linked tax metadata. Manual VAT, duplicate sources, or missing historical details require review.');
  if (data.duplicateSourceCount) warnings.push('Duplicate posted source journals were excluded from taxable-base classification; ledger VAT remains included.');
  if (data.categories.some(c=>![...standard,...zero,...exempt].includes(c.category))) warnings.push('Out-of-scope or unsupported categories are not allocated to statutory boxes.');
  return {currency:o.currency,startDate:o.startDate,endDate:o.endDate,source:'POSTED_JOURNAL_LINES',timezone:'Asia/Riyadh',
    totalSalesTaxable:amount('SALE',standard,'net'),totalOutputVat:text(output),
    totalPurchasesTaxable:amount('PURCHASE',standard,'net'),totalInputVat:text(input),
    netVatPayable:text(net<0n?-net:net),isRefundable:net<0n,unclassifiedOutputVat:text(output-classifiedOutput),unclassifiedInputVat:text(input-classifiedInput),
    salesBoxes:[box(1,'Standard-rated sales','SALE',standard),box(3,'Zero-rated sales (classification only)','SALE',zero),box(5,'Exempt sales','SALE',exempt)],
    purchaseBoxes:[box(7,'Standard-rated purchases (classification only)','PURCHASE',standard),box(10,'Zero-rated purchases','PURCHASE',zero),box(11,'Exempt purchases','PURCHASE',exempt)],
    warnings,filingReady:false,classificationNotice:'Domestic/export/import distinctions and statutory adjustments require accountant review. This is a ledger reconciliation, not an automatically completed VAT filing.'};
}
