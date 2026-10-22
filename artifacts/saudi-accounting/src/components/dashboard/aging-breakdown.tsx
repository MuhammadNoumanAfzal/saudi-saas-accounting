import { Link } from 'wouter';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslation, formatCurrency, cn } from '@/lib/utils';
import { Clock, ChevronRight, ArrowRight, Users, ShoppingBag } from 'lucide-react';
import type { ExecutiveDashboardAnalytics } from '@workspace/api-client-react';

interface AgingBreakdownProps {
  analytics?: ExecutiveDashboardAnalytics;
  isRtl: boolean;
}

export function AgingBreakdown({ analytics, isRtl }: AgingBreakdownProps) {
  const { t } = useTranslation();

  const receivables = Number(analytics?.totalReceivables || 0);
  const payables = Number(analytics?.totalPayables || 0);

  const colorStyles = [
    { bg: 'bg-emerald-500', badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200' },
    { bg: 'bg-sky-500', badge: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border-sky-200' },
    { bg: 'bg-amber-500', badge: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200' },
    { bg: 'bg-rose-500', badge: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200' },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* 1. Customer Receivables (AR) Aging Breakdown */}
      <Card className="border-border bg-card rounded-2xl shadow-xs hover:shadow-md transition-shadow">
        <CardHeader className="pb-4 border-b border-border bg-muted/20">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <CardTitle className="text-base font-bold text-foreground flex items-center gap-2">
                <Clock className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{t('Customer Aging (AR)', 'أعمار ديون العملاء')}</span>
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                {t('Outstanding balances by invoice payment timeline.', 'توزيع الفواتير المستحقة حسب فترات الاستحقاق.')}
              </p>
            </div>

            <Link
              href="/finance/customers"
              className="px-3 py-1.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 text-xs font-bold flex items-center gap-1 shrink-0 transition-all cursor-pointer shadow-xs whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5" />
              <span>{t('Customers', 'العملاء')}</span>
              {isRtl ? <ArrowRight className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            </Link>
          </div>

          {/* Stacked Visual Distribution Bar */}
          {receivables > 0 && (
            <div className="pt-2">
              <div className="w-full bg-muted h-2 rounded-full overflow-hidden flex shadow-xs">
                {analytics?.arAging?.map((b, i) => {
                  const amt = Number(b.amount || 0);
                  const pct = Math.round((amt / receivables) * 100);
                  if (pct <= 0) return null;
                  return (
                    <div
                      key={i}
                      className={cn(colorStyles[i % 4].bg, 'h-full transition-all duration-500')}
                      style={{ width: `${pct}%` }}
                      title={`${b.labelEn || ''}: ${pct}%`}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </CardHeader>

        <CardContent className="p-4 space-y-2.5">
          {analytics?.arAging?.map((bucket, idx) => {
            const label = (isRtl ? bucket.labelAr : bucket.labelEn) || (bucket as any).bucket || '0-30 Days';
            const count = bucket.count ?? 0;
            const amount = Number(bucket.amount || 0);
            const pct = bucket.percentage ?? (receivables > 0 ? Math.round((amount / receivables) * 100) : 0);
            const style = colorStyles[idx % 4];

            return (
              <Link key={idx} href="/finance/customers">
                <div className="p-3 rounded-xl border border-border bg-card hover:bg-muted/40 transition-all space-y-2 cursor-pointer group shadow-xs">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className={cn('px-2.5 py-0.5 rounded-md border text-[11px] font-bold', style.badge)}>
                        {label}
                      </span>
                      <span className="text-muted-foreground text-xs font-medium">
                        {count} {t('invoices', 'فواتير')}
                      </span>
                    </div>

                    <div className="font-mono font-bold text-foreground text-xs sm:text-sm tabular-nums">
                      {formatCurrency(amount, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
                    </div>
                  </div>

                  {/* Meter Bar */}
                  <div className="w-full bg-muted h-2 rounded-full overflow-hidden">
                    <div
                      className={cn(style.bg, 'h-full rounded-full transition-all duration-700')}
                      style={{ width: `${Math.max(2, pct)}%` }}
                    />
                  </div>
                </div>
              </Link>
            );
          })}
        </CardContent>
      </Card>

      {/* 2. Vendor Payables (AP) Aging Breakdown */}
      <Card className="border-border bg-card rounded-2xl shadow-xs hover:shadow-md transition-shadow">
        <CardHeader className="pb-4 border-b border-border bg-muted/20">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <CardTitle className="text-base font-bold text-foreground flex items-center gap-2">
                <Clock className="w-4.5 h-4.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>{t('Supplier Aging (AP)', 'أعمار التزامات الموردين')}</span>
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                {t('Pending purchase bills by due timeline.', 'توزيع فواتير الشراء حسب فترات الاستحقاق.')}
              </p>
            </div>

            <Link
              href="/finance/suppliers"
              className="px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/20 text-xs font-bold flex items-center gap-1 shrink-0 transition-all cursor-pointer shadow-xs whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>{t('Suppliers', 'الموردين')}</span>
              {isRtl ? <ArrowRight className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            </Link>
          </div>

          {/* Stacked Visual Distribution Bar */}
          {payables > 0 && (
            <div className="pt-2">
              <div className="w-full bg-muted h-2 rounded-full overflow-hidden flex shadow-xs">
                {analytics?.apAging?.map((b, i) => {
                  const amt = Number(b.amount || 0);
                  const pct = Math.round((amt / payables) * 100);
                  if (pct <= 0) return null;
                  return (
                    <div
                      key={i}
                      className={cn(colorStyles[i % 4].bg, 'h-full transition-all duration-500')}
                      style={{ width: `${pct}%` }}
                      title={`${b.labelEn || ''}: ${pct}%`}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </CardHeader>

        <CardContent className="p-4 space-y-2.5">
          {analytics?.apAging?.map((bucket, idx) => {
            const label = (isRtl ? bucket.labelAr : bucket.labelEn) || (bucket as any).bucket || '0-30 Days';
            const count = bucket.count ?? 0;
            const amount = Number(bucket.amount || 0);
            const pct = bucket.percentage ?? (payables > 0 ? Math.round((amount / payables) * 100) : 0);
            const style = colorStyles[idx % 4];

            return (
              <Link key={idx} href="/finance/suppliers">
                <div className="p-3 rounded-xl border border-border bg-card hover:bg-muted/40 transition-all space-y-2 cursor-pointer group shadow-xs">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className={cn('px-2.5 py-0.5 rounded-md border text-[11px] font-bold', style.badge)}>
                        {label}
                      </span>
                      <span className="text-muted-foreground text-xs font-medium">
                        {count} {t('bills', 'فواتير')}
                      </span>
                    </div>

                    <div className="font-mono font-bold text-foreground text-xs sm:text-sm tabular-nums">
                      {formatCurrency(amount, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
                    </div>
                  </div>

                  {/* Meter Bar */}
                  <div className="w-full bg-muted h-2 rounded-full overflow-hidden">
                    <div
                      className={cn(style.bg, 'h-full rounded-full transition-all duration-700')}
                      style={{ width: `${Math.max(2, pct)}%` }}
                    />
                  </div>
                </div>
              </Link>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
