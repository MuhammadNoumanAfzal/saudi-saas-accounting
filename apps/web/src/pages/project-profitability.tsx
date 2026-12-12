import { useState, useMemo } from 'react';
import { Link } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { useGetCurrentSession, customFetch } from '@workspace/api-client-react';
import { useTranslation, formatCurrency, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RefreshCw, Download, Search, FolderKanban } from 'lucide-react';

export function ProjectProfitabilityPage() {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId =
    session?.preferences?.currentOrganizationId ||
    session?.organizations?.[0]?.organization.id ||
    '';

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');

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
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="h-9 rounded-xl">
            <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCsv} className="h-9 rounded-xl text-xs gap-1.5">
            <Download className="w-3.5 h-3.5" /> {t('Export CSV', 'تصدير CSV')}
          </Button>
          <Link href="/accounting/cost-centers">
            <Button className="h-9 px-3.5 rounded-xl bg-[#027C45] hover:bg-[#026437] text-white text-xs font-bold gap-1.5">
              <FolderKanban className="w-3.5 h-3.5" /> {t('Manage Cost Centers', 'إدارة مراكز التكلفة')}
            </Button>
          </Link>
        </div>
      </div>

      {/* 2x2 Mobile / 4-col Desktop KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Total Revenue', 'إجمالي الإيرادات')}</p>
          <p className="text-base sm:text-2xl font-black mt-1 tabular-nums truncate">
            {formatCurrency(totals.revenue, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Total Costs', 'إجمالي التكاليف')}</p>
          <p className="text-base sm:text-2xl font-black mt-1 text-amber-600 tabular-nums truncate">
            {formatCurrency(totals.totalCost, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Net Profit', 'صافي الربح')}</p>
          <p className={cn('text-base sm:text-2xl font-black mt-1 tabular-nums truncate', totals.netProfit >= 0 ? 'text-[#027C45]' : 'text-rose-600')}>
            {formatCurrency(totals.netProfit, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Overall Margin', 'هامش الربح')}</p>
          <p className="text-xl sm:text-2xl font-black mt-1 text-[#027C45] tabular-nums">{totals.margin}%</p>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted-foreground absolute top-1/2 -translate-y-1/2 start-3" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search project or cost center...', 'ابحث عن مشروع...')}
              className="ps-9 rounded-xl"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-border bg-background text-sm font-medium"
          >
            <option value="ALL">{t('All Types', 'جميع الأنواع')}</option>
            <option value="PROJECT">PROJECT</option>
            <option value="DEPARTMENT">DEPARTMENT</option>
            <option value="BRANCH">BRANCH</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground uppercase">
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
                  <tr key={r.id} className="hover:bg-muted/30">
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
