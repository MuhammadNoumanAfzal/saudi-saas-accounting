import { useTranslation } from '@/lib/utils';
import { FileText, Clock, CheckCircle2, Wallet } from 'lucide-react';

interface BillKpiCardsProps {
  total: number;
  received: number;
  paid: number;
  totalValue: number;
  statusFilter?: string;
  onSelectStatus?: (status: string) => void;
}

export function BillKpiCards({ 
  total, 
  received, 
  paid, 
  totalValue,
  statusFilter,
  onSelectStatus 
}: BillKpiCardsProps) {
  const { t } = useTranslation();

  const handleCardClick = (status: string) => {
    if (onSelectStatus) {
      onSelectStatus(statusFilter === status ? '' : status);
    }
  };

  return (
    <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
      {/* Card 1: Total Bills */}
      <div 
        onClick={() => onSelectStatus ? onSelectStatus('') : undefined}
        className={`p-3.5 px-4 rounded-xl bg-card border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-primary/50 active:scale-[0.99] ${
          !statusFilter ? 'border-primary/40 ring-1 ring-primary/20' : 'border-border'
        }`}
        title={t('Filter: All bills', 'تصفية: جميع الفواتير')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Total Bills', 'إجمالي الفواتير')}</span>
          <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <FileText className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-foreground font-mono mt-1">{total}</div>
      </div>

      {/* Card 2: Received & Due */}
      <div 
        onClick={() => handleCardClick('RECEIVED')}
        className={`p-3.5 px-4 rounded-xl bg-card border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-blue-500/50 active:scale-[0.99] ${
          statusFilter === 'RECEIVED' ? 'border-blue-500/50 ring-1 ring-blue-500/20 bg-blue-500/5' : 'border-border'
        }`}
        title={t('Filter: Received only', 'تصفية: المستلمة فقط')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Received & Due', 'مستلمة ومستحقة')}</span>
          <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Clock className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 font-mono mt-1">{received}</div>
      </div>

      {/* Card 3: Paid Bills */}
      <div 
        onClick={() => handleCardClick('PAID')}
        className={`p-3.5 px-4 rounded-xl bg-card border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-emerald-500/50 active:scale-[0.99] ${
          statusFilter === 'PAID' ? 'border-emerald-500/50 ring-1 ring-emerald-500/20 bg-emerald-500/5' : 'border-border'
        }`}
        title={t('Filter: Paid only', 'تصفية: المدفوعة فقط')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Paid Bills', 'الفواتير المدفوعة')}</span>
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono mt-1">{paid}</div>
      </div>

      {/* Card 4: Total Volume */}
      <div 
        className="p-3.5 px-4 rounded-xl bg-card border border-border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-amber-500/50 active:scale-[0.99]"
        title={t('Total Volume', 'القيمة الإجمالية')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Total Volume', 'القيمة الإجمالية')}</span>
          <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Wallet className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-foreground font-mono mt-1 truncate">
          SAR {totalValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </div>
      </div>
    </div>
  );
}
