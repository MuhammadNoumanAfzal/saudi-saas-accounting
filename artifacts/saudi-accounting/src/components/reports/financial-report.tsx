import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { customFetch, useGetCurrentSession } from '@workspace/api-client-react';
import { Button } from '@/components/ui/button';
import { RefreshCw, Download, FileSpreadsheet, FileText, ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { usePlanAccess } from '@/hooks/use-plan-access';
import { exactReportAmount } from '@/lib/report-money';

type Kind='trial-balance'|'profit-and-loss'|'balance-sheet'|'account-ledger'|'zatca-vat-return';
type Row=Record<string,string>;
type Section={titleEn?:string;categoryNameEn?:string;totalBalance?:string;totalAmount?:string;accounts?:Row[];items?:Row[]};
type Report=Record<string,unknown>&{currency:string;entries?:Row[];items?:Row[];total?:number;warnings?:string[];isBalanced?:boolean;classificationNotice?:string};
const titles:Record<Kind,string>={'trial-balance':'Trial Balance','profit-and-loss':'Profit & Loss','balance-sheet':'Balance Sheet','account-ledger':'Account Ledger','zatca-vat-return':'VAT Reconciliation'};
const arabicTitles:Record<Kind,string>={'trial-balance':'\u0645\u064a\u0632\u0627\u0646 \u0627\u0644\u0645\u0631\u0627\u062c\u0639\u0629','profit-and-loss':'\u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u062f\u062e\u0644','balance-sheet':'\u0627\u0644\u0645\u064a\u0632\u0627\u0646\u064a\u0629 \u0627\u0644\u0639\u0645\u0648\u0645\u064a\u0629','account-ledger':'\u0643\u0634\u0641 \u0627\u0644\u062d\u0633\u0627\u0628','zatca-vat-return':'\u062a\u0633\u0648\u064a\u0629 \u0636\u0631\u064a\u0628\u0629 \u0627\u0644\u0642\u064a\u0645\u0629 \u0627\u0644\u0645\u0636\u0627\u0641\u0629'};
const summary:Record<Kind,string[]>={'trial-balance':['totalDebit','totalCredit','difference'],'profit-and-loss':['totalRevenue','totalCostOfSales','grossProfit','totalExpenses','netProfit'],'balance-sheet':['totalAssets','totalLiabilities','totalEquity','difference'],'account-ledger':['openingBalance','totalDebit','totalCredit','closingBalance'],'zatca-vat-return':['totalOutputVat','totalInputVat','netVatPayable','unclassifiedOutputVat','unclassifiedInputVat']};
const field='h-9 w-full min-w-0 rounded-md border border-border bg-background px-3 text-xs';
const action='h-9 gap-2 rounded-md px-3 text-xs cursor-pointer disabled:cursor-not-allowed';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const label=(key:string)=>key.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase());

