import {useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {customFetch,useListAccounts,getListAccountsQueryKey} from '@workspace/api-client-react';
import {Dialog,DialogContent,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Button} from '@/lib/utils';
import {getErrorMessage} from '@/lib/form-errors';
import {Pencil,Save} from 'lucide-react';
import {journalBalance,openingBalanceWarnings} from '@workspace/platform-core';
import {JournalPartyPicker} from './journal-party-picker';
const field='h-9 w-full min-w-0 rounded-md border border-border bg-background px-3 text-sm';
export function JournalDraftEditor({org,branch,entry,onSaved}:{org:string;branch:string;entry:any;onSaved:()=>void}){
 const client=useQueryClient(),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [description,setDescription]=useState(''),[date,setDate]=useState(''),[postingDate,setPostingDate]=useState(''),[reference,setReference]=useState('');
 const [lines,setLines]=useState<any[]>([]);
 const [confirmedWarning,setConfirmedWarning]=useState('');
 const {data:accountData}=useListAccounts(org,{}, {query:{enabled:open&&!!org,queryKey:getListAccountsQueryKey(org,{})}});
 const accounts=accountData?.items||[];
 const balance=journalBalance(lines),warnings=openingBalanceWarnings(lines,accounts),warningKey=JSON.stringify({lines,date,postingDate});
 const partyMissing=lines.some(l=>['10300','20100'].includes(l.accountCode)&&!l.partyId);
 const start=()=>{setDescription(entry.description||'');setDate(entry.entryDate.slice(0,10));setPostingDate((entry.postingDate||entry.entryDate).slice(0,10));setReference(entry.referenceNumber||'');setLines(entry.lines.map((l:any)=>({...l,debit:String(l.debit),credit:String(l.credit)})));setError('');setOpen(true);};
 const save=async()=>{
  if(busy)return;
  if(!balance.balanced||partyMissing||(warnings.length>0&&confirmedWarning!==warningKey)){setError('Balance positive amounts, attribute every AR/AP line, and confirm opening balance warnings before saving.');return;}
  setBusy(true);setError('');
  try{
   await customFetch(`/api/organizations/${org}/accounting/journal-entries/${entry.id}`,{method:'PUT',responseType:'json',headers:{'Content-Type':'application/json',...(branch?{'X-Branch-Id':branch}:{})},body:JSON.stringify({description,entryDate:date,postingDate,referenceNumber:reference||null,
    lines:lines.map(l=>({accountId:l.accountId,partyId:l.partyId||null,statementCurrency:l.statementCurrency||'SAR',description:l.description||null,debit:l.debit,credit:l.credit}))})});
   setOpen(false);onSaved();await client.invalidateQueries({queryKey:['document-approval',org,branch,'JOURNAL',entry.id]});await client.invalidateQueries({queryKey:['approvals',org,branch]});
  }catch(e){setError(getErrorMessage(e,'Draft journal could not be saved.'));}finally{setBusy(false);}
 };
 return <><Button className="h-9 gap-2 cursor-pointer" variant="secondary" onClick={start}><Pencil size={15}/>Edit draft</Button>
  <Dialog open={open} onOpenChange={value=>{if(!busy)setOpen(value);}}><DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Edit {entry.entryNumber}</DialogTitle></DialogHeader>
   <form className="space-y-4" onSubmit={e=>{e.preventDefault();void save();}}>
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    {warnings.length>0&&<div className="border border-amber-500/40 p-3 space-y-2 text-sm" role="alert">{warnings.map((warning,index)=><p key={index}>{warning}</p>)}<label><input type="checkbox" checked={confirmedWarning===warningKey} onChange={e=>setConfirmedWarning(e.target.checked?warningKey:'')}/> I reviewed and confirm this opening balance.</label></div>}
    <p className="text-sm">Debits: {balance.debit} / Credits: {balance.credit} / Difference: {balance.difference}</p>
    <label className="block text-xs">Description<input className={field+' mt-1'} required maxLength={2000} value={description} onChange={e=>setDescription(e.target.value)}/></label>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3"><label className="text-xs">Entry date<input type="date" className={field+' mt-1'} required value={date} onChange={e=>setDate(e.target.value)}/></label><label className="text-xs">Posting date<input type="date" className={field+' mt-1'} required value={postingDate} onChange={e=>setPostingDate(e.target.value)}/></label><label className="text-xs">Reference<input className={field+' mt-1'} maxLength={100} value={reference} onChange={e=>setReference(e.target.value)}/></label></div>
    <div className="divide-y border-y">{lines.map((l,index)=><div key={l.id||index} className="py-3 space-y-2"><p className="text-sm font-medium break-words">{l.accountCode} / {l.accountName} / {l.statementCurrency||'SAR'}</p><div className="grid grid-cols-2 gap-3">{(['debit','credit'] as const).map(side=><label key={side} className="text-xs capitalize">{side}<input className={field+' mt-1'} inputMode="decimal" required pattern="[0-9]+(\.[0-9]{1,2})?" value={l[side]} onChange={e=>setLines(current=>current.map((line,i)=>i===index?{...line,[side]:e.target.value}:line))}/></label>)}</div></div>)}</div>
    {lines.map((l,index)=>['10300','20100'].includes(l.accountCode)&&<JournalPartyPicker key={l.id||index} org={org} branch={branch} role={l.accountCode==='10300'?'customer':'supplier'} value={l.partyId||''} onChange={id=>setLines(current=>current.map((line,i)=>i===index?{...line,partyId:id}:line))}/>)}
    <Button className="h-9 gap-2 cursor-pointer disabled:cursor-not-allowed" type="submit" disabled={busy||!balance.balanced||partyMissing||(warnings.length>0&&confirmedWarning!==warningKey)}><Save size={15}/>Save draft</Button>
   </form>
  </DialogContent></Dialog></>;
}
