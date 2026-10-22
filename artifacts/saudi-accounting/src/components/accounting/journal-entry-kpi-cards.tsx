import { useTranslation } from '@/lib/utils';
import { FileSpreadsheet, ArrowUpRight, ArrowDownLeft, Scale } from 'lucide-react';

interface JournalEntryKpiCardsProps {
  totalCount: number;
  totalDebits: number;
  totalCredits: number;
  isLoading?: boolean;
}

export function JournalEntryKpiCards({
  totalCount,
  totalDebits,
  totalCredits,
  isLoading,
}: JournalEntryKpiCardsProps) {
  const { t } = useTranslation();

  const isBalanced = Math.abs(totalDebits - totalCredits) < 0.01;

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="h-20 rounded-xl bg-muted/40 animate-pulse border border-border" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      {/* Card 1: Total Vouchers */}
      <div 
        className="p-3.5 px-4 rounded-xl bg-card border border-border shadow-xs hover:border-primary/50 transition-all cursor-pointer select-none hover:shadow-md active:scale-[0.99]"
        title={t('Total Vouchers', 'إجمالي السندات')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Total Vouchers', 'إجمالي السندات')}</span>
          <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <FileSpreadsheet className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-foreground font-mono mt-1">{totalCount}</div>
      </div>

      {/* Card 2: Total Debits */}
      <div 
        className="p-3.5 px-4 rounded-xl bg-card border border-border shadow-xs hover:border-emerald-500/50 transition-all cursor-pointer select-none hover:shadow-md active:scale-[0.99]"
        title={t('Total Debits', 'إجمالي الجانب المدين')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Total Debits', 'إجمالي الجانب المدين')}</span>
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <ArrowUpRight className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-foreground font-mono mt-1 truncate">
          SAR {totalDebits.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </div>
      </div>

      {/* Card 3: Total Credits */}
      <div 
        className="p-3.5 px-4 rounded-xl bg-card border border-border shadow-xs hover:border-blue-500/50 transition-all cursor-pointer select-none hover:shadow-md active:scale-[0.99]"
        title={t('Total Credits', 'إجمالي الجانب الدائن')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Total Credits', 'إجمالي الجانب الدائن')}</span>
          <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <ArrowDownLeft className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-foreground font-mono mt-1 truncate">
          SAR {totalCredits.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </div>
      </div>

      {/* Card 4: Ledger Balance Status */}
      <div 
        className="p-3.5 px-4 rounded-xl bg-card border border-border shadow-xs hover:border-purple-500/50 transition-all cursor-pointer select-none hover:shadow-md active:scale-[0.99]"
        title={t('Ledger Balance Status', 'حالة التوازن المحاسبي')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Ledger Balance Status', 'حالة التوازن المحاسبي')}</span>
          <div className="w-7 h-7 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
            <Scale className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-purple-600 dark:text-purple-400 font-mono mt-1">
          {isBalanced ? t('100% Balanced', 'متوازن 100%') : t('Unbalanced', 'غير متوازن')}
        </div>
      </div>
    </div>
  );
}