export function FinancialReport({kind}:{kind:Kind}) {
  const {isRtl}=useTranslation(),{data:session}=useGetCurrentSession();
  const org=session?.preferences?.currentOrganizationId||session?.organizations?.[0]?.organization.id||'';
  const branch=session?.preferences?.currentBranchId||'';
  const access=usePlanAccess(org);
  const initial={startDate:today().slice(0,4)+'-01-01',endDate:today(),currency:'SAR'};
  const [draft,setDraft]=useState(initial),[filters,setFilters]=useState(initial),[page,setPage]=useState(1);
  const [account,setAccount]=useState(''),[accountPage,setAccountPage]=useState(1),[exporting,setExporting]=useState('');
  useEffect(()=>{setPage(1);setAccount('');setAccountPage(1);},[org,branch,kind]);
  const accountUrl='/api/organizations/'+org+'/reports/ledger-accounts?'+new URLSearchParams({page:String(accountPage),pageSize:'25'});
  const accounts=useQuery({queryKey:['report-accounts',org,branch,accountPage],queryFn:()=>customFetch<{items:Row[];total:number}>(accountUrl),enabled:!!org&&kind==='account-ledger',staleTime:300000});
  const accountId=account||accounts.data?.items[0]?.accountId||'';
  const params=new URLSearchParams({...filters,branchId:branch,page:String(page),pageSize:'25',...(kind==='account-ledger'?{accountId}:{}),...(kind==='balance-sheet'||kind==='trial-balance'?{asOfDate:filters.endDate}:{})});
  const endpoint='/api/organizations/'+org+(kind==='trial-balance'?'/accounting/':'/reports/')+kind,url=endpoint+'?'+params;
  const query=useQuery({queryKey:[endpoint,org,branch,filters,accountId,page],queryFn:()=>customFetch<Report>(url),enabled:!!org&&(kind!=='account-ledger'||!!accountId),staleTime:60000,refetchOnWindowFocus:false});
  const report=query.data;
  const download=async(format:'csv'|'xlsx'|'pdf')=>{
    setExporting(format);
    try{const blob=await customFetch<Blob>(url+'&format='+format,{responseType:'blob'}),objectUrl=URL.createObjectURL(blob),a=document.createElement('a');
      a.href=objectUrl;a.download=kind+'-'+filters.endDate+'.'+format;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);
    }catch(error){showAlert.error('Export failed',getErrorMessage(error,'Please retry.'));}finally{setExporting('');}
  };
  const table=(rows:Row[],columns:string[])=><div className="overflow-x-auto"><table className="w-full text-xs"><thead className="bg-muted/40 text-left"><tr>{columns.map(key=><th key={key} className="px-3 py-3 font-medium whitespace-nowrap">{label(key)}</th>)}</tr></thead>
    <tbody className="divide-y divide-border">{rows.map((row,index)=><tr key={row.id||row.accountId||String(index)} className="hover:bg-muted/20">{columns.map(key=><td key={key} className="px-3 py-3 tabular-nums align-top whitespace-nowrap"><span className={key==='description'?'block min-w-40 max-w-sm whitespace-normal break-words':''}>{exactReportAmount(isRtl&&key==='nameEnglish'?row.nameArabic||row.nameEnglish:row[key])}</span></td>)}</tr>)}
    {!rows.length&&<tr><td colSpan={columns.length} className="py-10 text-center text-muted-foreground">No posted movements.</td></tr>}</tbody></table></div>;
  return <div className="space-y-5 pb-12"><header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-semibold">{isRtl?arabicTitles[kind]:titles[kind]}</h1><div className="flex flex-wrap gap-2">
    <Button variant="secondary" className={action} title="Refresh report" disabled={query.isFetching||!org} onClick={()=>void query.refetch()}><RefreshCw size={15}/>Refresh</Button>
    {(['csv','xlsx','pdf'] as const).filter(f=>f!=='pdf'||access.data?.features.includes('server_pdfs')).map(format=><Button key={format} variant="secondary" className={action} disabled={!report||query.isFetching||!!exporting} onClick={()=>void download(format)}>{format==='csv'?<Download size={15}/>:format==='xlsx'?<FileSpreadsheet size={15}/>:<FileText size={15}/>}
    {exporting===format?'...':format.toUpperCase()}</Button>)}</div></header>
    <form className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={e=>{e.preventDefault();setFilters({...draft});setPage(1);}}>
      {kind!=='balance-sheet'&&kind!=='trial-balance'&&<label className="space-y-1"><span className="text-xs text-muted-foreground">From</span><input type="date" required max={draft.endDate} className={field} value={draft.startDate} onChange={e=>setDraft({...draft,startDate:e.target.value})}/></label>}
      <label className="space-y-1"><span className="text-xs text-muted-foreground">As of / To</span><input type="date" required min={kind==='balance-sheet'||kind==='trial-balance'?undefined:draft.startDate} className={field} value={draft.endDate} onChange={e=>setDraft({...draft,endDate:e.target.value,startDate:kind==='balance-sheet'||kind==='trial-balance'?e.target.value.slice(0,4)+'-01-01':draft.startDate})}/></label>
      <label className="space-y-1"><span className="text-xs text-muted-foreground">Currency</span><input className={field} pattern="[A-Za-z]{3}" maxLength={3} required value={draft.currency} onChange={e=>setDraft({...draft,currency:e.target.value.toUpperCase()})}/></label><Button type="submit" className={action}>Apply</Button>
    </form>
    {kind==='account-ledger'&&<div className="flex items-end gap-2"><label className="min-w-0 flex-1 space-y-1"><span className="text-xs text-muted-foreground">Account</span><select className={field+' cursor-pointer'} value={accountId} onChange={e=>{setAccount(e.target.value);setPage(1);}}>
      {!accountId&&<option value="">Select account</option>}{account&&!accounts.data?.items.some(a=>a.accountId===account)&&<option value={account}>{String(report?.accountNameEn||account)}</option>}
      {accounts.data?.items.map(a=><option key={a.accountId} value={a.accountId}>{a.code} - {isRtl?a.nameArabic:a.nameEnglish}</option>)}</select></label>
      <Button className={action} variant="secondary" aria-label="Previous account page" title="Previous account page" disabled={accountPage===1||accounts.isFetching} onClick={()=>setAccountPage(p=>p-1)}><ChevronLeft size={16}/></Button>
      <Button className={action} variant="secondary" aria-label="Next account page" title="Next account page" disabled={accountPage*25>=(accounts.data?.total||0)||accounts.isFetching} onClick={()=>setAccountPage(p=>p+1)}><ChevronRight size={16}/></Button></div>}
    {accounts.isError&&kind==='account-ledger'&&<p role="alert" className="text-sm text-destructive">{getErrorMessage(accounts.error,'Account list could not be loaded.')}</p>}
    {query.isLoading&&<div role="status" className="py-12 text-sm text-muted-foreground">Loading report...</div>}{query.isError&&<p role="alert" className="text-sm text-destructive">{getErrorMessage(query.error,'Report could not be loaded.')}</p>}
    {report&&<><div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span>{filters.startDate} - {filters.endDate} / {report.currency}</span>{report.isBalanced!==undefined&&<span className={report.isBalanced?'text-emerald-600':'text-destructive'}>{report.isBalanced?'Balanced':'Out of balance'}</span>}</div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{summary[kind].map(key=><div key={key} className="rounded-md border border-border p-4"><p className="text-xs text-muted-foreground">{label(key)}</p><p className="mt-2 break-words text-lg font-semibold tabular-nums">{exactReportAmount(report[key])}</p></div>)}</div>
      {report.warnings?.map(w=><p key={w} role="status" className="border-l-2 border-amber-500 pl-3 text-xs text-amber-700 dark:text-amber-400">{w}</p>)}{report.classificationNotice&&<p className="text-xs text-muted-foreground">{report.classificationNotice}</p>}
      {kind==='trial-balance'&&<section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4"><div><h2 className="font-semibold">{isRtl?'أرصدة الحسابات':'Account balances'}</h2><p className="mt-1 text-xs text-muted-foreground">{(report.items||[]).length} accounts · {report.currency} · Posted entries only</p></div><span className={`rounded-full px-3 py-1 text-xs font-semibold ${report.isBalanced?'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400':'bg-destructive/10 text-destructive'}`}>{report.isBalanced?'Balanced':'Out of balance'}</span></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><thead className="bg-muted/50 text-xs text-muted-foreground"><tr><th className="px-5 py-3 text-start">Account code</th><th className="px-5 py-3 text-start">Account name</th><th className="px-5 py-3 text-end">Debit ({report.currency})</th><th className="px-5 py-3 text-end">Credit ({report.currency})</th></tr></thead><tbody className="divide-y divide-border">{(report.items||[]).map(row=><tr key={row.accountId} className="hover:bg-muted/30"><td className="px-5 py-3 font-mono text-xs text-muted-foreground">{row.code}</td><td className="px-5 py-3 font-medium">{isRtl?row.nameArabic||row.nameEnglish:row.nameEnglish}</td><td className="px-5 py-3 text-end tabular-nums">{exactReportAmount(row.debit)}</td><td className="px-5 py-3 text-end tabular-nums">{exactReportAmount(row.credit)}</td></tr>)}{!report.items?.length&&<tr><td colSpan={4} className="p-10 text-center text-muted-foreground">No account balances found.</td></tr>}</tbody><tfoot className="border-t-2 border-border bg-muted/40 font-semibold"><tr><td colSpan={2} className="px-5 py-4">Total</td><td className="px-5 py-4 text-end tabular-nums">{exactReportAmount(report.totalDebit)}</td><td className="px-5 py-4 text-end tabular-nums">{exactReportAmount(report.totalCredit)}</td></tr></tfoot></table></div>
      </section>}
      {kind==='account-ledger'&&<>{table(report.entries||[],['date','reference','source','description','debit','credit','runningBalance'])}<div className="flex items-center justify-between border-t border-border pt-3 text-xs"><span>{report.total||0} movements / Page {page} of {Math.max(1,Math.ceil((report.total||0)/25))}</span><div className="flex gap-2">
        <Button className={action} variant="secondary" aria-label="Previous ledger page" title="Previous page" disabled={page===1||query.isFetching} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={16}/></Button><Button className={action} variant="secondary" aria-label="Next ledger page" title="Next page" disabled={page*25>=(report.total||0)||query.isFetching} onClick={()=>setPage(p=>p+1)}><ChevronRight size={16}/></Button></div></div></>}
      {['revenueCategories','costOfSalesCategories','expenseCategories','assetsSections','liabilitiesSections','equitySections'].map(key=>(report[key] as Section[]|undefined)?.map((s,index)=><section key={key+index} className="border-t border-border pt-4"><h2 className="mb-2 flex justify-between gap-3 text-sm font-semibold"><span>{s.titleEn||s.categoryNameEn}</span><span>{exactReportAmount(s.totalBalance||s.totalAmount)}</span></h2>{table((s.accounts||s.items||[]).map(r=>({...r,amount:r.amount||r.balance})),['code','nameEnglish','amount'])}</section>))}
      {['salesBoxes','purchaseBoxes'].map(key=>Boolean(report[key])&&<section key={key} className="border-t border-border pt-4"><h2 className="mb-2 text-sm font-semibold">{label(key)}</h2>{table(report[key] as Row[],['titleEn','taxableAmount','vatAmount'])}</section>)}
    </>}
  </div>;
}
