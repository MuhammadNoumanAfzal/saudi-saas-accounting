import { useState, useMemo } from 'react';
import { Link } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { useGetCurrentSession, customFetch } from '@workspace/api-client-react';
import { useTranslation, formatCurrency, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RefreshCw, Download, Search, FolderKanban, ChevronDown, Check } from 'lucide-react';

export function ProjectProfitabilityPage() {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId =
    session?.preferences?.currentOrganizationId ||
    session?.organizations?.[0]?.organization.id ||
    '';

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [typePickerOpen, setTypePickerOpen] = useState(false);

  const { data: rows = [], isLoading, refetch } = useQuery<any[]>({
    queryKey: ['project-profitability', orgId],
    enabled: !!orgId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/reports/project-profitability`),
  });

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (typeFilter !== 'ALL' && r.type !== typeFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          String(r.nameEn || '').toLowerCase().includes(q) ||
          String(r.code || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [rows, search, typeFilter]);

  const totals = useMemo(() => {
    const revenue = filtered.reduce((a, r) => a + Number(r.revenue || 0), 0);
    const totalCost = filtered.reduce((a, r) => a + Number(r.totalCost || 0), 0);
    const netProfit = revenue - totalCost;
    const margin = revenue > 0 ? Math.round((netProfit / revenue) * 1000) / 10 : 0;
    return { revenue, totalCost, netProfit, margin };
  }, [filtered]);

  const handleExportCsv = () => {
    if (!filtered.length) return;
    const headers = ['Code', 'Name', 'Type', 'Revenue (SAR)', 'Direct Costs (SAR)', 'Expenses (SAR)', 'Net Profit (SAR)', 'Margin %', 'Budget (SAR)'];
    const csvRows = filtered.map((r) => [
      `"${r.code}"`,
      `"${String(r.nameEn || '').replace(/"/g, '""')}"`,
      `"${r.type}"`,
      `"${Number(r.revenue).toFixed(2)}"`,
      `"${Number(r.directCosts).toFixed(2)}"`,
      `"${Number(r.expenses).toFixed(2)}"`,
      `"${Number(r.netProfit).toFixed(2)}"`,
      `"${r.marginPct}%"`,
      `"${Number(r.budget).toFixed(2)}"`,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...csvRows.map((x) => x.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `project_profitability_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 fade-up pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
          {t('Project Profitability', 'ربحية المشاريع ومراكز التكلفة')}
        </h1>
        <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="h-9 w-9 sm:w-auto px-0 sm:px-3 rounded-xl shrink-0 cursor-pointer">
            <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCsv} className="h-9 px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 cursor-pointer">
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{isRtl ? 'تصدير CSV' : <><span className="sm:hidden">CSV</span><span className="hidden sm:inline">Export CSV</span></>}</span>
          </Button>
          <Link href="/accounting/cost-centers" className="flex-1 sm:flex-none min-w-0">
            <Button className="h-9 w-full sm:w-auto px-2.5 sm:px-3.5 rounded-xl bg-[#027C45] hover:bg-[#026437] text-white text-[11px] sm:text-xs font-bold gap-1 sm:gap-1.5 whitespace-nowrap cursor-pointer">
              <FolderKanban className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t('Manage Cost Centers', 'إدارة مراكز التكلفة')}</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* 2x2 Mobile / 4-col Desktop KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4 shadow-xs min-w-0">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground truncate">{t('Total Revenue', 'إجمالي الإيرادات')}</p>
          <p className="text-base sm:text-2xl font-black mt-1 tabular-nums truncate">
            {formatCurrency(totals.revenue, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4 shadow-xs min-w-0">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground truncate">{t('Total Costs', 'إجمالي التكاليف')}</p>
          <p className="text-base sm:text-2xl font-black mt-1 text-amber-600 tabular-nums truncate">
            {formatCurrency(totals.totalCost, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4 shadow-xs min-w-0">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground truncate">{t('Net Profit', 'صافي الربح')}</p>
          <p className={cn('text-base sm:text-2xl font-black mt-1 tabular-nums truncate', totals.netProfit >= 0 ? 'text-[#027C45]' : 'text-rose-600')}>
            {formatCurrency(totals.netProfit, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4 shadow-xs min-w-0">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground truncate">{t('Overall Margin', 'هامش الربح')}</p>
          <p className="text-xl sm:text-2xl font-black mt-1 text-[#027C45] tabular-nums">{totals.margin}%</p>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-muted-foreground absolute top-1/2 -translate-y-1/2 start-3" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search project or cost center...', 'ابحث عن مشروع...')}
              className="ps-9 rounded-xl"
            />
          </div>
          <Popover open={typePickerOpen} onOpenChange={setTypePickerOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="h-10 w-full sm:w-44 px-3 rounded-xl border border-border bg-background text-sm font-medium text-foreground cursor-pointer hover:border-[#027C45]/50 flex items-center justify-between gap-2 transition-colors shrink-0"
              >
                <span className="truncate text-start">
                  {typeFilter === 'ALL' ? t('All Types', 'جميع الأنواع') : typeFilter}
                </span>
                <ChevronDown className={cn('w-4 h-4 text-muted-foreground shrink-0 transition-transform', typePickerOpen && 'rotate-180')} />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              sideOffset={6}
              collisionPadding={12}
              className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] p-1.5 rounded-xl border border-border bg-card shadow-xl z-50"
            >
              <div className="space-y-0.5">
                {[
                  { value: 'ALL', label: t('All Types', 'جميع الأنواع') },
                  { value: 'PROJECT', label: 'PROJECT' },
                  { value: 'DEPARTMENT', label: 'DEPARTMENT' },
                  { value: 'BRANCH', label: 'BRANCH' },
                ].map((opt) => {
                  const isSelected = typeFilter === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setTypeFilter(opt.value);
                        setTypePickerOpen(false);
                      }}
                      className={cn(
                        'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-start text-xs font-medium transition-colors cursor-pointer',
                        isSelected ? 'bg-[#027C45]/10 text-[#027C45] font-semibold' : 'text-foreground hover:bg-muted',
                      )}
                    >
                      <span className="truncate">{opt.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-[#027C45]" />}
                    </button>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>
        </div>

        <div className="-mx-3.5 px-3.5 sm:mx-0 sm:px-0 overflow-x-auto">
          <table className="w-full min-w-[700px] text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground uppercase whitespace-nowrap">
                <th className="py-3 px-3 text-start">{t('Project / Cost Center', 'المشروع / المركز')}</th>
                <th className="py-3 px-3 text-end">{t('Revenue', 'الإيرادات')}</th>
                <th className="py-3 px-3 text-end">{t('Direct Costs', 'التكاليف المباشرة')}</th>
                <th className="py-3 px-3 text-end">{t('Expenses', 'المصروفات')}</th>
                <th className="py-3 px-3 text-end">{t('Net Profit', 'صافي الربح')}</th>
                <th className="py-3 px-3 text-end">{t('Margin', 'الهامش')}</th>
                <th className="py-3 px-3 text-start">{t('Budget Used', 'استهلاك الميزانية')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-muted-foreground">
                    {t('No projects or cost centers found.', 'لا توجد مشاريع أو مراكز تكلفة بعد.')}
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/30 whitespace-nowrap">
                    <td className="py-3 px-3">
                      <p className="font-bold text-foreground">{isRtl ? r.nameAr || r.nameEn : r.nameEn}</p>
                      <p className="text-xs text-muted-foreground font-mono">{r.code} · {r.type}</p>
                    </td>
                    <td className="py-3 px-3 text-end font-semibold tabular-nums">SAR {Number(r.revenue).toFixed(2)}</td>
                    <td className="py-3 px-3 text-end tabular-nums">SAR {Number(r.directCosts).toFixed(2)}</td>
                    <td className="py-3 px-3 text-end tabular-nums">SAR {Number(r.expenses).toFixed(2)}</td>
                    <td className={cn('py-3 px-3 text-end font-black tabular-nums', r.netProfit >= 0 ? 'text-[#027C45]' : 'text-rose-600')}>
                      SAR {Number(r.netProfit).toFixed(2)}
                    </td>
                    <td className="py-3 px-3 text-end font-bold tabular-nums">{r.marginPct}%</td>
                    <td className="py-3 px-3 min-w-[140px]">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="text-muted-foreground tabular-nums">{r.budgetUsedPct}%</span>
                        <span className="text-muted-foreground tabular-nums">SAR {Number(r.budget).toFixed(0)}</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className={cn('h-full rounded-full', r.budgetUsedPct > 100 ? 'bg-rose-500' : 'bg-[#027C45]')}
                          style={{ width: `${Math.min(r.budgetUsedPct, 100)}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
