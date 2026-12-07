import { useState } from 'react';
import { Link } from 'wouter';
import { 
  useGetCurrentSession, 
  useGetDashboardAnalytics, 
  getGetDashboardAnalyticsQueryKey 
} from '@workspace/api-client-react';
import { Button } from '@/components/ui/button';
import { useTranslation, cn } from '@/lib/utils';
import {
  Plus, 
  Receipt, 
  ShoppingBag, 
  Landmark, 
  ShieldCheck, 
  RefreshCw,
  BarChart3,
  Scale,
  Clock,
  Layers
} from 'lucide-react';
import { SkeletonKpiGrid, SkeletonTable } from '@/components/ui/platform-loader';
import { KpiCards } from './kpi-cards';
import { TrendChart } from './trend-chart';
import { CashFlowHighlights } from './cash-flow-highlights';
import { AgingBreakdown } from './aging-breakdown';

export function ExecutiveDashboard() {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';
  const [activeTab, setActiveTab] = useState<'trends' | 'liquidity' | 'aging'>('trends');

  // Optimized React Query configuration (10 mins staleTime for 0ms navigation latency)
  const { data: analytics, isLoading, refetch } = useGetDashboardAnalytics(orgId, {
    query: {
      queryKey: getGetDashboardAnalyticsQueryKey(orgId),
      enabled: !!orgId,
      staleTime: 10 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
      refetchOnWindowFocus: false,
    }
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6 sm:space-y-7 fade-up pb-12">
      {/* 1. Executive Welcome & Quick Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 rounded-2xl bg-gradient-to-r from-card via-card to-primary/5 border border-border shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-bold uppercase tracking-wider border border-primary/20">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
              <span>{t('Saudi Enterprise Intelligence', 'الذكاء المالي السعودي')}</span>
            </span>
            <span className="text-xs text-muted-foreground font-mono">SOCPA & ZATCA</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-foreground">
            {t('Executive Finance Overview', 'لوحة التحليلات والمركز المالي')}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t('Real-time consolidated analytics, cash flow trends, and ZATCA tax liabilities.', 'تحليلات مباشرة مجمعة، اتجاهات التدفق النقدي والالتزامات الضريبية.')}
          </p>
        </div>

        {/* Uniform Single-Line Action Toolbar */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar py-1 shrink-0 max-w-full">
          <Button
            type="button"
            onClick={() => refetch()}
            variant="outline"
            size="sm"
            className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-muted text-foreground transition-all duration-200 text-xs font-semibold cursor-pointer shrink-0 shadow-xs flex items-center gap-1.5"
            title={t('Refresh Analytics Data', 'تحديث البيانات')}
          >
            <RefreshCw className={cn('w-3.5 h-3.5 text-muted-foreground', isLoading && 'animate-spin text-primary')} />
            <span className="text-xs">{t('Refresh', 'تحديث')}</span>
          </Button>

          <Link href="/finance/invoices" className="shrink-0">
            <Button
              type="button"
              className="h-9 px-3.5 rounded-xl btn-primary shadow-xs hover:shadow-sm transition-all duration-200 text-xs font-bold cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{t('New Invoice', 'فاتورة جديدة')}</span>
            </Button>
          </Link>

          <Link href="/finance/bills" className="shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-muted text-foreground transition-all duration-200 text-xs font-semibold cursor-pointer shadow-xs flex items-center gap-1.5"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-muted-foreground" />
              <span>{t('Record Bill', 'فاتورة مشتريات')}</span>
            </Button>
          </Link>

          <Link href="/finance/expenses" className="shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-muted text-foreground transition-all duration-200 text-xs font-semibold cursor-pointer shadow-xs flex items-center gap-1.5"
            >
              <Receipt className="w-3.5 h-3.5 text-amber-500" />
              <span>{t('Log Expense', 'تسجيل مصروف')}</span>
            </Button>
          </Link>

          <Link href="/accounting/journal-entries" className="shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-muted text-foreground transition-all duration-200 text-xs font-semibold cursor-pointer shadow-xs flex items-center gap-1.5"
            >
              <Landmark className="w-3.5 h-3.5 text-muted-foreground" />
              <span>{t('Journal Entry', 'قيد محاسبي')}</span>
            </Button>
          </Link>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-6">
          <SkeletonKpiGrid />
          <SkeletonTable rows={4} />
        </div>
      ) : (
        <div className="space-y-6 sm:space-y-7">
          {/* 2. Executive Scorecard KPI Header Cards */}
          <KpiCards analytics={analytics} isRtl={isRtl} />

          {/* 3. Clean Modular Perspective Tabs (Decluttering all packed widgets) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/80 pb-3">
            <div className="inline-flex p-1 rounded-xl bg-muted/60 border border-border/60">
              <button
                type="button"
                onClick={() => setActiveTab('trends')}
                className={cn(
                  'flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer select-none',
                  activeTab === 'trends'
                    ? 'bg-card text-foreground shadow-xs border border-border/50'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <BarChart3 size={15} className={activeTab === 'trends' ? 'text-primary' : ''} />
                <span>{t('Revenue & Performance', 'الإيرادات والأداء')}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('liquidity')}
                className={cn(
                  'flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer select-none',
                  activeTab === 'liquidity'
                    ? 'bg-card text-foreground shadow-xs border border-border/50'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Scale size={15} className={activeTab === 'liquidity' ? 'text-primary' : ''} />
                <span>{t('Cash Flow & Liquidity', 'السيولة ورأس المال')}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('aging')}
                className={cn(
                  'flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer select-none',
                  activeTab === 'aging'
                    ? 'bg-card text-foreground shadow-xs border border-border/50'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Clock size={15} className={activeTab === 'aging' ? 'text-primary' : ''} />
                <span>{t('Aging & Credit Risk', 'أعمار الديون والذمم')}</span>
              </button>
            </div>

            <span className="text-xs text-muted-foreground">
              {activeTab === 'trends' && t('Viewing 6-month revenue, expense & net profit trends', 'معاينة اتجاهات الإيرادات والمصروفات والأرباح لـ 6 أشهر')}
              {activeTab === 'liquidity' && t('Viewing working capital, receivables & payables ratio', 'معاينة رأس المال العامل ونسبة الذمم المدينة للدائنة')}
              {activeTab === 'aging' && t('Viewing receivables & payables aging timeline distribution', 'معاينة توزيع أعمار الديون حسب فترات الاستحقاق')}
            </span>
          </div>

          {/* 4. Tab 1: Spacious Performance & Trend Chart View */}
          {activeTab === 'trends' && (
            <div className="space-y-6 fade-up">
              <TrendChart analytics={analytics} isRtl={isRtl} />
            </div>
          )}

          {/* 5. Tab 2: Focused Cash Flow & Liquidity Perspective */}
          {activeTab === 'liquidity' && (
            <div className="max-w-4xl mx-auto space-y-6 fade-up">
              <CashFlowHighlights analytics={analytics} isRtl={isRtl} />
            </div>
          )}

          {/* 6. Tab 3: Focused Aging & Credit Risk Perspective */}
          {activeTab === 'aging' && (
            <div className="space-y-6 fade-up">
              <AgingBreakdown analytics={analytics} isRtl={isRtl} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
