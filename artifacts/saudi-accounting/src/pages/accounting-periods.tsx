import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { customFetch, useGetCurrentSession } from '@workspace/api-client-react';
import { Button } from '@/lib/utils';
import { getErrorMessage } from '@/lib/form-errors';
import { exactReportAmount } from '@/lib/report-money';
import { ChevronLeft, ChevronRight, Plus, RefreshCw, X, Check, LockKeyhole, Unlock } from 'lucide-react';

type Period = { id:string;name:string;start_date:string;end_date:string;status:'OPEN'|'REVIEWED'|'CLOSED';version:number;branch_id:string|null };
type Event = { id:string;action:string;actor_id:string;actor_role:string;reason:string;created_at:string;version:number };
type Detail = { period:Period;history:{items:Event[];total:number};checklist:{unreconciled:{currency:string;count:number;balance:string}[];failedZatca:number;uncertainZatca:number;failedRecurring:number;draftJournals:number;legacyJournals:number} };
const field='h-9 w-full min-w-0 rounded-md border border-border bg-background px-3 text-sm';
const button='h-9 gap-2 cursor-pointer disabled:cursor-not-allowed';
export function AccountingPeriodsPage(){
 const {data:session}=useGetCurrentSession();
 const org=session?.preferences?.currentOrganizationId||session?.organizations?.[0]?.organization.id||'';
 const member=session?.organizations?.find(o=>o.organization.id===org),role=member?.role||'';
 const branch=!['owner','admin'].includes(role)&&member?.branchId?member.branchId:session?.preferences?.currentBranchId||'';
 return org?<AccountingPeriodsWorkspace key={org+':'+branch} org={org} branch={branch} role={role} allowAll={['owner','admin'].includes(role)||!member?.branchId}/>:<p role="status" className="p-6">Loading organization...</p>;
}
export function AccountingPeriodsWorkspace({org,branch,role,allowAll}:{org:string;branch:string;role:string;allowAll:boolean}){
 const client=useQueryClient(),[scope,setScope]=useState(branch||'all'),[page,setPage]=useState(1),[selected,setSelected]=useState(''),[historyPage,setHistoryPage]=useState(1);
 const [form,setForm]=useState(false),[name,setName]=useState(''),[start,setStart]=useState(''),[end,setEnd]=useState(''),[reason,setReason]=useState(''),[ack,setAck]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const retry=useRef({signature:'',key:''});
 const prefix=['accounting-periods',org,scope],base=`/api/organizations/${org}/accounting/periods`,params=`branchId=${scope}&pageSize=25`;
 const headers:Record<string,string>=scope==='all'?{}:{'X-Branch-Id':scope};
 const request=<T,>(path:string,signal?:AbortSignal)=>customFetch<T>(base+path,{responseType:'json',headers,signal});
 const list=useQuery({queryKey:[...prefix,'list',page],queryFn:({signal})=>request<{items:Period[];total:number}>(`?${params}&page=${page}`,signal),staleTime:15000,refetchOnWindowFocus:false});
 const detail=useQuery({queryKey:[...prefix,'detail',selected,historyPage],queryFn:({signal})=>request<Detail>(`/${selected}?${params}&page=${historyPage}`,signal),enabled:!!selected,staleTime:10000,refetchOnWindowFocus:false});
 const createAllowed=['owner','accountant'].includes(role);
 const action=async(kind:'create'|'review'|'close'|'reopen')=>{
  if(busy)return;
  const body=kind==='create'?{name,startDate:start,endDate:end,reason}:{version:detail.data?.period.version,reason,acknowledgeWarnings:ack};
  const signature=JSON.stringify({org,scope,kind,selected,body});
  if(retry.current.signature!==signature)retry.current={signature,key:crypto.randomUUID()};
  setBusy(true);setError('');
  try {
   const result=await customFetch<Period>(base+(kind==='create'?'':`/${selected}/${kind}`)+`?${params}`,{method:'POST',responseType:'json',headers:{...headers,'Content-Type':'application/json','Idempotency-Key':retry.current.key},body:JSON.stringify(body)});
   retry.current={signature:'',key:''};setForm(false);setReason('');setAck(false);setSelected(result.id);setHistoryPage(1);
   await client.invalidateQueries({queryKey:prefix});
   await client.invalidateQueries({queryKey:['journal-period',org]});
  } catch(e){setError(getErrorMessage(e,'Period action failed. Refresh and retry; no partial changes were saved.'));}
  finally {setBusy(false);}
 };
 const pagination=(current:number,total:number,change:(n:number)=>void,loading:boolean)=><div className="flex justify-end items-center gap-2 text-xs py-3"><span>{total} records / Page {current}</span><Button className={button} variant="secondary" title="Previous page" aria-label="Previous page" disabled={current===1||loading} onClick={()=>change(current-1)}><ChevronLeft size={16}/></Button><Button className={button} variant="secondary" title="Next page" aria-label="Next page" disabled={current*25>=total||loading} onClick={()=>change(current+1)}><ChevronRight size={16}/></Button></div>;
 const p=detail.data?.period,c=detail.data?.checklist;
 const actionable=p&&((p.status==='OPEN'&&role==='accountant')||(p.status==='REVIEWED'&&role==='owner')||(p.status==='CLOSED'&&role==='owner'));
 const warnings=!!c&&(c.unreconciled.length>0||!!(c.failedZatca||c.uncertainZatca||c.failedRecurring||c.draftJournals||c.legacyJournals));
 return <main className="max-w-7xl mx-auto p-4 md:p-6 space-y-5">
  <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-semibold">Accounting Periods</h1><div className="flex gap-2"><Button className={button} variant="secondary" title="Refresh periods" aria-label="Refresh periods" onClick={()=>void client.invalidateQueries({queryKey:prefix})}><RefreshCw size={16}/></Button>{createAllowed&&<Button className={button} disabled={busy} onClick={()=>{setForm(!form);setError('');setReason('');}}><Plus size={16}/>New period</Button>}</div></header>
  <label className="block text-xs max-w-sm">Scope<select className={field+' mt-1 cursor-pointer'} value={scope} disabled={busy} onChange={e=>{setScope(e.target.value);setPage(1);setSelected('');setForm(false);setError('');setReason('');setAck(false);}}>{branch&&<option value={branch}>Current branch</option>}{allowAll&&<option value="all">Organization-wide</option>}</select></label>
  {error&&<p role="alert" className="text-sm text-destructive break-words">{error}</p>}
  {form&&<form className="border-y py-4 space-y-3" onSubmit={e=>{e.preventDefault();void action('create');}}><h2 className="text-base font-semibold">New Period</h2><div className="grid sm:grid-cols-3 gap-3"><label className="text-xs">Name<input className={field+' mt-1'} value={name} onChange={e=>setName(e.target.value)} required maxLength={100}/></label><label className="text-xs">Start date<input className={field+' mt-1'} type="date" value={start} onChange={e=>setStart(e.target.value)} required/></label><label className="text-xs">End date<input className={field+' mt-1'} type="date" min={start} value={end} onChange={e=>setEnd(e.target.value)} required/></label></div><label className="block text-xs">Definition reason<textarea className="w-full mt-1 border rounded-md p-3 text-sm bg-background" value={reason} onChange={e=>setReason(e.target.value)} required minLength={5} maxLength={1000}/></label><Button type="submit" className={button} disabled={busy||reason.trim().length<5}><Check size={16}/>Create</Button></form>}
  {list.isPending?<p role="status">Loading periods...</p>:list.isError?<p role="alert" className="text-sm text-destructive">{getErrorMessage(list.error,'Periods could not be loaded.')}</p>:<>
   <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="border-b text-xs text-muted-foreground"><tr>{['Period','Dates','Scope','Status',''].map((v,i)=><th key={i} className="text-left px-2 py-3 whitespace-nowrap">{v}</th>)}</tr></thead><tbody>{list.data?.items.map(row=><tr key={row.id} className="border-b"><td className="p-2 break-words max-w-64">{row.name}</td><td className="p-2 whitespace-nowrap">{String(row.start_date).slice(0,10)} / {String(row.end_date).slice(0,10)}</td><td className="p-2">{row.branch_id?'Branch':'Organization'}</td><td className="p-2">{row.status}</td><td className="p-2"><Button className={button} variant="secondary" disabled={busy} onClick={()=>{setSelected(row.id);setHistoryPage(1);setForm(false);setReason('');setAck(false);setError('');}}>Review</Button></td></tr>)}</tbody></table></div>
   {!list.data?.items.length&&<p className="py-6 text-sm text-muted-foreground">No periods defined. Posting is blocked until an open financial year or period covering your transaction dates is created.</p>}{pagination(page,Number(list.data?.total||0),setPage,list.isFetching)}
  </>}
  {selected&&<section className="border-t py-4 space-y-4"><header className="flex justify-between items-center gap-3"><h2 className="text-base font-semibold break-words">{p?.name||'Period'}</h2><Button className={button} variant="secondary" title="Close detail" aria-label="Close detail" disabled={busy} onClick={()=>setSelected('')}><X size={16}/></Button></header>
   {detail.isPending?<p role="status">Loading checklist...</p>:detail.isError?<p role="alert" className="text-destructive text-sm">{getErrorMessage(detail.error,'Checklist could not be loaded.')}</p>:p&&c&&<>
    <div className="flex flex-wrap gap-4 text-sm"><span>Status: <strong>{p.status}</strong></span><span>Version: {p.version}</span><span>Accountant review / Owner close and reopen</span></div>
    <h3 className="text-sm font-semibold">Close Checklist</h3>
    <dl className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">{[['Failed ZATCA jobs',c.failedZatca],['Uncertain ZATCA jobs',c.uncertainZatca],['Failed recurring runs',c.failedRecurring],['Draft journals',c.draftJournals],['Legacy status journals',c.legacyJournals]].map(([label,value])=><div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-mono mt-1">{value}</dd></div>)}</dl>
    {c.unreconciled.map(row=><p key={row.currency} className="text-sm break-words">Unreconciled: {row.count} movements / <span className="font-mono">{exactReportAmount(row.balance)} {row.currency}</span></p>)}
    {actionable&&!form&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();void action(p.status==='OPEN'?'review':p.status==='REVIEWED'?'close':'reopen');}}><label className="block text-xs">Required reason<textarea className="mt-1 w-full rounded-md border p-3 text-sm bg-background" minLength={5} maxLength={1000} required value={reason} onChange={e=>setReason(e.target.value)}/></label>{p.status==='REVIEWED'&&warnings&&<label className="flex gap-2 text-sm items-start cursor-pointer"><input type="checkbox" className="mt-1" checked={ack} onChange={e=>setAck(e.target.checked)} required/>I reviewed and accept the advisory checklist warnings.</label>}<Button type="submit" className={button} disabled={busy||detail.isFetching||reason.trim().length<5||(p.status==='REVIEWED'&&warnings&&!ack)}>{p.status==='OPEN'?<Check size={16}/>:p.status==='REVIEWED'?<LockKeyhole size={16}/>:<Unlock size={16}/>}{busy?'Saving...':p.status==='OPEN'?'Review definition':p.status==='REVIEWED'?'Close period':'Reopen period'}</Button></form>}
    <h3 className="text-sm font-semibold">Audit History</h3><ol className="divide-y">{detail.data?.history.items.map(event=><li key={event.id} className="py-3 text-sm space-y-1"><div className="flex flex-wrap gap-2"><strong>{event.action}</strong><span>{event.actor_role}</span><time className="text-xs text-muted-foreground">{new Date(event.created_at).toLocaleString('en-GB',{timeZone:'Asia/Riyadh'})} / Riyadh</time></div><p className="break-words">{event.reason}</p><p className="text-xs text-muted-foreground break-all">Actor: {event.actor_id} / Version {event.version}</p></li>)}</ol>{pagination(historyPage,Number(detail.data?.history.total||0),setHistoryPage,detail.isFetching)}
   </>}
  </section>}
 </main>;
}
