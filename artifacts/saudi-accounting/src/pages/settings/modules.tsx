import { useMemo, useState } from 'react';
import {
  customFetch,
  getListOrganizationModulesQueryKey,
  useGetCurrentSession,
  useListOrganizationModules,
} from '@workspace/api-client-react';
import { MODULE_REGISTRY } from '@workspace/platform-core';
import {
  Boxes,
  BrainCircuit,
  BriefcaseBusiness,
  CheckCircle2,
  Circle,
  KeyRound,
  Layers,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Truck,
  Unlock,
  WalletCards,
  Workflow,
  RefreshCw,
} from 'lucide-react';
import { useTranslation, Button } from '@/lib/utils';
import { queryClient } from '@/lib/queryClient';
import { showAlert } from '@/lib/alerts';
import { ModuleKpiCards } from '@/components/settings/module-kpi-cards';
import { SkeletonTable } from '@/components/ui/platform-loader';
import { PlanPackaging } from '@/components/settings/plan-packaging';

const ICON_MAP: Record<string, React.ElementType> = {
  'wallet-cards': WalletCards,
  truck: Truck,
  'briefcase-business': BriefcaseBusiness,
  boxes: Boxes,
  'brain-circuit': BrainCircuit,
  workflow: Workflow,
};

export function ModulesSettings() {
  const { data: session } = useGetCurrentSession();
  const { t, isRtl } = useTranslation();
  const [searchTerm, setSearchTerm] = useState('');
  const orgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';
  const role = session?.organizations?.find((item) => item.organization.id === orgId)?.role || session?.organizations?.[0]?.role;
  const canManage = role === 'owner' || role === 'admin';

  const { data: orgModules, isLoading, refetch } = useListOrganizationModules(orgId, {
    query: {
      enabled: Boolean(orgId),
      staleTime: 60 * 1000,
      queryKey: getListOrganizationModulesQueryKey(orgId),
    },
  });

  const activeModuleKeys = new Set(orgModules?.filter((item) => item.enabled).map((item) => item.module.key) || []);
  const activeCount = MODULE_REGISTRY.filter((module) => activeModuleKeys.has(module.key)).length;


  const filteredModules = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return MODULE_REGISTRY.filter((moduleDef) => {
      const name = (isRtl ? moduleDef.nameAr : moduleDef.name) || '';
      const desc = (isRtl ? moduleDef.descriptionAr : moduleDef.description) || '';
      return !term || name.toLowerCase().includes(term) || desc.toLowerCase().includes(term) || moduleDef.key.toLowerCase().includes(term);
    });
  }, [searchTerm, isRtl]);

  return (
    <div className="space-y-6 fade-up pb-16">
      <PlanPackaging organizationId={orgId}/>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 rounded-2xl bg-card border border-border shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-extrabold uppercase tracking-wider border border-primary/20">
              <Sparkles className="w-3 h-3 text-amber-500" />
              {t('SaaS Module Control', 'SaaS Module Control')}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold bg-emerald-500/10 text-emerald-600 px-2 py-0.5 rounded-full border border-emerald-500/20">
              <ShieldCheck size={13} /> {t('Backend enforced', 'Backend enforced')}
            </span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-foreground">{t('Workspace Modules', 'Workspace Modules')}</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t('All available modules are open by default for every workspace.', 'All available modules are open by default for every workspace.')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" onClick={() => refetch()} variant="outline" size="sm" className="gap-2 rounded-xl font-bold">
            <RefreshCw size={14} /> {t('Refresh', 'Refresh')}
          </Button>
          <Button type="button" variant="outline" size="sm" className="gap-2 rounded-xl font-bold" onClick={() => showAlert.toast(t('All available modules are included by default.', 'All available modules are included by default.'), 'info')}>
            <KeyRound size={14} /> {t('Modules included', 'Modules included')}
          </Button>
        </div>
      </div>

      <ModuleKpiCards totalModules={MODULE_REGISTRY.length} activeModules={activeCount} isLoading={isLoading} />

      <div className="p-4 bg-card border border-border rounded-2xl shadow-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder={t('Search modules...', 'Search modules...')}
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            className="field bg-background h-10 w-full rounded-xl text-xs font-bold pl-10 border border-border focus:border-primary"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="p-4 bg-card border border-border rounded-2xl"><SkeletonTable rows={5} /></div>
      ) : (
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
          <div className="p-4 bg-muted/40 border-b border-border font-extrabold text-sm flex items-center justify-between gap-2 text-foreground">
            <div className="flex items-center gap-2"><Layers className="w-4 h-4 text-primary" />{t('Available Modules', 'Available Modules')}</div>
            <span className="text-xs text-muted-foreground font-mono font-bold">{filteredModules.length} {t('modules', 'modules')}</span>
          </div>
          <div className="divide-y divide-border">
            {filteredModules.map((moduleDef) => {
              const Icon = ICON_MAP[moduleDef.icon] || WalletCards;
              const isActive = activeModuleKeys.has(moduleDef.key);
              return (
                <div key={moduleDef.key} className={`p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${isActive ? 'bg-primary/5' : ''}`}>
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${isActive ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}><Icon size={21} /></div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-extrabold text-foreground text-sm">{isRtl ? moduleDef.nameAr : moduleDef.name}</h3>
                        <span className="px-2 py-0.5 rounded-lg bg-muted border border-border text-[11px] font-mono font-bold text-primary">{moduleDef.key}</span>
                        {isActive ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20"><CheckCircle2 size={12} />{t('Unlocked', 'Unlocked')}</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-muted-foreground bg-muted px-2 py-0.5 rounded-full border border-border"><Circle size={12} />{t(moduleDef.availableForActivation ? 'Locked' : 'Coming soon', moduleDef.availableForActivation ? 'Locked' : 'Coming soon')}</span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground max-w-3xl">{isRtl ? moduleDef.descriptionAr : moduleDef.description}</p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-black shrink-0 ${isActive ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-50 text-slate-600'}`}
                    title={t('Available modules are included by default; planned modules are coming soon', 'Available modules are included by default; planned modules are coming soon')}
                  >
                    {isActive ? <Unlock size={14} /> : <Lock size={14} />}
                    {isActive ? t('Included', 'Included') : t(moduleDef.availableForActivation ? 'Locked' : 'Coming soon', moduleDef.availableForActivation ? 'Locked' : 'Coming soon')}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
