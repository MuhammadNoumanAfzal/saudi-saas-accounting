import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useAuth } from '@clerk/react';
import { platformAdminSessionOptions } from '../lib/platform-admin-session';
import { AdminAccessState } from '../components/admin-access-state';
import { Link } from 'wouter';
import { customFetch } from '@workspace/api-client-react';
import { MODULE_REGISTRY } from '@workspace/platform-core';
import { Building2, CheckCircle2, KeyRound, Lock, RefreshCw, Search, ShieldCheck, Sparkles, Unlock, Users } from 'lucide-react';
import { Button, useTranslation } from '@/lib/utils';
import { queryClient } from '@/lib/queryClient';
import { showAlert } from '@/lib/alerts';
import { SkeletonTable } from '@/components/ui/platform-loader';

type PlatformOrganization = {
  id: string;
  legalNameEnglish: string;
  legalNameArabic?: string | null;
  email?: string | null;
  city?: string | null;
  country?: string | null;
  createdAt: string;
  memberCount: number;
  enabledModules: number;
};

type PlatformModuleRow = {
  module: typeof MODULE_REGISTRY[number];
  enabled: boolean;
  planKey: string | null;
  activatedAt: string | null;
};

type OrganizationDetail = {
  organization: PlatformOrganization;
  modules: PlatformModuleRow[];
  members: Array<{ id: string; role: string; status: string; user: { email: string; displayName: string } }>;
};

const plans = [
  { key: 'starter', label: 'Starter' },
  { key: 'plus', label: 'Plus' },
  { key: 'premium', label: 'Premium' },
  { key: 'professional', label: 'Professional' },
  { key: 'enterprise', label: 'Enterprise' },
];

function firstPlan(modules?: PlatformModuleRow[]) {
  const keys = modules?.map((item) => item.planKey).filter(Boolean) || [];
  return keys.find((key) => key !== 'manual') || 'manual';
}

