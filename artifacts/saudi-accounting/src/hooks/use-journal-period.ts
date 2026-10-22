import {useQuery} from '@tanstack/react-query';
import {customFetch} from '@workspace/api-client-react';
export function useJournalPeriod(org:string,branch:string,entryDate:string,postingDate=entryDate,enabled=true) {
 return useQuery({queryKey:['journal-period',org,branch,entryDate,postingDate],queryFn:({signal})=>customFetch<{allowed:boolean}>(`/api/organizations/${org}/accounting/periods/posting-check?entryDate=${encodeURIComponent(entryDate)}&postingDate=${encodeURIComponent(postingDate)}`,{signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),responseType:'json',headers:branch?{'X-Branch-Id':branch}:{}}),enabled:enabled&&!!org&&!!entryDate&&!!postingDate,retry:false,staleTime:0,refetchOnWindowFocus:true});
}
