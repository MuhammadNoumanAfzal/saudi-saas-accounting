import { useState } from 'react';
import { Link } from 'wouter';
import {
  useGetCurrentSession,
  useGetDashboardAnalytics,
  getGetDashboardAnalyticsQueryKey,
} from '@workspace/api-client-react';
import { Button } from '@/components/ui/button';
import { useTranslation, formatCurrency, cn } from '@/lib/utils';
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
  PieChart,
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
  const [hoveredSlice, setHoveredSlice] = useState<'revenue' | 'expenses' | 'profit' | null>(null);

  const { data: analytics, isLoading, refetch } = useGetDashboardAnalytics(orgId, {
    query: {
      queryKey: getGetDashboardAnalyticsQueryKey(orgId),
      enabled: !!orgId,
      staleTime: 10 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
      refetchOnWindowFocus: false,
    },
  });

  const revenue = Number(analytics?.totalRevenueYtd || 0);
  const expenses = Number(analytics?.totalExpensesYtd || 0);
  const netProfit = Number(analytics?.netProfitYtd ?? revenue - expenses);
  const currency = analytics?.currency || 'SAR';
  const marginPct =
    analytics?.netMarginPercentage ??
    (revenue > 0 ? Math.max(0, Math.min(100, Math.round((netProfit / revenue) * 100))) : 0);
  const expenseRatioPct =
    revenue > 0 ? Math.max(0, Math.min(100, Math.round((expenses / revenue) * 100))) : 0;

  // Interactive SVG Donut Chart values
  const totalVol = Math.max(revenue + expenses, 1);
  const revShare = revenue > 0 ? (revenue / totalVol) * 100 : 50;
  const expShare = expenses > 0 ? (expenses / totalVol) * 100 : 50;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const revDash = (revShare / 100) * circumference;
  const expDash = (expShare / 100) * circumference;

  const activeDonutLabel =
    hoveredSlice === 'revenue'
      ? t('Revenue YTD', 'الإيرادات')
      : hoveredSlice === 'expenses'
      ? t('Expenses YTD', 'المصروفات')
      : t('Net Profit', 'صافي الربح');

  const activeDonutValue =
    hoveredSlice === 'revenue'
      ? revenue
      : hoveredSlice === 'expenses'
      ? expenses
      : netProfit;

  return (
    <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6 fade-up pb-12">
      {/* 1. Clean Executive Header & Aligned Responsive Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground truncate">
            {t('Finance Overview', 'نظرة عامة على المالية')}
          </h1>
          <Button
            type="button"
            onClick={() => refetch()}
            variant="outline"
            size="sm"
            className="lg:hidden h-8.5 w-8.5 p-0 rounded-xl border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer flex items-center justify-center shrink-0"
            title={t('Refresh', 'تحديث')}
          >
            <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin text-primary')} />
          </Button>
        </div>

        {/* 2x2 neat grid on mobile, single row on sm+ */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <Link href="/finance/invoices" className="w-full sm:w-auto">
            <Button
              type="button"
              className="w-full sm:w-auto h-9 px-3.5 rounded-xl bg-[#027C45] hover:bg-[#026437] text-white shadow-xs transition-all text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="truncate">{t('New Invoice', 'فاتورة جديدة')}</span>
            </Button>
          </Link>

          <Link href="/finance/bills" className="w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-auto h-9 px-3 rounded-xl border border-border bg-card hover:bg-muted text-foreground text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <span className="truncate">{t('Record Bill', 'فاتورة مشتريات')}</span>
            </Button>
          </Link>

          <Link href="/finance/expenses" className="w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-auto h-9 px-3 rounded-xl border border-border bg-card hover:bg-muted text-foreground text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Receipt className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="truncate">{t('Log Expense', 'تسجيل مصروف')}</span>
            </Button>
          </Link>

          <Link href="/accounting/journal-entries" className="w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-auto h-9 px-3 rounded-xl border border-border bg-card hover:bg-muted text-foreground text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Landmark className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <span className="truncate">{t('Journal Entry', 'قيد محاسبي')}</span>
            </Button>
          </Link>

          <Button
            type="button"
            onClick={() => refetch()}
            variant="outline"
            size="sm"
            className="hidden lg:flex h-9 w-9 p-0 rounded-xl border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer items-center justify-center shrink-0"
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
          {/* 2. Executive KPI Scorecard (2x2 on mobile, 4-col on desktop) */}
          <KpiCards analytics={analytics} isRtl={isRtl} />

          {/* 3. Main Visual Analytics Row: 8-col Performance Chart + 4-col Financial Health & Reports */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
            <div className="lg:col-span-8 min-w-0">
              <TrendChart analytics={analytics} isRtl={isRtl} />
            </div>

            <div className="lg:col-span-4 flex flex-col gap-5">
              <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4 flex-1 flex flex-col justify-between">
                <div className="space-y-4">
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
                      <span className="font-bold text-foreground tabular-nums">{marginPct}%</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#027C45] transition-all duration-500"
                        style={{ width: `${Math.max(marginPct, 2)}%` }}
                      />
                    </div>
                  </div>

                  {/* Operating Expense Ratio Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground font-medium">
                        {t('Expense Ratio', 'نسبة المصروفات')}
                      </span>
                      <span className="font-bold text-foreground tabular-nums">{expenseRatioPct}%</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500 transition-all duration-500"
                        style={{ width: `${Math.max(expenseRatioPct, 2)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Quick Financial Reports Links */}
                <div className="pt-3 border-t border-border/70 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {t('Quick Reports', 'التقارير السريعة')}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-1.5">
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

          {/* 4. Interactive Revenue vs Expenses Donut Chart + Cash Flow & Liquidity */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
            <div className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 shadow-xs flex flex-col justify-between gap-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                    <PieChart className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-foreground">
                      {t('Revenue vs Expenses Mix', 'توزيع الإيرادات والمصروفات')}
                    </h2>
                    <p className="text-[11px] text-muted-foreground">
                      {t('Hover segments to inspect values', 'مرر المؤشر لعرض التفاصيل')}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-6 py-2">
                <div className="relative w-36 h-36 shrink-0">
                  <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke="currentColor"
                      className="text-muted/40"
                      strokeWidth="16"
                    />
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke="#027C45"
                      strokeWidth={hoveredSlice === 'revenue' ? '20' : '16'}
                      strokeDasharray={`${revDash} ${circumference}`}
                      strokeLinecap="round"
                      className="transition-all duration-300 cursor-pointer"
                      onMouseEnter={() => setHoveredSlice('revenue')}
                      onMouseLeave={() => setHoveredSlice(null)}
                    />
                    <circle
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke="#f59e0b"
                      strokeWidth={hoveredSlice === 'expenses' ? '20' : '16'}
                      strokeDasharray={`${expDash} ${circumference}`}
                      strokeDashoffset={-revDash}
                      strokeLinecap="round"
                      className="transition-all duration-300 cursor-pointer"
                      onMouseEnter={() => setHoveredSlice('expenses')}
                      onMouseLeave={() => setHoveredSlice(null)}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
                    <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                      {activeDonutLabel}
                    </span>
                    <span className="text-xs sm:text-sm font-black text-foreground tabular-nums mt-0.5">
                      {formatCurrency(activeDonutValue, currency, isRtl ? 'ar-SA' : 'en-US')}
                    </span>
                  </div>
                </div>

                <div className="w-full sm:flex-1 space-y-2.5">
                  <div
                    onMouseEnter={() => setHoveredSlice('revenue')}
                    onMouseLeave={() => setHoveredSlice(null)}
                    className={cn(
                      'flex items-center justify-between p-2.5 rounded-xl border transition-colors cursor-pointer',
                      hoveredSlice === 'revenue' ? 'border-[#027C45]/50 bg-emerald-500/5' : 'border-border/60 bg-muted/20'
                    )}
                  >
                    <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#027C45]" />
                      {t('Revenue', 'الإيرادات')}
                    </span>
                    <span className="text-xs font-bold text-foreground tabular-nums">
                      {Math.round(revShare)}%
                    </span>
                  </div>

                  <div
                    onMouseEnter={() => setHoveredSlice('expenses')}
                    onMouseLeave={() => setHoveredSlice(null)}
                    className={cn(
                      'flex items-center justify-between p-2.5 rounded-xl border transition-colors cursor-pointer',
                      hoveredSlice === 'expenses' ? 'border-amber-500/50 bg-amber-500/5' : 'border-border/60 bg-muted/20'
                    )}
                  >
                    <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                      {t('Expenses', 'المصروفات')}
                    </span>
                    <span className="text-xs font-bold text-foreground tabular-nums">
                      {Math.round(expShare)}%
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 min-w-0">
              <CashFlowHighlights analytics={analytics} isRtl={isRtl} />
            </div>
          </div>

          {/* 5. Full-Width Spacious Receivables & Payables Aging Row */}
          <div className="min-w-0">
            <AgingBreakdown analytics={analytics} isRtl={isRtl} />
          </div>
        </div>
      )}
    </div>
  );
}
