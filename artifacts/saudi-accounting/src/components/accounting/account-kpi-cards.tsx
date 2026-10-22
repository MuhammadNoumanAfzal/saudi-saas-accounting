import { useTranslation } from '@/lib/utils';
import { Landmark, Wallet, ShieldAlert, PieChart } from 'lucide-react';
import type { Account } from '@workspace/api-client-react';

interface AccountKpiCardsProps {
  accounts: Account[];
  isLoading?: boolean;
  selectedType?: string;
  onSelectType?: (type: string) => void;
}

export function AccountKpiCards({ accounts, isLoading, selectedType, onSelectType }: AccountKpiCardsProps) {
  const { t } = useTranslation();

  const totalCount = accounts.length;
  const assetCount = accounts.filter(a => a.type === 'ASSET').length;
  const liabilityEquityCount = accounts.filter(a => a.type === 'LIABILITY' || a.type === 'EQUITY').length;
  const revenueExpenseCount = accounts.filter(a => a.type === 'REVENUE' || a.type === 'EXPENSE').length;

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
      {/* Card 1: Total Accounts */}
      <div 
        onClick={() => onSelectType ? onSelectType('') : undefined}
        className={`p-3.5 px-4 rounded-xl bg-card border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-primary/50 active:scale-[0.99] ${
          !selectedType ? 'border-primary/40 ring-1 ring-primary/20' : 'border-border'
        }`}
        title={t('Filter: All accounts', 'تصفية: جميع الحسابات')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Total Accounts', 'إجمالي الحسابات')}</span>
          <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <Landmark className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-foreground font-mono mt-1">{totalCount}</div>
      </div>

      {/* Card 2: Asset Accounts */}
      <div 
        onClick={() => onSelectType ? onSelectType(selectedType === 'ASSET' ? '' : 'ASSET') : undefined}
        className={`p-3.5 px-4 rounded-xl bg-card border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-emerald-500/50 active:scale-[0.99] ${
          selectedType === 'ASSET' ? 'border-emerald-500/50 ring-1 ring-emerald-500/20 bg-emerald-500/5' : 'border-border'
        }`}
        title={t('Filter: Asset accounts', 'تصفية: حسابات الأصول')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Asset Accounts', 'حسابات الأصول')}</span>
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Wallet className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono mt-1">{assetCount}</div>
      </div>

      {/* Card 3: Liabilities & Equity */}
      <div 
        onClick={() => onSelectType ? onSelectType(selectedType === 'LIABILITY' ? '' : 'LIABILITY') : undefined}
        className={`p-3.5 px-4 rounded-xl bg-card border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-purple-500/50 active:scale-[0.99] ${
          selectedType === 'LIABILITY' ? 'border-purple-500/50 ring-1 ring-purple-500/20 bg-purple-500/5' : 'border-border'
        }`}
        title={t('Filter: Liabilities', 'تصفية: الالتزامات')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Liabilities & Equity', 'الالتزامات وحقوق الملكية')}</span>
          <div className="w-7 h-7 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
            <ShieldAlert className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-purple-600 dark:text-purple-400 font-mono mt-1">{liabilityEquityCount}</div>
      </div>

      {/* Card 4: Revenue & Expenses */}
      <div 
        onClick={() => onSelectType ? onSelectType(selectedType === 'REVENUE' ? '' : 'REVENUE') : undefined}
        className={`p-3.5 px-4 rounded-xl bg-card border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-amber-500/50 active:scale-[0.99] ${
          selectedType === 'REVENUE' ? 'border-amber-500/50 ring-1 ring-amber-500/20 bg-amber-500/5' : 'border-border'
        }`}
        title={t('Filter: Revenue', 'تصفية: الإيرادات')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Revenue & Expenses', 'الإيرادات والمصروفات')}</span>
          <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <PieChart className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 font-mono mt-1">{revenueExpenseCount}</div>
      </div>
    </div>
  );
}
