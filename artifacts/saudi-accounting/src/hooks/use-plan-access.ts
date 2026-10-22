import { useQuery } from '@tanstack/react-query';
import { customFetch } from '@workspace/api-client-react';
import type { PlanAccess } from '@workspace/platform-core';
export function usePlanAccess(organizationId:string) {
  return useQuery<PlanAccess>({
    queryKey:['plan-access',organizationId],
    queryFn:({signal})=>customFetch<PlanAccess>(`/api/organizations/${organizationId}/plan-access`,{responseType:'json',signal}),
    enabled:!!organizationId,staleTime:30000,gcTime:300000,refetchOnWindowFocus:true,retry:1,
  });
}

