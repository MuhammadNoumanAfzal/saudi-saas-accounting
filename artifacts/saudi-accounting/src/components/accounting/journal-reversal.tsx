import {useState} from 'react';
import {useLocation} from 'wouter';
import {customFetch} from '@workspace/api-client-react';
import {useQueryClient} from '@tanstack/react-query';
import {Button} from '@/lib/utils';
import {getErrorMessage} from '@/lib/form-errors';
import {Dialog,DialogContent,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {useJournalPeriod} from '@/hooks/use-journal-period';
export function JournalReversal({org,branch,entry}:{org:string;branch:string;entry:{id:string;entryNumber:string;entryDate:string;postingDate?:string;reversal?:{id:string;entryNumber:string;status:string}|null}}) {
 const [open,setOpen]=useState(false),[date,setDate]=useState(()=>new Date().toISOString().slice(0,10)),[reason,setReason]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [,navigate]=useLocation(),client=useQueryClient(),period=useJournalPeriod(org,branch,date,date,open);
 const originalPeriod=useJournalPeriod(org,branch,entry.entryDate.slice(0,10),(entry.postingDate||entry.entryDate).slice(0,10),open);
 const checking=period.isPending||originalPeriod.isPending;
 const periodsAllowed=period.data?.allowed&&originalPeriod.data?.allowed&&!period.isError&&!originalPeriod.isError;
 const canReverse=!busy&&!checking&&periodsAllowed&&!!date&&reason.trim().length>=5&&reason.trim().length<=1000;
 const reverse=async()=>{if(!canReverse)return;setBusy(true);setError('');try{
  const result=await customFetch<{id:string;status:string}>(`/api/organizations/${org}/accounting/journal-entries/${entry.id}/reverse`,{method:'POST',responseType:'json',headers:{'Content-Type':'application/json',...(branch?{'X-Branch-Id':branch}:{})},body:JSON.stringify({entryDate:date,reason})});
  await client.invalidateQueries();setOpen(false);navigate('/accounting/journal-entries/'+result.id);
 }catch(e){setError(getErrorMessage(e,'Reversal could not be created.'));}finally{setBusy(false);}};
 if(entry.reversal)return <div className="flex items-center gap-3"><span className="text-sm">Reversal already created: {entry.reversal.entryNumber} ({entry.reversal.status})</span><Button variant="secondary" onClick={()=>navigate('/accounting/journal-entries/'+entry.reversal!.id)}>View reversal voucher</Button></div>;
 return <><Button variant="secondary" onClick={()=>setOpen(true)}>Reverse Journal Entry</Button><Dialog open={open} onOpenChange={value=>{if(!busy)setOpen(value);}}><DialogContent><DialogHeader><DialogTitle>Reverse {entry.entryNumber}</DialogTitle></DialogHeader><form className="space-y-4" onSubmit={e=>{e.preventDefault();void reverse();}}>
  <p className="text-sm text-muted-foreground">Creates a linked voucher with opposite debits and credits. The original stays posted and unchanged. Both original and reversal dates must fall in open periods. Approval rules still apply.</p>
  <label className="block text-sm">Reversal date<input className="field w-full" required type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
  <label className="block text-sm">Reason<textarea className="field w-full" required minLength={5} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
  {checking&&<p role="status" className="text-sm text-muted-foreground">Checking original and reversal accounting periods…</p>}
  {!date&&<p className="text-sm text-destructive">Select a reversal date.</p>}
  {reason.trim().length<5&&<p className="text-sm text-muted-foreground">Enter a reason with at least 5 characters.</p>}
  {period.isError&&<p role="alert" className="text-sm text-destructive">{getErrorMessage(period.error,'An open period is required.')}</p>}
  {originalPeriod.isError&&<p role="alert" className="text-sm text-destructive">Original voucher: {getErrorMessage(originalPeriod.error,'An open period is required.')}</p>}
  {(period.isError||originalPeriod.isError)&&<div className="flex items-center gap-3"><Button type="button" variant="secondary" disabled={period.isFetching||originalPeriod.isFetching} onClick={()=>{void period.refetch();void originalPeriod.refetch();}}>Retry period check</Button><a className="text-sm underline" href="/accounting/periods">Accounting periods</a></div>}
  {!checking&&!period.isError&&!originalPeriod.isError&&!periodsAllowed&&<p role="alert" className="text-sm text-destructive">Both voucher dates must fall in open accounting periods.</p>}
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  <Button type="submit" disabled={!canReverse}>{busy?'Creating reversal…':checking?'Checking periods…':'Create reversal voucher'}</Button>
 </form></DialogContent></Dialog></>;
}
