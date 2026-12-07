import { useTranslation } from '@/lib/utils';
import { Package, Layers, ShieldCheck, CheckCircle2 } from 'lucide-react';

interface CatalogKpiCardsProps {
  totalCount: number;
  productsCount: number;
  servicesCount: number;
  activeCount: number;
  currentType?: string;
  currentStatus?: string;
  onSelectType?: (type: any) => void;
  onSelectStatus?: (status: any) => void;
  onResetFilters?: () => void;
}

export function CatalogKpiCards({
  totalCount,
  productsCount,
  servicesCount,
  activeCount,
  currentType,
  currentStatus,
  onSelectType,
  onSelectStatus,
  onResetFilters,
}: CatalogKpiCardsProps) {
  const { t } = useTranslation();

  return (
    <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
      {/* Card 1: Total Items */}
      <div 
        onClick={() => onResetFilters ? onResetFilters() : undefined}
        className={`p-3.5 px-4 rounded-xl bg-card border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-primary/50 active:scale-[0.99] ${
          !currentType && !currentStatus ? 'border-primary/40 ring-1 ring-primary/20' : 'border-border'
        }`}
        title={t('Filter: All catalog items', 'تصفية: جميع الأصناف')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Total Items', 'إجمالي الأصناف')}</span>
          <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <Package className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-foreground font-mono mt-1">{totalCount}</div>
      </div>

      {/* Card 2: Products */}
      <div 
        onClick={() => onSelectType ? onSelectType(currentType === 'PRODUCT' ? '' : 'PRODUCT') : undefined}
        className={`p-3.5 px-4 rounded-xl bg-card border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-blue-500/50 active:scale-[0.99] ${
          currentType === 'PRODUCT' ? 'border-blue-500/50 ring-1 ring-blue-500/20 bg-blue-500/5' : 'border-border'
        }`}
        title={t('Filter: Products only', 'تصفية: المنتجات فقط')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Products', 'المنتجات')}</span>
          <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Layers className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 font-mono mt-1">{productsCount}</div>
      </div>

      {/* Card 3: Services */}
      <div 
        onClick={() => onSelectType ? onSelectType(currentType === 'SERVICE' ? '' : 'SERVICE') : undefined}
        className={`p-3.5 px-4 rounded-xl bg-card border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-amber-500/50 active:scale-[0.99] ${
          currentType === 'SERVICE' ? 'border-amber-500/50 ring-1 ring-amber-500/20 bg-amber-500/5' : 'border-border'
        }`}
        title={t('Filter: Services only', 'تصفية: الخدمات فقط')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Services', 'الخدمات')}</span>
          <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <ShieldCheck className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 font-mono mt-1">{servicesCount}</div>
      </div>

      {/* Card 4: Active Items */}
      <div 
        onClick={() => onSelectStatus ? onSelectStatus(currentStatus === 'ACTIVE' ? '' : 'ACTIVE') : undefined}
        className={`p-3.5 px-4 rounded-xl bg-card border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-emerald-500/50 active:scale-[0.99] ${
          currentStatus === 'ACTIVE' ? 'border-emerald-500/50 ring-1 ring-emerald-500/20 bg-emerald-500/5' : 'border-border'
        }`}
        title={t('Filter: Active only', 'تصفية: الأصناف النشطة فقط')}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground">{t('Active Items', 'الأصناف النشطة')}</span>
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-3.5 h-3.5" />
          </div>
        </div>
        <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono mt-1">{activeCount}</div>
      </div>
    </div>
  );
}
