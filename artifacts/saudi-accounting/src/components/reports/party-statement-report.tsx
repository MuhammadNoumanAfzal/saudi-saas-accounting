import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation, Button } from '@/lib/utils';
import { exactReportAmount } from '@/lib/report-money';
import { customFetch, useGetCurrentSession, useGetCustomers, useGetSuppliers } from '@workspace/api-client-react';
import { Download, FileSpreadsheet, FileText, RefreshCw, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { SkeletonTable } from '@/components/ui/platform-loader';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { usePlanAccess } from '@/hooks/use-plan-access';
import { PlanLocked } from '@/components/plan-gate';

type StatementType = 'customer' | 'supplier';
type Entry = { id: string; date: string; type: string; reference: string; description: string; debit: string; credit: string; balance: string };
type Statement = {
  partyName: string; currency: string; openingBalance: string; closingBalance: string; totalDebit: string; totalCredit: string;
  aging: { current: string; days1to30: string; days31to60: string; days61to90: string; days90plus: string };
  overdueAmount: string; unappliedAmount: string; total: number; overdueCount: number; unappliedCount: number;
  unpostedDocumentCount: number; entries: Entry[]; warnings?: string[];
  overdue: { id: string; reference: string; dueDate: string | null; outstanding: string; daysOverdue: number }[];
  unapplied: { id: string; reference: string; amount: string; type: string }[];
};
const field = 'h-9 rounded-md border border-border bg-background px-3 text-xs min-w-0';
const action = 'h-9 gap-2 rounded-md px-3 text-xs cursor-pointer disabled:cursor-not-allowed disabled:opacity-50';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export function PartyStatementReport({ type }: { type: StatementType }) {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';
  const branchId = session?.preferences?.currentBranchId || '';
  const access = usePlanAccess(orgId);
  const canAge = access.data?.features.includes('advanced_aging') ?? false;
  const [partyId, setPartyId] = useState('');
  const [search, setSearch] = useState('');
  const [partySearch, setPartySearch] = useState('');
  const [partyPage, setPartyPage] = useState(1);
  const [draft, setDraft] = useState({ startDate: today().slice(0,4) + '-01-01', endDate: today(), currency: 'SAR' });
  const [filters, setFilters] = useState(draft);
  const [pages, setPages] = useState({ page: 1, overduePage: 1, unappliedPage: 1 });
  const [tab, setTab] = useState<'transactions'|'overdue'|'unapplied'>('transactions');
  const [exporting, setExporting] = useState('');
  useEffect(() => { const timeout = setTimeout(() => { setPartySearch(search); setPartyPage(1); }, 300); return () => clearTimeout(timeout); }, [search]);
  useEffect(() => { setPartyId(''); setPartyPage(1); setPages({page:1,overduePage:1,unappliedPage:1}); }, [orgId, branchId, type]);

  const partyParams = { page: partyPage, pageSize: 25, search: partySearch };
  const customers = useGetCustomers(orgId, partyParams, { query: { queryKey: ['statement-parties',orgId,branchId,type,partyParams], enabled: !!orgId && type==='customer', staleTime: 60000 } });
  const suppliers = useGetSuppliers(orgId, partyParams, { query: { queryKey: ['statement-parties',orgId,branchId,type,partyParams], enabled: !!orgId && type==='supplier', staleTime: 60000 } });
  const partyQuery = type==='customer' ? customers : suppliers;
  const parties = partyQuery.data?.items || [];
  const partyCount = Number(partyQuery.data?.total || 0);
  const endpoint = type + '-statement', idKey = type + 'Id';
  const params = new URLSearchParams({ [idKey]: partyId, ...filters, pageSize:'25', page:String(pages.page), overduePage:String(pages.overduePage), unappliedPage:String(pages.unappliedPage) });
  const url = '/api/organizations/' + orgId + '/reports/' + endpoint + '?' + params.toString();
  const query = useQuery<Statement>({
    queryKey: ['party-statement',orgId,branchId,type,partyId,filters,pages,canAge],
    queryFn: ({signal}) => customFetch<Statement>(url+(canAge?'&includeAging=true':''),{ responseType:'json', signal }),
    enabled: !!orgId && !!partyId, staleTime:30000, gcTime:300000, refetchOnWindowFocus:true, retry:1,
  });
  const statement = query.data;
  const amount = (value: string | undefined) => (statement?.currency || filters.currency) + ' ' + exactReportAmount(value || '0.00');
  const changeParty = (id: string) => { setPartyId(id); setPages({page:1,overduePage:1,unappliedPage:1}); };
  const exportFile = async (format:'csv'|'xlsx'|'pdf') => {
    if (!partyId || exporting) return;
    setExporting(format);
    try {
      const blob=await customFetch<Blob>(url+'&format='+format,{responseType:'blob'});
      const objectUrl=URL.createObjectURL(blob), link=document.createElement('a');
      link.href=objectUrl; link.download=endpoint+'-'+filters.endDate+'.'+format;
      document.body.appendChild(link); link.click(); link.remove(); setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);
    } catch(error) { showAlert.error('Statement export failed',getErrorMessage(error,'Please retry the export.')); }
    finally { setExporting(''); }
  };
  const pageKey=tab==='transactions'?'page':tab==='overdue'?'overduePage':'unappliedPage';
  const count=tab==='transactions'?statement?.total || 0:tab==='overdue'?statement?.overdueCount || 0:statement?.unappliedCount || 0;
  const selectedInList=parties.some(p=>p.id===partyId);
  return <div className="space-y-5 pb-12">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
      <h1 className="text-xl font-semibold">{type==='customer' ? t('Customer Statement','\u0643\u0634\u0641 \u062d\u0633\u0627\u0628 \u0627\u0644\u0639\u0645\u064a\u0644') : t('Supplier Statement','\u0643\u0634\u0641 \u062d\u0633\u0627\u0628 \u0627\u0644\u0645\u0648\u0631\u062f')}</h1>
      <div className="flex flex-wrap gap-2">
        <Button className={action} variant="secondary" title="Refresh statement" disabled={!partyId || query.isFetching} onClick={()=>void query.refetch()}><RefreshCw size={15}/></Button>
        {(['csv','xlsx','pdf'] as const).filter(format=>format!=='pdf'||access.data?.features.includes('server_pdfs')).map(format=><Button key={format} className={action} variant="secondary" disabled={!statement || query.isFetching || !!exporting} onClick={()=>void exportFile(format)}>
          {format==='xlsx'?<FileSpreadsheet size={15}/>:format==='pdf'?<FileText size={15}/>:<Download size={15}/>}
          {exporting===format?'Exporting...':format.toUpperCase()}
        </Button>)}
      </div>
    </header>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="space-y-1"><span className="text-xs text-muted-foreground">Search {type}</span><div className="relative"><Search size={14} className="absolute left-3 top-3 text-muted-foreground"/><input className={field+' w-full pl-9'} value={search} onChange={e=>setSearch(e.target.value)} /></div></label>
      <label className="space-y-1 sm:col-span-1 lg:col-span-3"><span className="text-xs text-muted-foreground">{type==='customer'?'Customer':'Supplier'}</span>
        <div className="flex gap-2"><select className={field+' flex-1 cursor-pointer'} value={partyId} onChange={e=>changeParty(e.target.value)}>
          <option value="">Select {type}</option>{partyId && !selectedInList && <option value={partyId}>{statement?.partyName || 'Selected '+type}</option>}
          {parties.map(p=><option key={p.id} value={p.id}>{p.displayName}</option>)}
        </select><button className={field+' cursor-pointer disabled:opacity-40'} title="Previous party page" disabled={partyPage===1 || partyQuery.isFetching} onClick={()=>setPartyPage(p=>p-1)}><ChevronLeft size={16}/></button>
        <button className={field+' cursor-pointer disabled:opacity-40'} title="Next party page" disabled={partyPage*25>=partyCount || partyQuery.isFetching} onClick={()=>setPartyPage(p=>p+1)}><ChevronRight size={16}/></button></div>
      </label>
    </div>
    {partyQuery.isError && <p className="text-sm text-destructive">Could not load {type}s. <button className="underline cursor-pointer" onClick={()=>void partyQuery.refetch()}>Retry</button></p>}
    <form className="flex flex-wrap items-end gap-3 border-b border-border pb-4" onSubmit={e=>{e.preventDefault();setFilters(draft);setPages({page:1,overduePage:1,unappliedPage:1});}}>
      <label className="space-y-1"><span className="block text-xs text-muted-foreground">From</span><input type="date" required max={draft.endDate} className={field} value={draft.startDate} onChange={e=>setDraft({...draft,startDate:e.target.value})}/></label>
      <label className="space-y-1"><span className="block text-xs text-muted-foreground">As of / To</span><input type="date" required min={draft.startDate} className={field} value={draft.endDate} onChange={e=>setDraft({...draft,endDate:e.target.value})}/></label>
      <label className="space-y-1"><span className="block text-xs text-muted-foreground">Currency</span><input required pattern="[A-Z]{3}" maxLength={3} className={field+' w-24 uppercase'} value={draft.currency} onChange={e=>setDraft({...draft,currency:e.target.value.toUpperCase()})}/></label>
      <Button type="submit" className={action}>Apply</Button>
    </form>
    {!partyId ? <div className="py-12 text-center text-sm text-muted-foreground">Select a {type} to view the statement.</div> : query.isLoading ? <SkeletonTable rows={6}/> : query.isError ? <div role="alert" className="py-8 text-sm text-destructive">{getErrorMessage(query.error,'Statement could not be loaded.')} <button className="underline cursor-pointer" onClick={()=>void query.refetch()}>Retry</button></div> : statement && <>
      <div className="flex flex-wrap justify-between gap-2"><h2 className="text-base font-semibold">{statement.partyName}</h2><span className="text-xs text-muted-foreground">{filters.startDate} - {filters.endDate} / {statement.currency}</span></div>
      {statement.warnings?.map(warning=><p key={warning} role="status" className="text-xs text-amber-700 dark:text-amber-400">{warning}</p>)}
      {statement.unpostedDocumentCount>0 && <div role="alert" className="border-l-2 border-amber-500 pl-3 text-sm">{statement.unpostedDocumentCount} issued documents have no posted control-account movements. Review their journal posting.</div>}
      <section className="grid grid-cols-2 gap-x-5 gap-y-4 border-b border-border pb-4 lg:grid-cols-4">
        {[['Opening balance',statement.openingBalance],['Period debit',statement.totalDebit],['Period credit',statement.totalCredit],['Closing balance',statement.closingBalance]].map(([label,value])=><div key={label}><div className="text-xs text-muted-foreground">{label}</div><div className="mt-1 text-lg font-semibold tabular-nums break-words">{amount(value)}</div></div>)}
      </section>
      {statement.aging ? <section className="border-b border-border pb-4">
        <h3 className="mb-3 text-sm font-semibold">Aging as of {filters.endDate}</h3>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">{[['Current',statement.aging.current],['1-30 days',statement.aging.days1to30],['31-60 days',statement.aging.days31to60],['61-90 days',statement.aging.days61to90],['90+ days',statement.aging.days90plus]].map(([label,value])=><div key={label}><div className="text-xs text-muted-foreground">{label}</div><div className="mt-1 text-sm font-semibold tabular-nums break-words">{amount(value)}</div></div>)}</div>
      </section> : <PlanLocked feature="advanced_aging"/>}
      <div className="flex flex-wrap gap-4 text-sm"><span>Overdue: <strong>{amount(statement.overdueAmount)}</strong></span><span>Unallocated payments / credits: <strong>{amount(statement.unappliedAmount)}</strong></span></div>
      <nav className="flex flex-wrap gap-1 border-b border-border" aria-label="Statement sections">{(['transactions','overdue','unapplied'] as const).map(item=><button key={item} className={'px-3 py-2 text-xs cursor-pointer border-b-2 '+(tab===item?'border-primary font-semibold text-primary':'border-transparent text-muted-foreground')} onClick={()=>setTab(item)}>{item==='transactions'?'Transactions ('+statement.total+')':item==='overdue'?'Overdue ('+statement.overdueCount+')':'Unallocated credits ('+statement.unappliedCount+')'}</button>)}</nav>
      <div className={'overflow-x-auto '+(query.isFetching?'opacity-60':'')} aria-busy={query.isFetching}>
        <table className="w-full min-w-[700px] text-xs border-collapse">
          <thead className="bg-muted/40 text-left rtl:text-right"><tr>{(tab==='transactions'?['Date','Type / Reference','Description','Debit','Credit','Running balance']:tab==='overdue'?['Reference','Due date','Days overdue','Outstanding']:['Reference','Type','Amount']).map(label=><th key={label} className="px-3 py-3 font-medium whitespace-nowrap">{label}</th>)}</tr></thead>
          <tbody className="divide-y divide-border">
            {tab==='transactions' && statement.entries.map(r=><tr key={r.id} className="hover:bg-muted/30"><td className="px-3 py-3 whitespace-nowrap">{r.date.slice(0,10)}</td><td className="px-3 py-3"><div className="text-muted-foreground">{r.type.replaceAll('_',' ')}</div><span className="font-medium">{r.reference}</span></td><td className="px-3 py-3 max-w-xs break-words">{r.description}</td>{[r.debit,r.credit,r.balance].map((v,i)=><td key={i} className="px-3 py-3 tabular-nums whitespace-nowrap text-right">{amount(v)}</td>)}</tr>)}
            {tab==='overdue' && statement.overdue.map(r=><tr key={r.id}><td className="px-3 py-3 font-medium">{r.reference}</td><td className="px-3 py-3">{r.dueDate?.slice(0,10) || '-'}</td><td className="px-3 py-3">{r.daysOverdue}</td><td className="px-3 py-3 tabular-nums">{amount(r.outstanding)}</td></tr>)}
            {tab==='unapplied' && statement.unapplied.map(r=><tr key={r.id}><td className="px-3 py-3">{r.reference}</td><td className="px-3 py-3">{r.type.replaceAll('_',' ')}</td><td className="px-3 py-3 tabular-nums">{amount(r.amount)}</td></tr>)}
            {(tab==='transactions'?statement.entries.length:tab==='overdue'?statement.overdue.length:statement.unapplied.length)===0 && <tr><td colSpan={6} className="py-12 text-center text-muted-foreground">No entries in this section.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-border pt-3 text-xs"><span>{count} records / Page {pages[pageKey]} of {Math.max(1,Math.ceil(count/25))}</span><div className="flex gap-2">
        <Button className={action} variant="secondary" title="Previous page" disabled={pages[pageKey]===1 || query.isFetching} onClick={()=>setPages({...pages,[pageKey]:pages[pageKey]-1})}><ChevronLeft size={16}/></Button>
        <Button className={action} variant="secondary" title="Next page" disabled={pages[pageKey]*25>=count || query.isFetching} onClick={()=>setPages({...pages,[pageKey]:pages[pageKey]+1})}><ChevronRight size={16}/></Button>
      </div></div>
    </>}
  </div>;
}