export function PlatformAdminPage() {
  const { t } = useTranslation();
  const { userId } = useAuth();
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');

  const adminQuery = useQuery(platformAdminSessionOptions(userId));

  const orgsQuery = useQuery({
    queryKey: ['platform-admin', 'organizations'],
    queryFn: () => customFetch<{ organizations: PlatformOrganization[] }>('/api/platform-admin/organizations', { responseType: 'json' }),
    enabled: adminQuery.data?.isPlatformAdmin === true,
  });

  const organizations = orgsQuery.data?.organizations || [];
  const activeOrgId = selectedOrgId || organizations[0]?.id || '';

  const detailQuery = useQuery({
    queryKey: ['platform-admin', 'organizations', activeOrgId],
    queryFn: () => customFetch<OrganizationDetail>(`/api/platform-admin/organizations/${activeOrgId}`, { responseType: 'json' }),
    enabled: Boolean(activeOrgId) && adminQuery.data?.isPlatformAdmin === true,
  });

  const setPlan = useMutation({
    mutationFn: (planKey: string) => customFetch(`/api/platform-admin/organizations/${activeOrgId}/plan`, {
      method: 'PATCH',
      body: JSON.stringify({ planKey }),
      responseType: 'json',
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform-admin'] });
      queryClient.invalidateQueries();
      showAlert.toast(t('Plan updated', 'Plan updated'), 'success');
    },
    onError: (error: any) => showAlert.toast(error?.message || t('Unable to update plan', 'Unable to update plan'), 'error'),
  });

  const toggleModule = useMutation({
    mutationFn: ({ moduleKey, enabled }: { moduleKey: string; enabled: boolean }) => customFetch(`/api/platform-admin/organizations/${activeOrgId}/modules/${moduleKey}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled, planKey: 'manual' }),
      responseType: 'json',
    }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['platform-admin'] });
      queryClient.invalidateQueries();
      showAlert.toast(t(variables.enabled ? 'Module unlocked' : 'Module locked', variables.enabled ? 'Module unlocked' : 'Module locked'), 'success');
    },
    onError: (error: any) => showAlert.toast(error?.message || t('Unable to update module', 'Unable to update module'), 'error'),
  });

  const filteredOrganizations = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return organizations;
    return organizations.filter((org) => [org.legalNameEnglish, org.legalNameArabic, org.email, org.city].filter(Boolean).some((value) => String(value).toLowerCase().includes(term)));
  }, [organizations, searchTerm]);

  if (adminQuery.isLoading) {
    return <main className="min-h-screen bg-[#f7faf9] p-6"><SkeletonTable rows={6} /></main>;
  }

  if (adminQuery.isError) {
    const denied = 'status' in adminQuery.error && adminQuery.error.status === 403;
    return <AdminAccessState denied={denied} retry={adminQuery.refetch} pending={adminQuery.isFetching} />;
  }

  const detail = detailQuery.data;
  const activePlan = firstPlan(detail?.modules);
  const activeModules = new Set(detail?.modules.filter((item) => item.enabled).map((item) => item.module.key) || []);

  return (
    <main className="min-h-screen bg-[#f7faf9] text-[#071f19]">
      <header className="border-b border-border bg-white/95 px-6 py-4 shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm"><KeyRound size={22} /></div>
            <div>
              <div className="flex items-center gap-2 text-xs font-black uppercase text-primary"><Sparkles size={13} /> KHANBAS Platform Admin</div>
              <h1 className="text-2xl font-black tracking-tight">{t('Organizations & Modules', 'Organizations & Modules')}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" className="rounded-xl gap-2" onClick={() => { orgsQuery.refetch(); detailQuery.refetch(); }}><RefreshCw size={14} /> {t('Refresh', 'Refresh')}</Button>
            <Link href="/finance" className="rounded-xl border border-border bg-white px-4 py-2 text-sm font-bold hover:bg-muted">{t('Workspace', 'Workspace')}</Link>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-5 p-6 lg:grid-cols-[360px_1fr]">
        <aside className="rounded-2xl border border-border bg-white shadow-sm overflow-hidden">
          <div className="border-b border-border p-4">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <input className="field h-10 w-full rounded-xl pl-9 text-sm" placeholder="Search organizations..." value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} />
            </div>
          </div>
          <div className="max-h-[calc(100vh-180px)] divide-y divide-border overflow-auto">
            {orgsQuery.isLoading ? <div className="p-4"><SkeletonTable rows={5} /></div> : filteredOrganizations.map((org) => (
              <button key={org.id} type="button" onClick={() => setSelectedOrgId(org.id)} className={`w-full p-4 text-left hover:bg-muted/60 ${activeOrgId === org.id ? 'bg-primary/10' : ''}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-black">{org.legalNameEnglish}</div>
                    <div className="mt-1 text-xs text-muted-foreground">{org.city || org.country || 'Saudi Arabia'}</div>
                  </div>
                  <span className="rounded-lg bg-muted px-2 py-1 text-[11px] font-bold">{org.enabledModules}/{MODULE_REGISTRY.length}</span>
                </div>
                <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground"><Users size={13} /> {org.memberCount} members</div>
              </button>
            ))}
          </div>
        </aside>

        <section className="space-y-5">
          {detailQuery.isLoading || !detail ? (
            <div className="rounded-2xl border border-border bg-white p-5 shadow-sm"><SkeletonTable rows={8} /></div>
          ) : (
            <>
              <div className="rounded-2xl border border-border bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-black uppercase text-primary"><Building2 size={14} /> Organization</div>
                    <h2 className="mt-1 text-2xl font-black">{detail.organization.legalNameEnglish}</h2>
                    <p className="text-sm text-muted-foreground">{detail.organization.email || detail.organization.city || 'No contact email saved'}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {plans.map((plan) => (
                      <Button key={plan.key} variant={activePlan === plan.key ? 'default' : 'outline'} className="rounded-md cursor-pointer" disabled={setPlan.isPending} onClick={async () => { if (await showAlert.confirm('Apply this plan? Existing legacy feature exemptions will end. Financial records are retained; billing is not charged automatically.','Change organization plan')) setPlan.mutate(plan.key); }}>{plan.label}</Button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-white shadow-sm overflow-hidden">
                <div className="border-b border-border bg-muted/40 p-4 font-black flex items-center justify-between">
                  <span>{t('Module Entitlements', 'Module Entitlements')}</span>
                  <span className="text-xs font-bold text-muted-foreground">{activeModules.size} unlocked</span>
                </div>
                <div className="divide-y divide-border">
                  {detail.modules.map((item) => (
                    <div key={item.module.key} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-black">{item.module.name}</h3>
                          <span className="rounded-lg bg-muted px-2 py-0.5 text-[11px] font-mono font-bold text-primary">{item.module.key}</span>
                          {item.enabled ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-black text-emerald-700"><CheckCircle2 size={12} /> Unlocked</span> : <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600"><Lock size={12} /> Locked</span>}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">{item.module.description}</p>
                      </div>
                      <Button size="sm" variant={item.enabled ? 'outline' : 'default'} className="rounded-xl gap-2" disabled={toggleModule.isPending || !item.module.availableForActivation} onClick={() => toggleModule.mutate({ moduleKey: item.module.key, enabled: !item.enabled })}>
                        {item.enabled ? <Lock size={14} /> : <Unlock size={14} />}
                        {item.enabled ? 'Lock' : 'Unlock'}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
