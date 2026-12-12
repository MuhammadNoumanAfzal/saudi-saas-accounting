import { Link } from 'wouter';
import { Card } from '@/components/ui/card';
import { useTranslation, formatCurrency, cn } from '@/lib/utils';
import { TrendingUp, TrendingDown, ShieldCheck, ArrowUpRight, ChevronRight, Wallet } from 'lucide-react';
import type { ExecutiveDashboardAnalytics } from '@workspace/api-client-react';

interface KpiCardsProps {
  analytics?: ExecutiveDashboardAnalytics;
  isRtl: boolean;
}

export function KpiCards({ analytics, isRtl }: KpiCardsProps) {
  const { t } = useTranslation();

  const revenueYtd = Number(analytics?.totalRevenueYtd || 0);
  const expensesYtd = Number(analytics?.totalExpensesYtd || 0);
  const netProfitYtd = Number(analytics?.netProfitYtd || 0);
  const netVatLiability = Number(analytics?.netVatLiability || 0);
  const marginPct = analytics?.netMarginPercentage ?? (revenueYtd > 0 ? Math.round((netProfitYtd / revenueYtd) * 100) : 0);

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {/* Card 1: Revenue YTD */}
      <Card className="p-3.5 sm:p-5 bg-card border-border shadow-xs hover:shadow-md hover:border-emerald-500/40 transition-all rounded-2xl relative overflow-hidden group">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[10px] sm:text-xs font-semibold text-muted-foreground uppercase tracking-wider truncate">
            {t('Revenue YTD', 'إجمالي الإيرادات')}
          </span>
          <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <TrendingUp className="w-3.5 h-3.5 sm:w-4.5 sm:h-4.5" />
          </div>
        </div>
        <div className="text-base sm:text-2xl font-black mt-2 text-foreground font-mono tabular-nums tracking-tight truncate">
          {formatCurrency(revenueYtd, analytics?.currency || 'SAR', isRtl ? 'ar-SA' : 'en-US')}
        </div>
        <div className="text-xs text-muted-foreground mt-2 flex items-center justify-between">
          <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>{t('Posted Invoices', 'الفواتير المرحلة')}</span>
          </span>
          <span className="font-mono text-[11px] text-muted-foreground">
            {analytics?.currency || 'SAR'}
          </span>
        </div>
      </Card>

      {/* Card 2: Expenses YTD */}
      <Card className="p-3.5 sm:p-5 bg-card border-border shadow-xs hover:shadow-md hover:border-amber-500/40 transition-all rounded-2xl relative overflow-hidden group">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[10px] sm:text-xs font-semibold text-muted-foreground uppercase tracking-wider truncate">
            {t('Expenses YTD', 'إجمالي المصروفات')}
          </span>
          <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <TrendingDown className="w-3.5 h-3.5 sm:w-4.5 sm:h-4.5" />
          </div>
        </div>
        <div className="text-base sm:text-2xl font-black mt-2 text-foreground font-mono tabular-nums tracking-tight truncate">
          {formatCurrency(expensesYtd, analytics?.currency || 'SAR', isRtl ? 'ar-SA' : 'en-US')}
        </div>
        <div className="text-xs text-muted-foreground mt-2 flex items-center justify-between">
          <span>{t('Bills & Operating Costs', 'المشتريات والمصروفات')}</span>
          <span className="font-mono text-[11px] font-semibold text-amber-600 dark:text-amber-400">
            {revenueYtd > 0 ? Math.round((expensesYtd / revenueYtd) * 100) : 0}% of Rev
          </span>
        </div>
      </Card>

      {/* Card 3: Net Profit YTD */}
      <Card className="p-3.5 sm:p-5 bg-card border-border shadow-xs hover:shadow-md hover:border-primary/40 transition-all rounded-2xl relative overflow-hidden group">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[10px] sm:text-xs font-semibold text-muted-foreground uppercase tracking-wider truncate">
            {t('Net Profit YTD', 'صافي الأرباح')}
          </span>
          <span className="text-[10px] sm:text-[11px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 shrink-0">
            {marginPct}%
          </span>
        </div>
        <div className={cn(
          'text-base sm:text-2xl font-black mt-2 font-mono tabular-nums tracking-tight truncate',
          netProfitYtd >= 0 ? 'text-primary' : 'text-destructive'
        )}>
          {formatCurrency(netProfitYtd, analytics?.currency || 'SAR', isRtl ? 'ar-SA' : 'en-US')}
        </div>
        <div className="text-xs text-muted-foreground mt-2 flex items-center justify-between">
          <span>{t('Net Margin', 'صافي الدخل بعد المصروفات')}</span>
          <span className={cn('text-[11px] font-bold', netProfitYtd >= 0 ? 'text-emerald-600' : 'text-destructive')}>
            {netProfitYtd >= 0 ? t('Positive', 'موجب') : t('Deficit', 'عجز')}
          </span>
        </div>
      </Card>

      {/* Card 4: ZATCA Net VAT Liability */}
      <Card className="p-3.5 sm:p-5 bg-card border border-primary/25 shadow-xs hover:shadow-md transition-all rounded-2xl relative overflow-hidden group">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[10px] sm:text-xs font-bold text-primary uppercase tracking-wider truncate">
            {netVatLiability < 0 ? t('VAT Refundable', 'استرداد ضريبي') : t('Net VAT Payable', 'صافي الضريبة المستحقة')}
          </span>
          <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 sm:w-4.5 sm:h-4.5" />
          </div>
        </div>
        <div className="text-base sm:text-2xl font-black mt-2 text-foreground font-mono tabular-nums tracking-tight truncate">
          {formatCurrency(Math.abs(netVatLiability), analytics?.currency || 'SAR', isRtl ? 'ar-SA' : 'en-US')}
        </div>
        <div className="text-xs text-muted-foreground mt-2 flex items-center justify-between">
          <span>{t('ZATCA Tax Return', 'إقرار هيئة الزكاة')}</span>
          <Link href="/reports/zatca-vat-return" className="text-primary hover:underline text-xs font-semibold flex items-center gap-0.5 cursor-pointer">
            <span>{t('View Return', 'عرض الإقرار')}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </Card>
    </div>
  );
}
