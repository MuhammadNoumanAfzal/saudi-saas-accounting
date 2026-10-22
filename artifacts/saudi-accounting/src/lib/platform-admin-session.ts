import { customFetch } from '@workspace/api-client-react';

export function platformAdminSessionOptions(userId: string | null | undefined) {
  return {
    queryKey: ['platform-admin', 'me', userId],
    enabled: Boolean(userId),
    retry: false,
    staleTime: 60_000,
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      const controller = new AbortController();
      const abort = () => controller.abort();
      signal.addEventListener('abort', abort, { once: true });
      if (signal.aborted) abort();
      const timeout = setTimeout(abort, 20_000);
      try {
        return await customFetch<{ isPlatformAdmin: boolean; user: { email: string; displayName: string } }>(
          '/api/platform-admin/me', { responseType: 'json', signal: controller.signal },
        );
      } finally {
        clearTimeout(timeout);
        signal.removeEventListener('abort', abort);
      }
    },
  };
}
