import { useTranslation } from '@/lib/utils';
import { CreditCard, Wallet, ShieldCheck } from 'lucide-react';

interface ExpenseKpiCardsProps {
  totalCount: number;
  totalSpent: number;
  totalVat: number;
}

export function ExpenseKpiCards({ totalCount, totalSpent, totalVat }: ExpenseKpiCardsProps) {
  const { t } = useTranslation();

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {/* Card 1: Total Expense Records */}
      <div 
        className="p-3.5 px-4 rounded-xl bg-card border border-border shadow-xs hover:border-primary/50 transition-all cursor-pointer select-none hover:shadow-md active:scale-[0.99]"
        title={t('Total Records', 'إجمالي المصروفات')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Total Records', 'إجمالي المصروفات')}</span>
          <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <CreditCard className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-foreground font-mono mt-1">{totalCount}</div>
      </div>

      {/* Card 2: Total Spent (SAR) */}
      <div 
        className="p-3.5 px-4 rounded-xl bg-card border border-border shadow-xs hover:border-blue-500/50 transition-all cursor-pointer select-none hover:shadow-md active:scale-[0.99]"
        title={t('Total Spent', 'إجمالي الإنفاق')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Total Spent', 'إجمالي الإنفاق')}</span>
          <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Wallet className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-foreground font-mono mt-1 truncate">
          SAR {totalSpent.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </div>
      </div>

      {/* Card 3: Input VAT Recoverable */}
      <div 
        className="p-3.5 px-4 rounded-xl bg-card border border-border shadow-xs hover:border-emerald-500/50 transition-all cursor-pointer select-none hover:shadow-md active:scale-[0.99]"
        title={t('Input VAT Recoverable', 'ضريبة المدخلات المستردة')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Input VAT Recoverable', 'ضريبة المدخلات المستردة')}</span>
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <ShieldCheck className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono mt-1 truncate">
          SAR {totalVat.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </div>
      </div>
    </div>
  );
}
