import {useState,useEffect} from 'react';
import {useQuery} from '@tanstack/react-query';
import {customFetch} from '@workspace/api-client-react';
import {getErrorMessage} from '@/lib/form-errors';
export function JournalPartyPicker({org,branch,role,value,onChange}:{org:string;branch:string;role:'customer'|'supplier';value:string;onChange:(id:string)=>void}) {
 const [search,setSearch]=useState(''),[term,setTerm]=useState(''),[page,setPage]=useState(1);
 useEffect(()=>{const timer=setTimeout(()=>{setTerm(search);setPage(1);},250);return()=>clearTimeout(timer);},[search]);
 const query=useQuery({queryKey:['journal-parties',org,branch,role,term,page],queryFn:({signal})=>customFetch<{items:{id:string;displayName:string}[];total:number}>(`/api/organizations/${org}/${role}s?status=active&search=${encodeURIComponent(term)}&page=${page}&pageSize=20`,{signal,responseType:'json',headers:branch?{'X-Branch-Id':branch}: {}}),enabled:!!org});
 return <div className="space-y-1">
  <label className="block text-xs font-semibold">{role==='customer'?'Customer':'Supplier'} (required)
   <input className="field w-full mt-1" aria-label={`Search ${role}s`} placeholder={`Search ${role}s`} value={search} onChange={e=>setSearch(e.target.value)}/>
   <select className="field w-full mt-1" required aria-label={`Select ${role}`} value={value} onChange={e=>onChange(e.target.value)} disabled={query.isPending||query.isError}>
    <option value="">Select {role}</option>
    {value&&!query.data?.items.some(p=>p.id===value)&&<option value={value}>Selected {role} ({value})</option>}
    {query.data?.items.map(p=><option key={p.id} value={p.id}>{p.displayName}</option>)}
   </select>
  </label>
  {query.isError&&<p role="alert" className="text-xs text-destructive">{getErrorMessage(query.error,'Parties could not be loaded.')} <button type="button" onClick={()=>void query.refetch()}>Retry</button></p>}
  <div className="flex gap-3 text-xs"><button type="button" disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page}</span><button type="button" disabled={!query.data||page*20>=query.data.total} onClick={()=>setPage(page+1)}>Next</button></div>
 </div>;
}
