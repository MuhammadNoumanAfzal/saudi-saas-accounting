import {useEffect,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Link} from 'wouter';
import {customFetch,useGetCurrentSession} from '@workspace/api-client-react';
import {Button} from '@/lib/utils';
import {showAlert} from '@/lib/alerts';
import {getErrorMessage} from '@/lib/form-errors';
import {PlanGate} from '@/components/plan-gate';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {Send,RefreshCw,History,Download,ChevronLeft,ChevronRight} from 'lucide-react';
type Row={id:string;invoiceId?:string;invoiceNumber:string;customerName:string;totalAmount:string;currency:string;state?:string;attempts?:number;error?:string;validation?:any};
type Job={id:string;createdAt:string;mode:string;counts:Record<string,number>};
const field='h-9 border border-border rounded-xl px-3 text-xs bg-background text-foreground min-w-0 focus:outline-none focus:border-primary';
const button='h-9 gap-1.5 rounded-xl text-xs font-bold cursor-pointer disabled:cursor-not-allowed';
function Pager({page,total,onChange}:{page:number;total:number;onChange:(p:number)=>void}){
 return <div className="flex justify-between items-center border-t py-3 text-xs"><span>{total} records / Page {page}</span><div className="flex gap-2"><Button variant="secondary" className={button} aria-label="Previous page" title="Previous page" disabled={page<=1} onClick={()=>onChange(page-1)}><ChevronLeft size={16}/></Button><Button variant="secondary" className={button} aria-label="Next page" title="Next page" disabled={page*25>=total} onClick={()=>onChange(page+1)}><ChevronRight size={16}/></Button></div></div>;
}
export function ZatcaBulkPage(){
 const {data:session}=useGetCurrentSession(),org=session?.preferences?.currentOrganizationId||session?.organizations?.[0]?.organization.id||'';
 const membership=session?.organizations?.find(o=>o.organization.id===org),role=membership?.role||'';
 const branch=!['owner','admin'].includes(role)&&membership?.branchId?membership.branchId:session?.preferences?.currentBranchId||'';
 return org?<PlanGate organizationId={org} feature="bulk_zatca" moduleKey="zatca"><ZatcaBulkWorkspace key={org+branch} org={org} branch={branch} role={role}/></PlanGate>:<p className="p-6">Loading organization...</p>;
}
export function ZatcaBulkWorkspace({org,branch,role}:{org:string;branch:string;role:string}){
 const cache=useQueryClient(),base=`/api/organizations/${org}/zatca/bulk`;
 const [env,setEnv]=useState('production'),[tab,setTab]=useState('invoices'),[page,setPage]=useState(1),[jobPage,setJobPage]=useState(1),[itemPage,setItemPage]=useState(1);
 const [search,setSearch]=useState(''),[term,setTerm]=useState(''),[selected,setSelected]=useState<string[]>([]),[key,setKey]=useState(()=>crypto.randomUUID());
 const [job,setJob]=useState(''),[item,setItem]=useState<Row|null>(null),[logPage,setLogPage]=useState(1),[reason,setReason]=useState(''),[ack,setAck]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const prefix=['zatca-bulk',org,branch,env],canEdit=['owner','admin','accountant','sales'].includes(role);
 useEffect(()=>{const timer=setTimeout(()=>{setTerm(search);setPage(1);},300);return()=>clearTimeout(timer);},[search]);
 const request=<T,>(path:string,signal?:AbortSignal)=>customFetch<T>(base+path,{responseType:'json',signal,headers:branch?{'X-Branch-Id':branch}:{}});
 const candidates=useQuery({queryKey:[...prefix,'candidates',page,term],queryFn:({signal})=>request<{items:Row[];total:number}>(`/candidates?envMode=${env}&page=${page}&search=${encodeURIComponent(term)}`,signal),enabled:tab==='invoices',staleTime:30000,refetchOnWindowFocus:false});
 const jobs=useQuery({queryKey:[...prefix,'jobs',jobPage],queryFn:({signal})=>request<{items:Job[];total:number}>(`/jobs?envMode=${env}&page=${jobPage}`,signal),enabled:tab==='jobs',staleTime:10000,refetchInterval:query=>tab==='jobs'&&query.state.data?.items.some(j=>Object.entries(j.counts||{}).some(([s,n])=>n>0&&['QUEUED','PREPARING','READY','SENDING','RETRY','RECEIVED'].includes(s)))?15000:false,refetchOnWindowFocus:false});
 const progress=useQuery({queryKey:[...prefix,'items',job,itemPage],queryFn:({signal})=>request<{items:Row[];total:number}>(`/jobs/${job}?page=${itemPage}`,signal),enabled:tab==='jobs'&&!!job,staleTime:5000,refetchInterval:query=>query.state.data?.items.some(r=>['QUEUED','PREPARING','READY','SENDING','RETRY','RECEIVED'].includes(r.state||''))?5000:false,refetchOnWindowFocus:false});
 const logs=useQuery({queryKey:[...prefix,'logs',item?.id,logPage],queryFn:({signal})=>request<{items:any[];total:number}>(`/items/${item!.id}/logs?page=${logPage}`,signal),enabled:!!item,staleTime:10000});
 async function mutate(path:string,body:any){
  if(busy)return;setBusy(true);setError('');
  try{const result=await customFetch<any>(base+path,{method:'POST',responseType:'json',headers:{'Content-Type':'application/json',...(branch?{'X-Branch-Id':branch}:{})},body:JSON.stringify(body)});await cache.invalidateQueries({queryKey:prefix});return result;}
  catch(e){setError(getErrorMessage(e,'Submission operation failed.'));}finally{setBusy(false);}
 }
 const list=tab==='invoices'?candidates:jobs;
 return <main className="max-w-7xl mx-auto space-y-6 fade-up pb-16">
  <header className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 px-1">
   <div className="space-y-1">
    <Link href="/settings/zatca" className="text-xs font-semibold text-primary hover:underline cursor-pointer">← Back to ZATCA Settings</Link>
    <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">Bulk ZATCA Submissions</h1>
   </div>
   <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 bg-muted/70 p-1 rounded-xl border border-border/60 shrink-0 w-full sm:w-auto">
    {(['production','simulation','sandbox'] as const).map(mode=>(
     <button key={mode} type="button" disabled={busy} onClick={()=>{setEnv(mode);setSelected([]);setKey(crypto.randomUUID());setJob('');setItem(null);setPage(1);setJobPage(1);}} className={'px-2 sm:px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer capitalize text-center '+(env===mode?'bg-card text-primary shadow-xs border border-border/50':'text-muted-foreground hover:text-foreground')}>{mode}</button>
    ))}
   </div>
  </header>

  <div className="rounded-2xl bg-card border border-border shadow-xs p-3.5 sm:p-5 space-y-4 sm:space-y-5">
   <div role="tablist" aria-label="Submission views" className="grid grid-cols-2 sm:inline-flex p-1 rounded-xl bg-muted/60 border border-border/60 w-full sm:w-auto">
    {['invoices','jobs'].map(t=><button role="tab" aria-selected={tab===t} key={t} className={'px-3 sm:px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap '+(tab===t?'bg-card text-foreground shadow-xs border border-border/50':'text-muted-foreground hover:text-foreground')} onClick={()=>setTab(t)}>{t==='invoices'?'Eligible Invoices':'Submission Jobs'}</button>)}
   </div>
   {error&&<p role="alert" className="text-xs font-semibold text-destructive break-words">{error}</p>}
   {tab==='invoices'&&<div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2.5 sm:gap-3"><input aria-label="Search invoices" placeholder="Search invoice # or customer..." className={field+' w-full sm:w-72'} value={search} onChange={e=>setSearch(e.target.value)}/><Button className={button+' btn-primary px-4 w-full sm:w-auto justify-center'} disabled={!canEdit||busy||!selected.length} onClick={async()=>{const ok=await showAlert.confirm(`Submit ${selected.length} invoice(s) to ZATCA (${env})?`,'Confirm Bulk ZATCA Submission','Yes, Submit','Cancel');if(!ok)return;const r=await mutate('/jobs',{invoiceIds:selected,envMode:env,creationKey:key});if(r){showAlert.toast('Invoices queued for ZATCA submission!','success');setSelected([]);setKey(crypto.randomUUID());setJob(r.id);setItemPage(1);setTab('jobs');}}}><Send size={14}/>{busy?'Queuing...':`Queue ${selected.length} / 50`}</Button></div>}
   {list.isLoading?<p className="py-8 text-center text-xs text-muted-foreground">Loading...</p>:list.isError?<p role="alert" className="py-6 text-xs text-destructive">{getErrorMessage(list.error)}</p>:!list.data?.items.length?<p className="py-10 text-center text-xs text-muted-foreground">{tab==='invoices'?'No eligible invoices in this environment.':'No submission jobs in this environment.'}</p>:tab==='invoices'?<>
    <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-xs"><thead className="text-[11px] uppercase text-muted-foreground border-b border-border"><tr><th className="p-3 text-left">Select</th><th className="p-3 text-left">Invoice</th><th className="p-3 text-left">Customer</th><th className="p-3 text-right">Amount</th></tr></thead><tbody className="divide-y divide-border/60">{candidates.data?.items.map(r=><tr key={r.id} className="hover:bg-muted/20"><td className="p-3"><input type="checkbox" aria-label={'Select '+r.invoiceNumber} className="cursor-pointer h-4 w-4 accent-primary" disabled={!canEdit||busy||selected.length>=50&&!selected.includes(r.id)} checked={selected.includes(r.id)} onChange={e=>{setSelected(e.target.checked?[...selected,r.id]:selected.filter(id=>id!==r.id));setKey(crypto.randomUUID());}}/></td><td className="p-3 font-bold"><Link className="text-primary hover:underline cursor-pointer" href={'/finance/invoices/'+r.id}>{r.invoiceNumber}</Link></td><td className="p-3 font-medium text-foreground">{r.customerName}</td><td className="p-3 text-right font-bold tabular-nums">{r.totalAmount} {r.currency}</td></tr>)}</tbody></table></div><Pager page={page} total={candidates.data?.total||0} onChange={setPage}/></>:<>
    <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-xs"><thead><tr className="border-b border-border text-[11px] uppercase text-muted-foreground"><th className="p-3 text-left">Created</th><th className="p-3 text-left">Progress</th><th className="p-3 text-right">History</th></tr></thead><tbody className="divide-y divide-border/60">{jobs.data?.items.map(j=><tr key={j.id} className="hover:bg-muted/20"><td className="p-3 font-medium">{new Date(j.createdAt).toLocaleString()}<span className="block text-[11px] text-muted-foreground">{j.mode}</span></td><td className="p-3"><div className="flex flex-wrap gap-x-4 gap-y-1">{Object.entries(j.counts||{}).map(([s,n])=><span key={s} className={'text-xs font-semibold '+(s==='ACCEPTED'?'text-emerald-700':s==='UNCERTAIN'||s==='REJECTED'?'text-destructive':'')}>{s}: {n}</span>)}</div></td><td className="p-3 text-right"><Button className={button} variant="secondary" aria-label="Open job" title="Open job" onClick={()=>{setJob(j.id);setItemPage(1);}}><History size={15}/></Button></td></tr>)}</tbody></table></div><Pager page={jobPage} total={jobs.data?.total||0} onChange={setJobPage}/></>}
  </div>
  {tab==='jobs'&&job&&<section className="border-t pt-4 space-y-3"><h2 className="text-base font-semibold">Invoice Progress</h2>{progress.isLoading?<p className="text-sm">Loading progress...</p>:progress.isError?<p role="alert" className="text-destructive text-sm">{getErrorMessage(progress.error)}</p>:<><div className="divide-y">{progress.data?.items.map(r=><div key={r.id} className="py-3 flex gap-3 justify-between items-start"><div className="min-w-0"><Link className="text-primary underline text-sm cursor-pointer" href={'/finance/invoices/'+r.invoiceId}>{r.invoiceNumber}</Link><p className={'text-xs mt-1 '+(r.state==='ACCEPTED'?'text-emerald-700':'text-muted-foreground')}>{r.state} / {r.attempts} attempts</p>{r.error&&<p className="text-xs break-words mt-1">{r.error}</p>}</div><Button className={button+' shrink-0'} variant="secondary" title="Validation and attempt logs" aria-label={'Logs for '+r.invoiceNumber} onClick={()=>{setItem(r);setLogPage(1);setReason('');setAck(false);}}><History size={16}/></Button></div>)}</div><Pager page={itemPage} total={progress.data?.total||0} onChange={setItemPage}/></>}</section>}
  <Dialog open={!!item} onOpenChange={open=>{if(!open)setItem(null);}}><DialogContent className="w-[92vw] sm:w-full max-w-2xl max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>{item?.invoiceNumber} / {item?.state}</DialogTitle><DialogDescription>Validation and submission attempts</DialogDescription></DialogHeader>
   <Button variant="secondary" className={button} disabled={busy||!item?.attempts} onClick={async()=>{
    if(!item)return;setBusy(true);setError('');
    try{const artifact=await request<{xml:string}>('/items/'+item.id+'/artifact');const url=URL.createObjectURL(new Blob([artifact.xml],{type:'application/xml;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=(item.invoiceNumber||'invoice').replace(/[^a-zA-Z0-9_-]/g,'_')+'.xml';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
    catch(e){setError(getErrorMessage(e));}finally{setBusy(false);}
   }}><Download size={16}/>Download Stored XML</Button>
   {error&&<p role="alert" className="text-sm text-destructive break-words">{error}</p>}
   {logs.isLoading?<p className="text-sm">Loading attempts...</p>:logs.isError?<p role="alert" className="text-sm text-destructive">{getErrorMessage(logs.error)}</p>:<><div className="divide-y">{logs.data?.items.map(l=><div key={l.id} className="py-3 space-y-2 text-xs"><p>{new Date(l.submittedAt).toLocaleString()} / HTTP {l.httpStatus||'-'} / {l.status}</p>{l.error&&<p className="break-words">{l.error}</p>}{['errorMessages','warningMessages','infoMessages'].flatMap(k=>(l.response?.validationResults?.[k]||[]).map((m:any,i:number)=><p className={k==='errorMessages'?'text-destructive':'text-muted-foreground'} key={k+i}>{m.code}: {m.message}</p>))}{l.recoveryReason&&<p>Recovery: {l.recoveryReason}</p>}</div>)}</div>{!logs.data?.items.length&&<p className="text-sm text-muted-foreground">No gateway attempt has been made.</p>}<Pager page={logPage} total={logs.data?.total||0} onChange={setLogPage}/></>}
   {canEdit&&item&&(['BLOCKED','REJECTED'].includes(item.state||'')||item.state==='UNCERTAIN'&&['owner','admin'].includes(role))&&<form className="space-y-3 border-t pt-3" onSubmit={async e=>{e.preventDefault();const r=await mutate('/items/'+item.id+'/retry',{action:item.state==='UNCERTAIN'?'recover':'retry',reason,acknowledge:ack});if(r)setItem(null);}}><label className="block text-xs space-y-1">Retry/recovery reason<textarea required minLength={5} maxLength={1000} className="w-full border rounded-md p-2 text-sm" value={reason} onChange={e=>setReason(e.target.value)}/></label>{item.state==='UNCERTAIN'&&<label className="flex items-start gap-2 text-xs"><input required type="checkbox" className="cursor-pointer mt-0.5" checked={ack} onChange={e=>setAck(e.target.checked)}/>I reviewed the uncertain outcome and authorize replay of the exact original payload within the guarded duplicate window.</label>}<Button className={button} disabled={busy||reason.trim().length<5||item.state==='UNCERTAIN'&&!ack} type="submit">{item.state==='UNCERTAIN'?'Authorize Recovery':'Retry After Correction'}</Button></form>}
  </DialogContent></Dialog>
 </main>;
}
