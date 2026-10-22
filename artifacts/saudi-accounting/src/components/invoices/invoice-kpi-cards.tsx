import { useTranslation, formatCurrency } from '@/lib/utils';
import { Receipt, Clock, CheckCircle2, Wallet } from 'lucide-react';

interface InvoiceKpiCardsProps {
  total: number;
  issued: number;
  paid: number;
  totalValue: number;
  currency?: string;
  isLoading?: boolean;
  statusFilter?: string;
  onSelectStatus?: (status: string) => void;
}

export function InvoiceKpiCards({ 
  total, 
  issued, 
  paid, 
  totalValue,
  currency = 'SAR',
  isLoading,
  statusFilter,
  onSelectStatus,
}: InvoiceKpiCardsProps) {
  const { t, isRtl } = useTranslation();

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 print:hidden">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="h-20 rounded-xl bg-muted/40 animate-pulse border border-border" />
        ))}
      </div>
    );
  }

  const handleCardClick = (status: string) => {
    if (onSelectStatus) {
      onSelectStatus(statusFilter === status ? '' : status);
    }
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 print:hidden">
      {/* Card 1: Total Invoices */}
      <div 
        onClick={() => onSelectStatus ? onSelectStatus('') : undefined}
        className={`p-3.5 px-4 rounded-xl bg-card border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-primary/50 active:scale-[0.99] ${
          !statusFilter ? 'border-primary/40 ring-1 ring-primary/20' : 'border-border'
        }`}
        title={t('Filter: All invoices', 'تصفية: جميع الفواتير')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Total Invoices', 'إجمالي الفواتير')}</span>
          <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <Receipt className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-foreground font-mono mt-1">{total}</div>
      </div>

      {/* Card 2: Issued / Outstanding */}
      <div 
        onClick={() => handleCardClick('ISSUED')}
        className={`p-3.5 px-4 rounded-xl bg-card border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-blue-500/50 active:scale-[0.99] ${
          statusFilter === 'ISSUED' ? 'border-blue-500/50 ring-1 ring-blue-500/20 bg-blue-500/5' : 'border-border'
        }`}
        title={t('Filter: Issued / Pending', 'تصفية: صادرة / معلقة')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Issued / Pending', 'صادرة / معلقة')}</span>
          <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Clock className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 font-mono mt-1">{issued}</div>
      </div>

      {/* Card 3: Paid Invoices */}
      <div 
        onClick={() => handleCardClick('PAID')}
        className={`p-3.5 px-4 rounded-xl bg-card border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-emerald-500/50 active:scale-[0.99] ${
          statusFilter === 'PAID' ? 'border-emerald-500/50 ring-1 ring-emerald-500/20 bg-emerald-500/5' : 'border-border'
        }`}
        title={t('Filter: Paid only', 'تصفية: المسددة فقط')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Paid Invoices', 'المسددة')}</span>
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono mt-1">{paid}</div>
      </div>

      {/* Card 4: Total Billed Value */}
      <div 
        className="p-3.5 px-4 rounded-xl bg-card border border-border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-purple-500/50 active:scale-[0.99]"
        title={t('Total Billed Value', 'القيمة الإجمالية')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Total Billed Value', 'القيمة الإجمالية')}</span>
          <div className="w-7 h-7 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
            <Wallet className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-foreground font-mono mt-1 truncate">
          {formatCurrency(totalValue, currency, isRtl ? 'ar-SA' : 'en-US')}
        </div>
      </div>
    </div>
  );
}
