import { Link } from 'wouter';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslation, formatCurrency, cn } from '@/lib/utils';
import { Landmark, ArrowUpRight, ArrowDownRight, ChevronRight, Scale } from 'lucide-react';
import type { ExecutiveDashboardAnalytics } from '@workspace/api-client-react';

interface CashFlowHighlightsProps {
  analytics?: ExecutiveDashboardAnalytics;
  isRtl: boolean;
}

export function CashFlowHighlights({ analytics, isRtl }: CashFlowHighlightsProps) {
  const { t } = useTranslation();

  const receivables = Number(analytics?.totalReceivables || 0);
  const payables = Number(analytics?.totalPayables || 0);
  const workingCapital = receivables - payables;
  const totalVolume = receivables + payables;
  const arPct = totalVolume > 0 ? Math.round((receivables / totalVolume) * 100) : 50;
  const apPct = totalVolume > 0 ? 100 - arPct : 50;

  return (
    <Card className="border-border bg-card rounded-2xl flex flex-col justify-between shadow-xs hover:shadow-md transition-shadow">
      <CardHeader className="pb-4 border-b border-border bg-muted/20">
        <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
          <Scale className="w-4.5 h-4.5 text-primary" />
          <span>{t('Cash Flow & Liquidity Highlights', 'السيولة والموقف المالي')}</span>
        </CardTitle>
        <p className="text-xs text-muted-foreground mt-0.5">
          {t('Working capital position and short-term liquidity balance.', 'رأس المال العامل ومقارنة الذمم المدينة والدائنة.')}
        </p>
      </CardHeader>

      <CardContent className="p-6 space-y-4 flex-1 flex flex-col justify-between">
        {/* Working Capital Position */}
        <div className="p-4 rounded-xl bg-gradient-to-br from-card to-primary/5 border border-primary/20 space-y-2 shadow-xs">
          <div className="flex justify-between items-center text-xs font-bold text-primary uppercase tracking-wider">
            <span>{t('Working Capital Position', 'رأس المال العامل')}</span>
            <span className={cn(
              'px-2.5 py-0.5 rounded-full text-[10px] font-bold border',
              workingCapital >= 0
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200'
            )}>
              {workingCapital >= 0 ? t('Positive Surplus', 'فائض تشغيلي') : t('Attention Needed', 'يحتاج متابعة')}
            </span>
          </div>

          <div className="text-2xl font-black font-mono text-foreground tabular-nums">
            {formatCurrency(workingCapital, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
          </div>

          {/* Visual Liquidity Proportion Bar Chart */}
          <div className="pt-2 space-y-1.5 border-t border-border/60">
            <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
              <span className="text-emerald-600 font-bold">{t('AR', 'مدين')} {arPct}%</span>
              <span className="text-amber-600 font-bold">{t('AP', 'دائن')} {apPct}%</span>
            </div>
            <div className="w-full bg-muted h-2 rounded-full overflow-hidden flex">
              <div
                className="bg-emerald-500 h-full transition-all duration-500"
                style={{ width: `${arPct}%` }}
                title={`Receivables: ${arPct}%`}
              />
              <div
                className="bg-amber-500 h-full transition-all duration-500"
                style={{ width: `${apPct}%` }}
                title={`Payables: ${apPct}%`}
              />
            </div>
          </div>
        </div>

        {/* Customer Receivables Card */}
        <Link href="/finance/customers">
          <div className="p-4 rounded-xl bg-card border border-border hover:border-emerald-500/50 hover:bg-emerald-500/5 transition-all cursor-pointer group shadow-xs">
            <div className="flex justify-between items-center text-xs font-bold">
              <span className="flex items-center gap-1.5 text-foreground">
                <ArrowUpRight className="w-4 h-4 text-emerald-600 group-hover:scale-110 transition-transform" />
                <span>{t('Customer Receivables (AR)', 'مستحقات العملاء (الذمم المدينة)')}</span>
              </span>
              <span className="text-primary hover:underline text-xs font-semibold flex items-center gap-0.5">
                <span>{t('View All', 'عرض الكل')}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="text-2xl font-black font-mono text-foreground mt-2 tabular-nums">
              {formatCurrency(receivables, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {t('Outstanding uncollected sales invoices', 'الفواتير المستحقة غير المحصلة')}
            </p>
          </div>
        </Link>

        {/* Supplier Payables Card */}
        <Link href="/finance/suppliers">
          <div className="p-4 rounded-xl bg-card border border-border hover:border-amber-500/50 hover:bg-amber-500/5 transition-all cursor-pointer group shadow-xs">
            <div className="flex justify-between items-center text-xs font-bold">
              <span className="flex items-center gap-1.5 text-foreground">
                <ArrowDownRight className="w-4 h-4 text-amber-600 group-hover:scale-110 transition-transform" />
                <span>{t('Supplier Payables (AP)', 'مستحقات الموردين (الذمم الدائنة)')}</span>
              </span>
              <span className="text-primary hover:underline text-xs font-semibold flex items-center gap-0.5">
                <span>{t('View All', 'عرض الكل')}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="text-2xl font-black font-mono text-foreground mt-2 tabular-nums">
              {formatCurrency(payables, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {t('Pending purchase bills and vendor dues', 'فواتير المشتريات المعلقة للدفع')}
            </p>
          </div>
        </Link>
      </CardContent>
    </Card>
  );
}
