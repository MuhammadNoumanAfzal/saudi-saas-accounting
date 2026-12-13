import { useMemo, useState } from 'react';
import { Link } from 'wouter';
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
  Truck,
  Unlock,
  WalletCards,
  Workflow,
  RefreshCw,
  ArrowRight,
  ExternalLink,
  ChevronRight,
  Tag
} from 'lucide-react';
import { useTranslation, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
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
  const [filterTab, setFilterTab] = useState<'all' | 'active' | 'planned'>('all');
  
  const orgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';
  const role = session?.organizations?.find((item) => item.organization.id === orgId)?.role || session?.organizations?.[0]?.role;

  const { data: orgModules, isLoading, refetch, isFetching } = useListOrganizationModules(orgId, {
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
      const isActive = activeModuleKeys.has(moduleDef.key);
      if (filterTab === 'active' && !isActive) return false;
      if (filterTab === 'planned' && isActive) return false;

      const name = (isRtl ? moduleDef.nameAr : moduleDef.name) || '';
      const desc = (isRtl ? moduleDef.descriptionAr : moduleDef.description) || '';
      return !term || name.toLowerCase().includes(term) || desc.toLowerCase().includes(term) || moduleDef.key.toLowerCase().includes(term);
    });
  }, [searchTerm, filterTab, activeModuleKeys, isRtl]);

  return (
    <div className="max-w-7xl mx-auto space-y-6 fade-up pb-16">
      {/* 1. Minimal Clean Header */}
      <div className="px-1">
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
          {t('Workspace Modules', 'وحدات النظام')}
        </h1>
      </div>

      {/* 2. Clean Compact Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {t('Total Modules', 'إجمالي الوحدات')}
          </div>
          <div className="mt-1 text-xl font-extrabold text-foreground">
            {MODULE_REGISTRY.length}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {t('Active', 'مفعلة')}
          </div>
          <div className="mt-1 text-xl font-extrabold text-emerald-700 dark:text-emerald-400">
            {activeCount}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {t('Coming Soon', 'قريباً')}
          </div>
          <div className="mt-1 text-xl font-extrabold text-blue-600 dark:text-blue-400">
            {MODULE_REGISTRY.length - activeCount}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {t('ZATCA Status', 'حالة الزكاة')}
          </div>
          <div className="mt-1 text-sm font-extrabold text-primary">
            {t('Phase 2 Ready', 'جاهز للمرحلة 2')}
          </div>
        </div>
      </div>

      {/* 3. Search Bar & Segmented Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 p-3.5 sm:p-4 rounded-xl bg-card border border-border shadow-xs">
        <div className="relative flex-1 min-w-0 sm:min-w-[220px]">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder={t('Search modules by name or key...', 'البحث باسم الوحدة أو الرمز...')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-9 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
          />
        </div>

        {/* Category Filter Pills — Single Row on Mobile, Unchanged on Desktop */}
        <div className="grid grid-cols-3 sm:inline-flex w-full sm:w-auto p-1 rounded-xl bg-muted/60 border border-border/60 shrink-0">
          <button
            type="button"
            onClick={() => setFilterTab('all')}
            className={cn(
              'px-1.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center justify-center',
              filterTab === 'all'
                ? 'bg-card text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t('All', 'الكل')} ({MODULE_REGISTRY.length})
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('active')}
            className={cn(
              'px-1.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center justify-center',
              filterTab === 'active'
                ? 'bg-card text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <span>
              {isRtl ? (
                <>المفعلة ({activeCount})</>
              ) : (
                <>Active<span className="hidden sm:inline"> Suite</span> ({activeCount})</>
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('planned')}
            className={cn(
              'px-1.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center justify-center',
              filterTab === 'planned'
                ? 'bg-card text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <span>
              {isRtl ? (
                <>قيد التطوير ({MODULE_REGISTRY.length - activeCount})</>
              ) : (
                <>Planned<span className="hidden sm:inline"> Add-ons</span> ({MODULE_REGISTRY.length - activeCount})</>
              )}
            </span>
          </button>
        </div>
      </div>

      {/* 4. Plan Matrix (if not open plan) */}
      <PlanPackaging organizationId={orgId} />

      {/* 5. Responsive Module Cards Grid — 2-per-row on Mobile, 3-per-row on Desktop */}
      {isLoading ? (
        <div className="p-4 bg-card border border-border rounded-2xl">
          <SkeletonTable rows={5} />
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
          {filteredModules.map((moduleDef) => {
            const Icon = ICON_MAP[moduleDef.icon] || WalletCards;
            const isActive = activeModuleKeys.has(moduleDef.key);

            return (
              <div
                key={moduleDef.key}
                className={cn(
                  'p-3 sm:p-5 rounded-2xl bg-card border transition-all duration-200 flex flex-col justify-between group shadow-xs hover:shadow-md min-w-0',
                  isActive
                    ? 'border-border hover:border-primary/40'
                    : 'border-border/60 bg-muted/20 opacity-80'
                )}
              >
                <div>
                  {/* Card Header: Icon, Name, and Status Badge */}
                  <div className="flex items-start justify-between gap-1.5 sm:gap-3">
                    <div
                      className={cn(
                        'w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 shadow-xs',
                        isActive
                          ? 'bg-primary/10 text-primary border border-primary/20'
                          : 'bg-muted text-muted-foreground border border-border'
                      )}
                    >
                      <Icon className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
                    </div>

                    <span
                      className={cn(
                        'inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-bold px-1.5 sm:px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0',
                        isActive
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : 'bg-muted text-muted-foreground border-border'
                      )}
                    >
                      {isActive ? (
                        <>
                          <CheckCircle2 size={11} className="shrink-0" />
                          <span>{t('Included', 'مشمول ومفعل')}</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck size={11} className="text-amber-500 shrink-0" />
                          <span>{isRtl ? 'قريباً' : <><span className="sm:hidden">Soon</span><span className="hidden sm:inline">Coming Soon</span></>}</span>
                        </>
                      )}
                    </span>
                  </div>

                  {/* Module Title & Description */}
                  <div className="mt-2.5 sm:mt-3.5 space-y-1">
                    <h3 className="font-bold text-foreground text-xs sm:text-sm group-hover:text-primary transition-colors leading-snug">
                      {(isRtl ? moduleDef.nameAr : moduleDef.name).replace(/^Nexus\s+/i, 'KB ')}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                      {isRtl ? moduleDef.descriptionAr : moduleDef.description}
                    </p>
                  </div>
                </div>

                {/* Card Footer: Quick Route Navigation */}
                {isActive && moduleDef.route && (
                  <div className="mt-3 sm:mt-4 pt-2.5 sm:pt-3 border-t border-border/60 flex items-center justify-end">
                    <Link href={moduleDef.route}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 sm:px-2.5 text-[11px] sm:text-xs font-bold text-primary hover:text-primary hover:bg-primary/10 rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        <span>{t('Open', 'فتح')}</span>
                        {isRtl ? <ArrowRight size={13} /> : <ChevronRight size={13} />}
                      </Button>
                    </Link>
                  </div>
                )}
              </div>
            );
          })}

          {!filteredModules.length && (
            <div className="col-span-full py-16 text-center text-xs text-muted-foreground bg-card rounded-2xl border border-border">
              <Boxes className="w-10 h-10 mx-auto text-muted-foreground/40 mb-2" />
              <p className="font-semibold text-foreground text-sm">{t('No modules found', 'لا توجد وحدات مطابقة')}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{t('Try adjusting your search query or filter tab.', 'جرب تغيير كلمة البحث أو التصفية.')}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
