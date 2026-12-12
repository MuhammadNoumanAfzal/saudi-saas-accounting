import { Link } from 'wouter';
import {
  useGetCurrentSession,
  useGetDashboardAnalytics,
  getGetDashboardAnalyticsQueryKey,
} from '@workspace/api-client-react';
import { Button } from '@/components/ui/button';
import { useTranslation, cn } from '@/lib/utils';
import {
  Plus,
  Receipt,
  ShoppingBag,
  Landmark,
  RefreshCw,
  ArrowUpRight,
  FileSpreadsheet,
  Scale,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { SkeletonKpiGrid, SkeletonTable } from '@/components/ui/platform-loader';
import { KpiCards } from './kpi-cards';
import { TrendChart } from './trend-chart';
import { CashFlowHighlights } from './cash-flow-highlights';
import { AgingBreakdown } from './aging-breakdown';

export function ExecutiveDashboard() {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId =
    session?.preferences?.currentOrganizationId ||
    session?.organizations?.[0]?.organization.id ||
    '';

  const { data: analytics, isLoading, refetch } = useGetDashboardAnalytics(orgId, {
    query: {
      queryKey: getGetDashboardAnalyticsQueryKey(orgId),
      enabled: !!orgId,
      staleTime: 10 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
      refetchOnWindowFocus: false,
    },
  });

  const kpis = (analytics as any)?.kpis || {};
  const revenue = Number(kpis.revenueYtd || 0);
  const expenses = Number(kpis.expensesYtd || 0);
  const netProfit = Number(kpis.netProfitYtd ?? revenue - expenses);
  const marginPct = revenue > 0 ? Math.max(0, Math.min(100, Math.round((netProfit / revenue) * 100))) : 0;
  const expenseRatioPct = revenue > 0 ? Math.max(0, Math.min(100, Math.round((expenses / revenue) * 100))) : 0;

  return (
    <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6 fade-up pb-12">
      {/* 1. Clean Executive Header & Responsive Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
            {t('Finance Overview', 'نظرة عامة على المالية')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/finance/invoices">
            <Button
              type="button"
              className="h-9 px-3.5 rounded-xl bg-[#027C45] hover:bg-[#026437] text-white shadow-xs transition-all text-xs font-bold cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{t('New Invoice', 'فاتورة جديدة')}</span>
            </Button>
          </Link>

          <Link href="/finance/bills">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-muted text-foreground text-xs font-semibold cursor-pointer flex items-center gap-1.5"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-muted-foreground" />
              <span>{t('Record Bill', 'فاتورة مشتريات')}</span>
            </Button>
          </Link>

          <Link href="/finance/expenses">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-muted text-foreground text-xs font-semibold cursor-pointer flex items-center gap-1.5"
            >
              <Receipt className="w-3.5 h-3.5 text-amber-500" />
              <span>{t('Log Expense', 'تسجيل مصروف')}</span>
            </Button>
          </Link>

          <Link href="/accounting/journal-entries">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-muted text-foreground text-xs font-semibold cursor-pointer hidden sm:flex items-center gap-1.5"
            >
              <Landmark className="w-3.5 h-3.5 text-muted-foreground" />
              <span>{t('Journal Entry', 'قيد محاسبي')}</span>
            </Button>
          </Link>

          <Button
            type="button"
            onClick={() => refetch()}
            variant="outline"
            size="sm"
            className="h-9 w-9 p-0 rounded-xl border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer flex items-center justify-center"
            title={t('Refresh', 'تحديث')}
          >
            <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin text-primary')} />
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-6">
          <SkeletonKpiGrid />
          <SkeletonTable rows={4} />
        </div>
      ) : (
        <div className="space-y-5 sm:space-y-6">
          {/* 2. Executive KPI Scorecard */}
          <KpiCards analytics={analytics} isRtl={isRtl} />

          {/* 3. Main Visual Analytics Row: 8-col Performance Chart + 4-col Financial Health & Reports */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
            <div className="lg:col-span-8 min-w-0">
              <TrendChart analytics={analytics} isRtl={isRtl} />
            </div>

            <div className="lg:col-span-4 flex flex-col gap-5">
              {/* Visual Financial Health Card */}
              <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4 flex-1">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-lg bg-emerald-500/10 text-[#027C45] flex items-center justify-center">
                      <TrendingUp className="w-4 h-4" />
                    </div>
                    <h2 className="text-sm font-bold text-foreground">
                      {t('Financial Health', 'الصحة المالية')}
                    </h2>
                  </div>
                  <span className="text-xs font-bold text-[#027C45] bg-emerald-500/10 px-2.5 py-0.5 rounded-full">
                    {marginPct}% {t('Margin', 'هامش')}
                  </span>
                </div>

                {/* Profit Margin Visual Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground font-medium">
                      {t('Net Profit Margin', 'هامش صافي الربح')}
                    </span>
                    <span className="font-bold text-foreground">{marginPct}%</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#027C45] transition-all duration-500"
                      style={{ width: `${marginPct}%` }}
                    />
                  </div>
                </div>

                {/* Operating Expense Ratio Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground font-medium">
                      {t('Expense-to-Revenue Ratio', 'نسبة المصروفات للإيرادات')}
                    </span>
                    <span className="font-bold text-foreground">{expenseRatioPct}%</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-all duration-500"
                      style={{ width: `${expenseRatioPct}%` }}
                    />
                  </div>
                </div>

                {/* Quick Financial Reports Links */}
                <div className="pt-3 border-t border-border/70 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {t('Quick Reports', 'التقارير السريعة')}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
                    <Link
                      href="/reports/profit-and-loss"
                      className="flex items-center justify-between px-3 py-2 rounded-xl hover:bg-muted/70 transition-colors text-xs font-semibold text-foreground group"
                    >
                      <span className="flex items-center gap-2">
                        <FileSpreadsheet className="w-3.5 h-3.5 text-[#027C45]" />
                        {t('Profit & Loss', 'الأرباح والخسائر')}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground" />
                    </Link>
                    <Link
                      href="/reports/balance-sheet"
                      className="flex items-center justify-between px-3 py-2 rounded-xl hover:bg-muted/70 transition-colors text-xs font-semibold text-foreground group"
                    >
                      <span className="flex items-center gap-2">
                        <Scale className="w-3.5 h-3.5 text-sky-600" />
                        {t('Balance Sheet', 'الميزانية العمومية')}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground" />
                    </Link>
                    <Link
                      href="/reports/zatca-vat-return"
                      className="flex items-center justify-between px-3 py-2 rounded-xl hover:bg-muted/70 transition-colors text-xs font-semibold text-foreground group"
                    >
                      <span className="flex items-center gap-2">
                        <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                        {t('ZATCA VAT Return', 'إقرار ضريبة القيمة المضافة')}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Secondary Visual Row: Cash Flow & Liquidity + Receivables/Payables Aging (Always Visible) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-start">
            <div className="xl:col-span-6 min-w-0">
              <CashFlowHighlights analytics={analytics} isRtl={isRtl} />
            </div>
            <div className="xl:col-span-6 min-w-0">
              <AgingBreakdown analytics={analytics} isRtl={isRtl} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
