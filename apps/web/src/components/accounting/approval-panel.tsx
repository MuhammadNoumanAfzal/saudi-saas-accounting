import {useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {customFetch,useGetCurrentSession} from '@workspace/api-client-react';
import {usePlanAccess} from '@/hooks/use-plan-access';
import {Button} from '@/lib/utils';
import {getErrorMessage} from '@/lib/form-errors';
import {useJournalPeriod} from '@/hooks/use-journal-period';
import {Check,Send,X,BookCheck,ChevronLeft,ChevronRight,RefreshCw} from 'lucide-react';

export type ApprovalDetail={required:boolean;document:{status:string;number:string;entry_date?:string;posting_date?:string};request:null|{id:string;status:string;approver_ids:string[];approved_by:string[];requester_id:string;creator_id:string;prevent_self:boolean};events:{id:string;action:string;actor_id:string|null;reason:string|null;created_at:string}[];total:number};
const button='h-9 gap-2 cursor-pointer disabled:cursor-not-allowed';
export function DocumentApproval({org,kind,id,onPosted}:{org:string;kind:'BILL'|'JOURNAL';id:string;onPosted?:()=>void}){
 const {data:session}=useGetCurrentSession(),plan=usePlanAccess(org);
 const membership=session?.organizations?.find(o=>o.organization.id===org),role=membership?.role||'';
 const branch=!['owner','admin'].includes(role)&&membership?.branchId?membership.branchId:session?.preferences?.currentBranchId||'';
 const actor=session?.user?.id||'';
 if(!plan.data?.features.includes('approval_workflows')||!['owner','admin','accountant',...(kind==='BILL'?['purchasing']:[])].includes(role))return null;
 return <ApprovalPanel key={`${org}:${branch}:${kind}:${id}`} org={org} branch={branch} kind={kind} id={id} actor={actor} canApprove={['owner','admin','accountant'].includes(role)} onPosted={onPosted}/>;
}
export function ApprovalPanel({org,branch,kind,id,actor,canApprove,onPosted}:{org:string;branch:string;kind:'BILL'|'JOURNAL';id:string;actor:string;canApprove:boolean;onPosted?:()=>void}){
 const client=useQueryClient(),[page,setPage]=useState(1),[busy,setBusy]=useState(false),[error,setError]=useState(''),[rejecting,setRejecting]=useState(false),[reason,setReason]=useState('');
 const base=`/api/organizations/${org}/approvals/${kind}/${id}`;
 const headers:Record<string,string>=branch?{'X-Branch-Id':branch}:{};
 const detail=useQuery({queryKey:['document-approval',org,branch,kind,id,page],queryFn:({signal})=>customFetch<ApprovalDetail>(base+`?page=${page}`,{responseType:'json',headers,signal}),staleTime:15000,refetchOnWindowFocus:false});
 const data=detail.data,r=data?.request,draft=data?.document.status==='DRAFT';
 const period=useJournalPeriod(org,branch,data?.document.entry_date?.slice(0,10)||'',data?.document.posting_date?.slice(0,10)||'',kind==='JOURNAL'&&draft);
 const postingBlocked=kind==='JOURNAL'&&(!period.data?.allowed||period.isError||period.isFetching);
 const eligible=canApprove&&r?.status==='PENDING'&&r.approver_ids.includes(actor)&&!r.approved_by.includes(actor)&&!(r.prevent_self&&(r.requester_id===actor||r.creator_id===actor));
 const mutate=async(action:string)=>{
  if(busy)return;setBusy(true);setError('');
  try{await customFetch(base+'/'+action,{method:'POST',responseType:'json',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({reason,requestId:r?.id})});
   setRejecting(false);setReason('');await client.invalidateQueries({queryKey:['document-approval',org,branch,kind,id]});await client.invalidateQueries({queryKey:['approvals',org,branch]});
   if(action==='post'){onPosted?.();await client.invalidateQueries({predicate:q=>q.queryKey.some(v=>typeof v==='string'&&v.includes(`/organizations/${org}/`)&&(v.includes('purchase-bills')||v.includes('journal-entries')))});}
  }catch(e){setError(getErrorMessage(e,'Approval operation failed.'));}finally{setBusy(false);}
 };
 if(data&&!draft&&!data.required&&!r&&!data.events.length)return null;
 return <section className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-3 print:hidden">
  <header className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-semibold">Approval</h2><span className="text-xs text-muted-foreground">{data?(r?.status|| (data.required?'NOT SUBMITTED':'NOT REQUIRED')):'Loading...'}</span></div><div className="flex flex-wrap gap-2">
   <Button className={button} variant="secondary" title="Refresh approval" aria-label="Refresh approval" disabled={busy||detail.isFetching} onClick={()=>void detail.refetch()}><RefreshCw size={15}/></Button>
   {draft&&data?.required&&!['PENDING','APPROVED'].includes(r?.status||'')&&<Button className={button} disabled={busy} onClick={()=>void mutate('submit')}><Send size={15}/>{r?'Resubmit':'Submit for approval'}</Button>}
   {eligible&&<><Button className={button} disabled={busy} onClick={()=>void mutate('approve')}><Check size={15}/>Approve</Button><Button className={button} variant="secondary" disabled={busy} onClick={()=>setRejecting(!rejecting)}><X size={15}/>Reject</Button></>}
   {draft&&(!data?.required||r?.status==='APPROVED')&&data&&<Button className={button} disabled={busy||postingBlocked} onClick={()=>void mutate('post')}><BookCheck size={15}/>{kind==='BILL'?'Receive & post':'Post journal'}</Button>}
  </div></header>
  {(error||detail.isError)&&<p role="alert" className="text-sm text-destructive">{error||getErrorMessage(detail.error,'Approval could not be loaded.')}</p>}
  {kind==='JOURNAL'&&draft&&period.isError&&<p role="alert" className="text-sm text-destructive">{getErrorMessage(period.error,'An open accounting period is required.')} <a className="underline" href="/accounting/periods">Review accounting periods</a></p>}
  {rejecting&&<form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void mutate('reject');}}><label className="flex-1 min-w-0 text-xs">Rejection reason<input className="mt-1 h-9 w-full border border-border bg-background rounded-md px-3 text-sm" required minLength={3} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label><Button className={button+' self-end'} disabled={busy} type="submit"><X size={15}/>Confirm rejection</Button></form>}
  {detail.isPending?<p role="status" className="text-xs text-muted-foreground">Loading approval history...</p>:data&&!data.events.length?<p className="text-xs text-muted-foreground">No approval events.</p>:<ol className="divide-y divide-border">{data?.events.map(e=><li key={e.id} className="py-2 flex flex-wrap justify-between gap-2 text-xs"><span className="min-w-0 break-words"><strong>{e.action}</strong>{e.reason&&<span className="block text-muted-foreground">{e.reason}</span>}<span className="block text-muted-foreground break-all">{e.actor_id||'System'}</span></span><time className="text-muted-foreground">{new Date(e.created_at).toLocaleString()}</time></li>)}</ol>}
  {!!data?.total&&<div className="flex items-center justify-end gap-2 text-xs"><span>Page {page} / {Math.ceil(data.total/25)}</span><Button className={button} variant="secondary" title="Previous events" aria-label="Previous events" disabled={busy||page===1} onClick={()=>setPage(page-1)}><ChevronLeft size={15}/></Button><Button className={button} variant="secondary" title="Next events" aria-label="Next events" disabled={busy||page*25>=data.total} onClick={()=>setPage(page+1)}><ChevronRight size={15}/></Button></div>}
 </section>;
}
