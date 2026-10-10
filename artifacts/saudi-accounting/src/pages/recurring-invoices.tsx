import {useEffect,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Link} from 'wouter';
import {customFetch,useGetCurrentSession} from '@workspace/api-client-react';
import {Button} from '@/lib/utils';
import {getErrorMessage} from '@/lib/form-errors';
import {showAlert} from '@/lib/alerts';
import {PlanGate} from '@/components/plan-gate';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {Plus,Pause,Play,X,History,ChevronLeft,ChevronRight,RefreshCw} from 'lucide-react';

type Schedule={id:string;title:string;frequency:string;startDate:string;endDate:string|null;nextRun:string|null;status:string;retryAt:string|null;customerName:string;currency:string;totalAmount:string};
type Template={id:string;invoiceNumber:string;customerName:string;currency:string;totalAmount:string};
type Run={id:string;scheduledDate:string;status:string;attempts:number;error:string|null;executedAt:string;invoiceId:string|null;invoiceNumber:string|null};
const field='h-9 w-full min-w-0 border border-border rounded-md px-3 bg-background text-sm';
const button='h-9 gap-2 cursor-pointer disabled:cursor-not-allowed';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function Pager({page,total,setPage,busy}:{page:number;total:number;setPage:(p:number)=>void;busy:boolean}) {
 return <div className="flex items-center justify-between gap-2 border-t py-3 text-xs"><span>{total} records / Page {page} of {Math.max(1,Math.ceil(total/25))}</span><div className="flex gap-2"><Button className={button} variant="secondary" title="Previous page" aria-label="Previous page" disabled={busy||page<=1} onClick={()=>setPage(page-1)}><ChevronLeft size={16}/></Button><Button className={button} variant="secondary" title="Next page" aria-label="Next page" disabled={busy||page*25>=total} onClick={()=>setPage(page+1)}><ChevronRight size={16}/></Button></div></div>;
}
export function RecurringInvoicesPage(){
 const {data:session}=useGetCurrentSession();
 const org=session?.preferences?.currentOrganizationId||session?.organizations?.[0]?.organization.id||'';
 const membership=session?.organizations?.find(o=>o.organization.id===org),role=membership?.role||'';
 const branch=!['owner','admin'].includes(role)&&membership?.branchId?membership.branchId:session?.preferences?.currentBranchId||'';
 return org?<PlanGate organizationId={org} feature="recurring_invoices" moduleKey="sales"><RecurringWorkspace key={`${org}:${branch}`} org={org} branch={branch} canEdit={['owner','admin','accountant','sales'].includes(role)}/></PlanGate>:<p className="p-6 text-sm text-muted-foreground">Loading organization...</p>;
}
export function RecurringWorkspace({org,branch,canEdit}:{org:string;branch:string;canEdit:boolean}) {
 const client=useQueryClient(),prefix=['recurring-invoices',org,branch],base=`/api/organizations/${org}/recurring-invoices`;
 const [page,setPage]=useState(1),[status,setStatus]=useState('ALL'),[search,setSearch]=useState(''),[term,setTerm]=useState('');
 const [creating,setCreating]=useState(false),[creationKey,setCreationKey]=useState(''),[title,setTitle]=useState(''),[sourceId,setSourceId]=useState('');
 const [frequency,setFrequency]=useState('MONTHLY'),[start,setStart]=useState(today),[end,setEnd]=useState(''),[dueDays,setDueDays]=useState(30);
 const [templatePage,setTemplatePage]=useState(1),[templateSearch,setTemplateSearch]=useState(''),[templateTerm,setTemplateTerm]=useState('');
 const [historyId,setHistoryId]=useState(''),[historyPage,setHistoryPage]=useState(1),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{const timer=setTimeout(()=>{setTerm(search);setPage(1);},300);return()=>clearTimeout(timer);},[search]);
 useEffect(()=>{const timer=setTimeout(()=>{setTemplateTerm(templateSearch);setTemplatePage(1);setSourceId('');},300);return()=>clearTimeout(timer);},[templateSearch]);
 const request=<T,>(path:string,signal?:AbortSignal)=>customFetch<T>(base+path,{responseType:'json',signal,headers:branch?{'X-Branch-Id':branch}:{}});
 const schedules=useQuery({queryKey:[...prefix,'list',page,status,term],queryFn:({signal})=>request<{items:Schedule[];total:number}>(`?page=${page}&status=${status}&search=${encodeURIComponent(term)}`,signal),staleTime:30000,refetchInterval:30000,refetchOnWindowFocus:false});
 const templates=useQuery({queryKey:[...prefix,'templates',templatePage,templateTerm],queryFn:({signal})=>request<{items:Template[];total:number}>(`/templates?page=${templatePage}&search=${encodeURIComponent(templateTerm)}`,signal),enabled:creating,staleTime:60000});
 const history=useQuery({queryKey:[...prefix,'history',historyId,historyPage],queryFn:({signal})=>request<{items:Run[];total:number;template:{items:{description:string;quantity:string;unitPrice:string;taxCategory:string}[];currency:string}}>(`/${historyId}/history?page=${historyPage}`,signal),enabled:!!historyId,staleTime:15000,refetchInterval:historyId?30000:false});
 const mutate=async(path:string,body:unknown)=>{
  if(busy)return false;setBusy(true);setError('');
  try{await customFetch(base+path,{method:'POST',responseType:'json',headers:{'Content-Type':'application/json',...(branch?{'X-Branch-Id':branch}:{})},body:JSON.stringify(body)});await client.invalidateQueries({queryKey:prefix});return true;}
  catch(e){setError(getErrorMessage(e,'Schedule operation failed.'));return false;}finally{setBusy(false);}
 };
 return <main className="p-4 md:p-6 space-y-5 max-w-7xl mx-auto">
  <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-xl font-semibold">Recurring Invoices</h1><p className="text-xs text-muted-foreground">Asia/Riyadh / Draft generation</p></div><div className="flex gap-2"><Button className={button} variant="secondary" title="Refresh schedules" aria-label="Refresh schedules" disabled={busy||schedules.isFetching} onClick={()=>void client.invalidateQueries({queryKey:prefix})}><RefreshCw size={16}/></Button><Button className={button} disabled={!canEdit||busy} onClick={()=>{setCreationKey(crypto.randomUUID());setTitle('');setSourceId('');setStart(today());setEnd('');setFrequency('MONTHLY');setDueDays(30);setCreating(true);setError('');}}><Plus size={16}/>New Schedule</Button></div></header>
  {error&&<p role="alert" className="text-sm text-destructive border-l-2 border-destructive pl-3">{error}</p>}
  {creating&&<form className="border-y py-5 space-y-4" onSubmit={async e=>{e.preventDefault();if(await mutate('',{creationKey,title,sourceInvoiceId:sourceId,frequency,startDate:start,endDate:end||null,dueDays}))setCreating(false);}}>
   <div className="flex justify-between items-center"><h2 className="text-base font-semibold">New Schedule</h2><Button type="button" className={button} variant="secondary" title="Close schedule form" aria-label="Close schedule form" disabled={busy} onClick={()=>setCreating(false)}><X size={16}/></Button></div>
   <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
    <label className="text-xs space-y-1">Name<input className={field} required maxLength={150} value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <label className="text-xs space-y-1">Frequency<select className={field+' cursor-pointer'} value={frequency} onChange={e=>setFrequency(e.target.value)}>{['DAILY','WEEKLY','MONTHLY','QUARTERLY','YEARLY'].map(f=><option key={f}>{f}</option>)}</select></label>
    <label className="text-xs space-y-1">Start date<input className={field} required type="date" min="2000-01-01" max="2099-12-31" value={start} onChange={e=>setStart(e.target.value)}/></label>
    <label className="text-xs space-y-1">End date<input className={field} type="date" min={start} max="2099-12-31" value={end} onChange={e=>setEnd(e.target.value)}/></label>
    <label className="text-xs space-y-1">Payment terms (days)<input className={field} required type="number" min={0} max={365} step={1} value={dueDays} onChange={e=>setDueDays(Number(e.target.value))}/></label>
   </div>
   <div className="grid sm:grid-cols-2 gap-4"><label className="text-xs space-y-1">Search invoice templates<input className={field} value={templateSearch} onChange={e=>setTemplateSearch(e.target.value)}/></label><label className="text-xs space-y-1">Invoice template<select className={field+' cursor-pointer'} required value={sourceId} onChange={e=>setSourceId(e.target.value)}><option value="">{templates.isLoading?'Loading templates...':'Select invoice'}</option>{templates.data?.items.map(t=><option key={t.id} value={t.id}>{t.invoiceNumber} / {t.customerName} / {t.totalAmount} {t.currency}</option>)}</select></label></div>
   {templates.isError&&<p role="alert" className="text-sm text-destructive">{getErrorMessage(templates.error)}</p>}
   {!templates.isLoading&&!templates.isError&&!templates.data?.items.length&&<p className="text-sm text-muted-foreground">No invoice templates in this branch.</p>}
   {sourceId&&<Link href={`/finance/invoices/${sourceId}`} className="text-sm text-primary underline cursor-pointer" target="_blank" rel="noopener noreferrer">View customer and invoice lines</Link>}
   <Pager page={templatePage} total={templates.data?.total||0} setPage={p=>{setTemplatePage(p);setSourceId('');}} busy={templates.isFetching||busy}/>
   <Button type="submit" className={button} disabled={!canEdit||busy||!sourceId||!title.trim()}>{busy?'Saving...':'Create Schedule'}</Button>
  </form>}
  <div className="flex flex-wrap gap-3"><select aria-label="Schedule status" className={field+' sm:w-44 cursor-pointer'} value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}>{['ALL','ACTIVE','PAUSED','CANCELLED','COMPLETED'].map(s=><option key={s}>{s}</option>)}</select><input aria-label="Search schedules" placeholder="Search schedules" className={field+' sm:w-72'} value={search} onChange={e=>setSearch(e.target.value)}/></div>
  {schedules.isError?<p role="alert" className="text-sm text-destructive">{getErrorMessage(schedules.error)}</p>:<div className="overflow-x-auto" aria-busy={schedules.isFetching}><table className="w-full min-w-[800px] text-xs"><thead className="bg-muted/40"><tr>{['Schedule / Customer','Frequency','Amount','Next run','Status','Actions'].map(h=><th key={h} className="p-3 text-left font-medium">{h}</th>)}</tr></thead><tbody className="divide-y">{schedules.data?.items.map(s=><tr key={s.id}><td className="p-3 max-w-64 break-words"><strong>{s.title}</strong><p className="text-muted-foreground">{s.customerName}</p><p>{s.startDate} / {s.endDate||'No end date'}</p></td><td className="p-3">{s.frequency}</td><td className="p-3 whitespace-nowrap tabular-nums">{s.totalAmount} {s.currency}</td><td className="p-3 whitespace-nowrap">{s.nextRun||'-'}</td><td className="p-3">{s.status}{s.retryAt&&<p className="text-amber-700">Retry pending</p>}</td><td className="p-3"><div className="flex gap-1"><Button className={button} variant="secondary" title="Execution history" aria-label={`History for ${s.title}`} onClick={()=>{setHistoryId(s.id);setHistoryPage(1);}}><History size={16}/></Button>{['ACTIVE','PAUSED'].includes(s.status)&&<><Button className={button} variant="secondary" title={s.status==='ACTIVE'?'Pause schedule':'Resume schedule'} aria-label={s.status==='ACTIVE'?'Pause schedule':'Resume schedule'} disabled={!canEdit||busy} onClick={()=>void mutate(`/${s.id}/state`,{action:s.status==='ACTIVE'?'pause':'resume'})}>{s.status==='ACTIVE'?<Pause size={16}/>:<Play size={16}/>}</Button><Button className={button} variant="secondary" title="Cancel schedule" aria-label="Cancel schedule" disabled={!canEdit||busy} onClick={async()=>{if(await showAlert.confirm('Cancel this recurring schedule?','Existing invoices will remain unchanged.'))await mutate(`/${s.id}/state`,{action:'cancel'});}}><X size={16}/></Button></>}</div></td></tr>)}{!schedules.data?.items.length&&<tr><td colSpan={6} className="p-10 text-center text-muted-foreground">{schedules.isLoading?'Loading schedules...':'No recurring schedules in this view.'}</td></tr>}</tbody></table></div>}
  <Pager page={page} total={schedules.data?.total||0} setPage={setPage} busy={schedules.isFetching||busy}/>
  <Dialog open={!!historyId} onOpenChange={open=>{if(!open)setHistoryId('');}}><DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>Execution History</DialogTitle><DialogDescription>Asia/Riyadh</DialogDescription></DialogHeader>
   {history.isError?<p role="alert" className="text-sm text-destructive">{getErrorMessage(history.error)}</p>:<div className="overflow-x-auto"><table className="w-full min-w-[560px] text-xs"><thead><tr>{['Scheduled date','Result','Attempts','Invoice / Error'].map(h=><th className="p-2 text-left" key={h}>{h}</th>)}</tr></thead><tbody className="divide-y">{history.data?.items.map(r=><tr key={r.id}><td className="p-2 whitespace-nowrap">{r.scheduledDate}</td><td className="p-2">{r.status}<p className="text-muted-foreground">{new Date(r.executedAt).toLocaleString('en-GB',{timeZone:'Asia/Riyadh'})}</p></td><td className="p-2">{r.attempts}</td><td className="p-2 max-w-64 break-words">{r.invoiceId?<Link className="text-primary underline cursor-pointer" href={`/finance/invoices/${r.invoiceId}`}>{r.invoiceNumber}</Link>:r.error}</td></tr>)}{!history.data?.items.length&&<tr><td className="p-8 text-center" colSpan={4}>{history.isLoading?'Loading history...':'No executions yet.'}</td></tr>}</tbody></table></div>}
   <Pager page={historyPage} total={history.data?.total||0} setPage={setHistoryPage} busy={history.isFetching}/>
  </DialogContent></Dialog>
 </main>;
}
