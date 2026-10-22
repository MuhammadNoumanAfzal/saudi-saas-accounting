import {useState} from 'react';
import {UserProfile,useClerk,useUser} from '@clerk/react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {customFetch} from '@workspace/api-client-react';
import {Button} from '@/lib/utils';
import {showAlert} from '@/lib/alerts';
import {getErrorMessage} from '@/lib/form-errors';
import {RefreshCw,Lock,ChevronLeft,ChevronRight} from 'lucide-react';
type Sessions={items:{id:string;current:boolean;status:string;lastActiveAt:number}[];total:number};
export function SecuritySettings(){
 const {user}=useUser(),{signOut}=useClerk();
 return <main className="space-y-5 pb-10"><header><h1 className="text-xl font-semibold">Account Security</h1></header>
  <dl className="grid sm:grid-cols-3 gap-4 border-y py-4 text-sm"><div><dt className="text-xs text-muted-foreground">Identity provider</dt><dd>Clerk</dd></div><div><dt className="text-xs text-muted-foreground">Two-factor authentication</dt><dd>{!user?'Loading...':user.twoFactorEnabled?'Enabled':'Not enabled'}</dd></div><div className="min-w-0"><dt className="text-xs text-muted-foreground">Primary email</dt><dd className="break-all">{user?.primaryEmailAddress?.emailAddress||'Not available'}</dd></div></dl>
  <SessionSecurity key={user?.id} userId={user?.id||''} reload={()=>user?.reload()} signOut={()=>signOut({redirectUrl:'/sign-in'})}/>
  <section className="border-t pt-5 overflow-x-auto"><UserProfile routing="hash" appearance={{elements:{rootBox:'w-full max-w-full',cardBox:'w-full max-w-full shadow-none border-0',pageScrollBox:'min-w-0 w-full',navbarButton:'cursor-pointer',formButtonPrimary:'cursor-pointer'}}}/></section>
 </main>;
}
export function SessionSecurity({userId,reload,signOut}:{userId:string;reload:()=>Promise<unknown>|undefined;signOut:()=>Promise<unknown>}){
 const client=useQueryClient(),[page,setPage]=useState(1),[preserve,setPreserve]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const prefix=['security-sessions',userId],button='h-9 gap-2 cursor-pointer disabled:cursor-not-allowed';
 const sessions=useQuery({queryKey:[...prefix,page],queryFn:({signal})=>customFetch<Sessions>(`/api/security/sessions?page=${page}`,{responseType:'json',signal}),enabled:!!userId,staleTime:15000,retry:false,refetchOnWindowFocus:false});
 const refresh=async()=>{setError('');try{await reload();await client.invalidateQueries({queryKey:prefix});}catch(e){setError(getErrorMessage(e,'Account refresh failed.'));}};
 const revoke=async()=>{
  if(busy)return;
  if(!await showAlert.confirm(preserve?'Revoke Other Sessions?':'Revoke All Sessions?',preserve?'Keep this session signed in and sign out other active sessions?':'This also signs you out from this device.','Revoke','Cancel'))return;
  setBusy(true);setError('');setNotice('');
  try{
   const result=await customFetch<{revoked:number;currentRevoked:boolean}>('/api/security/sessions/revoke',{method:'POST',responseType:'json',headers:{'Content-Type':'application/json'},body:JSON.stringify({preserveCurrent:preserve})});
   setNotice(`${result.revoked} sessions revoked.`);
   if(result.currentRevoked){client.clear();await signOut();}else await client.invalidateQueries({queryKey:prefix});
  }catch(e){setError(getErrorMessage(e,'Revocation was not verified. Refresh before retrying.'));await client.invalidateQueries({queryKey:prefix});}
  finally{setBusy(false);}
 };
 return <section className="space-y-3"><header className="flex justify-between items-center"><h2 className="text-base font-semibold">Active Sessions</h2><Button className={button} variant="outline" title="Refresh account and sessions" aria-label="Refresh account and sessions" disabled={busy||sessions.isFetching} onClick={()=>void refresh()}><RefreshCw size={16}/></Button></header>
  {error&&<p role="alert" className="text-sm text-destructive break-words">{error}</p>}{notice&&<p role="status" className="text-sm">{notice}</p>}
  {sessions.isPending?<p role="status">Loading sessions...</p>:sessions.isError?<p role="alert" className="text-sm text-destructive">{getErrorMessage(sessions.error,'Sessions could not be loaded.')}</p>:<>
   <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="border-b"><tr>{['Session','Status','Last active'].map(label=><th key={label} className="text-left p-2 whitespace-nowrap">{label}</th>)}</tr></thead><tbody>{sessions.data?.items.map(s=><tr key={s.id} className="border-b"><td className="p-2 whitespace-nowrap">{s.current?'This device':'Other session'} / {s.id.slice(-8)}</td><td className="p-2">{s.status}</td><td className="p-2 whitespace-nowrap">{new Date(s.lastActiveAt).toLocaleString()}</td></tr>)}</tbody></table></div>
   {!sessions.data?.items.length&&<p className="text-sm text-muted-foreground">No active sessions found.</p>}
   <div className="flex justify-end items-center gap-2 text-xs"><span>{sessions.data?.total||0} sessions / Page {page}</span><Button className={button} variant="outline" title="Previous sessions" aria-label="Previous sessions" disabled={page===1||busy} onClick={()=>setPage(page-1)}><ChevronLeft size={16}/></Button><Button className={button} variant="outline" title="Next sessions" aria-label="Next sessions" disabled={page*25>=(sessions.data?.total||0)||busy} onClick={()=>setPage(page+1)}><ChevronRight size={16}/></Button></div>
  </>}
  <div className="flex flex-wrap items-center gap-4 border-t pt-4"><label className="flex gap-2 items-center text-sm cursor-pointer"><input type="checkbox" checked={preserve} disabled={busy} onChange={e=>setPreserve(e.target.checked)}/>Keep this session signed in</label><Button className={button} variant="outline" disabled={busy||sessions.isError||sessions.isPending} onClick={()=>void revoke()}><Lock size={16}/>{busy?'Revoking...':'Revoke sessions'}</Button></div>
 </section>;
}


