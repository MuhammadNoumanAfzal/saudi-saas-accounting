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
  Sparkles,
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
      {/* 1. Executive Header & Action Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 rounded-2xl bg-card border border-border shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-extrabold uppercase tracking-wider border border-primary/20">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>{t('SaaS Module Control', 'إدارة وتفعيل الوحدات')}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
              <ShieldCheck size={13} /> {t('Backend Enforced', 'مؤمن سحابياً')}
            </span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-foreground">
            {t('Workspace Modules', 'وحدات النظام والخدمات')}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t(
              'Explore platform modules, active business workflows, and Saudi ZATCA compliance features included with your workspace.',
              'استكشاف وحدات النظام المتاحة، مساحات العمل التشغيلية، وميزات الامتثال الزكوي المشمولة في منشأتك.'
            )}
          </p>
        </div>

        {/* Action Toolbar */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 shrink-0">
          <Button
            type="button"
            onClick={() => refetch()}
            variant="outline"
            size="sm"
            disabled={isFetching}
            className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-muted text-foreground transition-all duration-200 text-xs font-semibold cursor-pointer shrink-0 shadow-xs flex items-center gap-1.5"
            title={t('Refresh Modules', 'تحديث')}
          >
            <RefreshCw className={cn('w-3.5 h-3.5 text-muted-foreground', isFetching && 'animate-spin text-primary')} />
            <span className="text-xs">{t('Refresh', 'تحديث')}</span>
          </Button>
        </div>
      </div>

      {/* 2. Top Metric Cards */}
      <ModuleKpiCards totalModules={MODULE_REGISTRY.length} activeModules={activeCount} isLoading={isLoading} />

      {/* 3. Search Bar & Segmented Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-card border border-border shadow-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder={t('Search modules by name or key...', 'البحث باسم الوحدة أو الرمز...')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-9 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
          />
        </div>

        {/* Category Filter Pills */}
        <div className="inline-flex p-1 rounded-xl bg-muted/60 border border-border/60 shrink-0">
          <button
            type="button"
            onClick={() => setFilterTab('all')}
            className={cn(
              'px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer',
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
              'px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer',
              filterTab === 'active'
                ? 'bg-card text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t('Active Suite', 'المفعلة')} ({activeCount})
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('planned')}
            className={cn(
              'px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer',
              filterTab === 'planned'
                ? 'bg-card text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t('Planned Add-ons', 'قيد التطوير')} ({MODULE_REGISTRY.length - activeCount})
          </button>
        </div>
      </div>

      {/* 4. Plan Matrix (if not open plan) */}
      <PlanPackaging organizationId={orgId} />

      {/* 5. Responsive Module Cards Grid */}
      {isLoading ? (
        <div className="p-4 bg-card border border-border rounded-2xl">
          <SkeletonTable rows={5} />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredModules.map((moduleDef) => {
            const Icon = ICON_MAP[moduleDef.icon] || WalletCards;
            const isActive = activeModuleKeys.has(moduleDef.key);

            return (
              <div
                key={moduleDef.key}
                className={cn(
                  'p-5 rounded-2xl bg-card border transition-all duration-200 flex flex-col justify-between group shadow-xs hover:shadow-md',
                  isActive
                    ? 'border-border hover:border-primary/40'
                    : 'border-border/60 bg-muted/20 opacity-80'
                )}
              >
                <div>
                  {/* Card Header: Icon, Name, and Status Badge */}
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={cn(
                        'w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 shadow-xs',
                        isActive
                          ? 'bg-primary/10 text-primary border border-primary/20'
                          : 'bg-muted text-muted-foreground border border-border'
                      )}
                    >
                      <Icon size={20} />
                    </div>

                    <span
                      className={cn(
                        'inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border',
                        isActive
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : 'bg-muted text-muted-foreground border-border'
                      )}
                    >
                      {isActive ? (
                        <>
                          <CheckCircle2 size={12} />
                          <span>{t('Included', 'مشمول ومفعل')}</span>
                        </>
                      ) : (
                        <>
                          <Sparkles size={11} className="text-amber-500" />
                          <span>{t('Coming Soon', 'قيد التطوير')}</span>
                        </>
                      )}
                    </span>
                  </div>

                  {/* Module Title & Key */}
                  <div className="mt-3.5 space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-foreground text-sm group-hover:text-primary transition-colors">
                        {isRtl ? moduleDef.nameAr : moduleDef.name}
                      </h3>
                      <span className="font-mono text-[10px] bg-muted px-2 py-0.5 rounded text-muted-foreground border border-border/80">
                        {moduleDef.key}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                      {isRtl ? moduleDef.descriptionAr : moduleDef.description}
                    </p>
                  </div>

                  {/* Feature Tags */}
                  {moduleDef.features && moduleDef.features.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-border/60">
                      {moduleDef.features.map((f) => (
                        <span
                          key={f}
                          className="text-[10px] font-semibold text-muted-foreground bg-muted/50 px-2 py-0.5 rounded border border-border/60"
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Card Footer: Quick Route Navigation */}
                <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground font-semibold">
                    {isActive ? t('Ready to use', 'جاهز للاستخدام') : t('Phase roadmap', 'خريطة التطوير')}
                  </span>

                  {isActive && moduleDef.route ? (
                    <Link href={moduleDef.route}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2.5 text-xs font-bold text-primary hover:text-primary hover:bg-primary/10 rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        <span>{t('Open', 'فتح')}</span>
                        {isRtl ? <ArrowRight size={13} /> : <ChevronRight size={13} />}
                      </Button>
                    </Link>
                  ) : (
                    <span className="text-[11px] font-mono text-muted-foreground">
                      v2.0
                    </span>
                  )}
                </div>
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
