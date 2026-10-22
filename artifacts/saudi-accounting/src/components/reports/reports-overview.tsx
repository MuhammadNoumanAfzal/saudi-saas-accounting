import { Link } from 'wouter';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useTranslation, cn } from '@/lib/utils';
import { 
  TrendingUp, 
  Scale, 
  FileText, 
  BookOpen, 
  ChevronRight, 
  ArrowRight, 
  BarChart3, 
  Users, 
  Building2, 
  Receipt,
  Sparkles,
  ShieldCheck,
  Layers
} from 'lucide-react';

export function ReportsOverview() {
  const { t, isRtl } = useTranslation();

  const reportCards = [
    {
      titleEn: 'Trial Balance',
      titleAr: 'ميزان المراجعة',
      descEn: 'Full ledger balances and verification of debit and credit equality.',
      descAr: 'ملخص أرصدة حسابات الأستاذ العام والتحقق من تطابق إجمالي المدين والدائن.',
      href: '/accounting/trial-balance',
      icon: Scale,
      color: 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
      badge: 'Core Ledger',
    },
    {
      titleEn: 'Profit & Loss Statement',
      titleAr: 'قائمة الدخل (الأرباح والخسائر)',
      descEn: 'Summary of revenues, cost of sales, operating expenses, and net profit.',
      descAr: 'ملخص الإيرادات، تكلفة المبيعات، المصروفات التشغيلية، وصافي الربح التشغيلي.',
      href: '/reports/profit-and-loss',
      icon: TrendingUp,
      color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
      badge: 'Income Statement',
    },
    {
      titleEn: 'Balance Sheet',
      titleAr: 'الميزانية العمومية',
      descEn: 'Snapshot of organization assets, liabilities, and shareholder equity.',
      descAr: 'لقطة مالية لأصول المنشأة، التزاماتها المالية، وحقوق الملكية للمساهمين.',
      href: '/reports/balance-sheet',
      icon: Layers,
      color: 'text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/20',
      badge: 'Financial Position',
    },
    {
      titleEn: 'ZATCA VAT Return Report',
      titleAr: 'إقرار ضريبة القيمة المضافة (هيئة الزكاة)',
      descEn: 'Official tax reconciliation for output sales VAT vs input deductible tax.',
      descAr: 'ملخص إقرار الضريبة الرسمي لضريبة المخرجات ومدخلات الاسترداد المعتمدة.',
      href: '/reports/zatca-vat-return',
      icon: ShieldCheck,
      color: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
      badge: 'Tax Compliance',
    },
    {
      titleEn: 'Account Ledger Audit Trail',
      titleAr: 'كشف حساب الأستاذ العام',
      descEn: 'Detailed chronological ledger entries for specific accounts with running balance.',
      descAr: 'حركات الحسابات الكلية والجزئية مع رصيد افتتاحي وختامي.',
      href: '/reports/account-ledger',
      icon: BookOpen,
      color: 'text-purple-600 dark:text-purple-400 bg-purple-500/10 border-purple-500/20',
      badge: 'General Ledger',
    },
    {
      titleEn: 'Customer Statement',
      titleAr: 'كشف حساب العميل',
      descEn: 'Chronological statement of customer billings, receipts, and aging balances.',
      descAr: 'كشف تفصيلي لحركات العميل من فواتير وسندات قبض وتحليل أعمار الديون.',
      href: '/finance/customers/statement',
      icon: Users,
      color: 'text-teal-600 dark:text-teal-400 bg-teal-500/10 border-teal-500/20',
      badge: 'Receivables',
    },
    {
      titleEn: 'Supplier Statement',
      titleAr: 'كشف حساب المورد',
      descEn: 'Chronological statement of supplier purchase bills, payment vouchers, and liabilities.',
      descAr: 'كشف تفصيلي لحركات المورد من فواتير شراء وسندات صرف والالتزامات المستحقة.',
      href: '/finance/suppliers/statement',
      icon: Building2,
      color: 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20',
      badge: 'Payables',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6 fade-up pb-12">
      {/* 1. Executive Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-card border border-border shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20 shadow-xs">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-foreground">
                {t('Financial Reports & Compliance', 'التقارير المالية والامتثال الزكوي')}
              </h1>
              <span className="hidden sm:inline-block text-[11px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-md border border-primary/20">
                SOCPA & ZATCA
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">
              {t(
                'Access real-time financial statements, trial balances, and Saudi ZATCA VAT tax compliance reports.',
                'استعراض القوائم المالية الفورية وموازين المراجعة وإقرارات ضريبة القيمة المضافة المعتمدة.'
              )}
            </p>
          </div>
        </div>
      </div>

      {/* 2. Grid of Executive Report Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {reportCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <div
              key={idx}
              className="p-5 rounded-2xl bg-card border border-border shadow-xs hover:shadow-md transition-all flex flex-col justify-between group"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className={cn('p-3 rounded-xl border shrink-0', card.color)}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-semibold text-muted-foreground bg-muted/80 px-2 py-0.5 rounded-md border border-border">
                    {card.badge}
                  </span>
                </div>

                <div className="mt-4 space-y-1">
                  <h3 className="text-sm font-bold text-foreground group-hover:text-primary transition-colors">
                    {t(card.titleEn, card.titleAr)}
                  </h3>
                  <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                    {t(card.descEn, card.descAr)}
                  </p>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-border/60 flex items-center justify-end">
                <Link href={card.href}>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-1.5 group-hover:bg-primary group-hover:text-primary-foreground group-hover:border-primary transition-all"
                  >
                    <span>{t('View Statement', 'معاينة التقرير')}</span>
                    {isRtl ? (
                      <ArrowRight className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </Button>
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
