import { useQuery } from '@tanstack/react-query';
import { Link, Redirect } from 'wouter';
import { RefreshCw } from 'lucide-react';
import { platformAdminSessionOptions } from '../lib/platform-admin-session';
import { PlatformLoader } from './ui/platform-loader';

export function WorkspaceEntry({ userId, retryWorkspace }: {
  userId: string | null | undefined;
  retryWorkspace: () => unknown;
}) {
  const admin = useQuery(platformAdminSessionOptions(userId));
  if (admin.isLoading) {
    return <PlatformLoader fullScreen message="Checking account access..." messageAr="Checking account access..." />;
  }
  if (admin.data?.isPlatformAdmin === true) return <Redirect to="/admin" />;
  const denied = admin.error && 'status' in admin.error && admin.error.status === 403;
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
      <section className="w-full max-w-md space-y-4 text-center">
        <h1 className="text-xl font-bold">{denied ? 'No active workspace' : 'Account access check failed'}</h1>
        <p className="text-sm text-muted-foreground">
          {denied ? 'This account has no active organization membership. Contact your administrator.'
            : 'Your account could not be checked. Please try again.'}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" disabled={admin.isFetching} onClick={() => { void admin.refetch(); retryWorkspace(); }}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:cursor-wait disabled:opacity-60">
            <RefreshCw size={16} aria-hidden="true" /> Try again
          </button>
          <Link href="/sign-in" className="cursor-pointer rounded-md border border-border px-4 py-2 text-sm font-semibold">Back to sign in</Link>
        </div>
      </section>
    </main>
  );
}
