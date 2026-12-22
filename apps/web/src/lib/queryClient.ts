import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000, // 1 minute fresh cache; invalidated queries refetch immediately on mount
      gcTime: 30 * 60 * 1000, // 30 minutes cache retention
      refetchOnWindowFocus: false,
      refetchOnMount: true,
      retry: 1,
    },
  },
});

export function invalidateMatchingQueries(patterns: string[]) {
  return queryClient.invalidateQueries({
    predicate: (q) => {
      const serialized = JSON.stringify(q.queryKey || []);
      return patterns.some((p) => serialized.includes(p));
    },
  });
}

