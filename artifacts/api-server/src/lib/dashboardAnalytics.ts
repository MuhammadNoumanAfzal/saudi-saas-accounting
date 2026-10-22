import { sql } from 'drizzle-orm';
import { db } from '@workspace/db';
import { aggregateQuery, aggregateReport, reportOptions, units, text, type AccountAggregate } from './financialReports';

export async function loadDashboardAnalytics(org: string, branch: string | null, now = new Date()) {
  const endDate = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  const options = reportOptions({ startDate:endDate.slice(0,4)+'-01-01', endDate, currency:'SAR' });
  const monthDate = new Date(endDate.slice(0,7)+'-01T00:00:00Z');
  const months = Array.from({length:6},(_,i)=>{
    const date = new Date(Date.UTC(monthDate.getUTCFullYear(),monthDate.getUTCMonth()-5+i,1));
    return {monthKey:date.toISOString().slice(0,7),monthNameEn:new Intl.DateTimeFormat('en',{month:'short',timeZone:'UTC'}).format(date),monthNameAr:new Intl.DateTimeFormat('ar',{month:'long',timeZone:'UTC'}).format(date)};
  });
  return db.transaction(async tx => {
    await tx.execute(sql`set transaction isolation level repeatable read, read only`);
    const result = await tx.execute(aggregateQuery(org,branch,options));
    const accounts = result.rows as unknown as AccountAggregate[];
    const profit = aggregateReport('profit-and-loss',accounts,options);
    const accountBalance = (code:string) => accounts.filter(a=>a.code===code).reduce((sum,a)=>sum+units(a.balance),0n);
    const periodNet = (code:string) => accounts.filter(a=>a.code===code).reduce((sum,a)=>sum+units(a.debit)-units(a.credit),0n);
    const receivables = accountBalance('10300'), payables = -accountBalance('20100');
    const revenue = units(profit.totalRevenue), expenses = units(profit.totalExpenses)+units(profit.totalCostOfSales);
    const trend = await tx.execute(sql`select to_char(j.entry_date at time zone 'Asia/Riyadh','YYYY-MM') as month,
      coalesce(sum(l.credit-l.debit) filter(where a.type='REVENUE'),0)::text as revenue,
      coalesce(sum(l.debit-l.credit) filter(where a.type='EXPENSE'),0)::text as expenses
      from journal_entries j join journal_entry_lines l on l.journal_entry_id=j.id join accounts a on a.id=l.account_id and a.organization_id=j.organization_id
      where j.organization_id=${org}::uuid and j.status='POSTED' and l.statement_currency='SAR'
      ${branch?sql`and j.branch_id=${branch}::uuid`:sql``}
      and j.entry_date>=${months[0].monthKey+'-01'}::date::timestamp at time zone 'Asia/Riyadh'
      and j.entry_date<(${endDate}::date+1)::timestamp at time zone 'Asia/Riyadh' group by month`);
    const aging = await tx.execute(sql`with documents as (
      select 'customer' as kind,id,coalesce(original_invoice_id,id) as parent_id,issue_date as date,due_date,branch_id from invoices where organization_id=${org}::uuid and currency='SAR'
      union all select 'supplier',id,id,bill_date,due_date,branch_id from purchase_bills where organization_id=${org}::uuid and currency='SAR'
    ), balances as (
      select d.kind,d.parent_id,sum(case when d.kind='customer' then l.debit-l.credit else l.credit-l.debit end) as amount
      from journal_entries j join journal_entry_lines l on l.journal_entry_id=j.id
      join accounts a on a.id=l.account_id and a.organization_id=j.organization_id
      join documents d on d.id=j.source_document_id and ((d.kind='customer' and j.source_document_type in ('INVOICE','CUSTOMER_PAYMENT') and a.code='10300') or (d.kind='supplier' and j.source_document_type in ('PURCHASE_BILL','SUPPLIER_PAYMENT') and a.code='20100'))
      where j.organization_id=${org}::uuid and j.status='POSTED' and l.statement_currency='SAR'
      ${branch?sql`and j.branch_id=${branch}::uuid`:sql``}
      and j.entry_date<(${endDate}::date+1)::timestamp at time zone 'Asia/Riyadh' group by d.kind,d.parent_id
    ) select b.kind,case when ${endDate}::date-(coalesce(d.due_date,d.date) at time zone 'Asia/Riyadh')::date<=30 then '0-30'
      when ${endDate}::date-(coalesce(d.due_date,d.date) at time zone 'Asia/Riyadh')::date<=60 then '31-60'
      when ${endDate}::date-(coalesce(d.due_date,d.date) at time zone 'Asia/Riyadh')::date<=90 then '61-90' else '90+' end as range,
      sum(b.amount)::text as amount,count(*)::int as count from balances b join documents d on d.id=b.parent_id and d.kind=b.kind
      where b.amount>0 group by b.kind,range`);
    const buckets = (kind:string) => {
      const rows=aging.rows.filter(r=>r.kind===kind),total=rows.reduce((s,r)=>s+units(String(r.amount)),0n);
      return ['0-30','31-60','61-90','90+'].map(range=>{
        const row=rows.find(r=>r.range===range),amount=units(String(row?.amount||'0'));
        return {range,labelEn:range==='90+'?'90+ Days Overdue':range.replace('-',' - ')+' Days',labelAr:range+' يوم',amount:text(amount),percentage:total?Number((Number(amount)/Number(total)*100).toFixed(1)):0,count:Number(row?.count||0)};
      });
    };
    return {currency:'SAR',totalRevenueYtd:text(revenue),totalExpensesYtd:text(expenses),netProfitYtd:profit.netProfit,
      netMarginPercentage:revenue>0n?Number((Number(units(profit.netProfit))/Number(revenue)*100).toFixed(1)):0,
      totalReceivables:text(receivables),totalPayables:text(payables),netVatLiability:text(-periodNet('20200')-periodNet('10400')),
      arAging:buckets('customer'),apAging:buckets('supplier'),monthlyTrends:months.map(month=>{
        const row=trend.rows.find(r=>r.month===month.monthKey),r=units(String(row?.revenue||'0')),e=units(String(row?.expenses||'0'));
        return {...month,revenue:text(r),expenses:text(e),netProfit:text(r-e)};
      })};
  });
}
