import { useState } from 'react';
import { useLocation } from 'wouter';
import { useTranslation, Button } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { 
  useGetCurrentSession, 
  useGetCatalogItem, 
  useUpdateCatalogItemStatus,
  getGetCatalogItemQueryKey,
  getListCatalogItemsQueryKey,
  useListCatalogUnits,
  getListCatalogUnitsQueryKey
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { 
  ArrowLeft, ArrowRight, Package, MoreHorizontal, Edit, FileCode2, 
  Power, DollarSign, Percent, Scale, Tag, Layers, CheckCircle2, ShieldCheck 
} from 'lucide-react';
import { CatalogActivityTab } from './tabs/catalog-activity-tab';
import { CatalogCreateSheet } from './catalog-create-sheet';

export function CatalogProfile({ id }: { id: string }) {
  const { t, isRtl } = useTranslation();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const { data: session } = useGetCurrentSession();
  const rawOrgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';
  const orgId = rawOrgId || '';
  
  const [editOpen, setEditOpen] = useState(false);

  const { data: fetchedData, isLoading } = useGetCatalogItem(orgId, id, {
    query: { staleTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: true, enabled: Boolean(orgId) && !!id, queryKey: getGetCatalogItemQueryKey(orgId, id) }
  });

  const data = (fetchedData && (fetchedData as any).id) ? fetchedData : null;

  const { data: units } = useListCatalogUnits(orgId, {
    query: { enabled: !!orgId, queryKey: getListCatalogUnitsQueryKey(orgId) }
  });

  const updateStatus = useUpdateCatalogItemStatus();

  if (isLoading) {
    return (
      <div className="space-y-6 fade-up">
        <div className="flex items-center gap-4">
          <div className="shimmer h-10 w-10 rounded-xl" />
          <div className="space-y-2"><div className="shimmer h-6 w-48 rounded" /><div className="shimmer h-4 w-24 rounded" /></div>
        </div>
        <div className="shimmer h-28 w-full rounded-2xl" />
        <div className="shimmer h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-12 text-center fade-up">
        <h2 className="text-xl font-bold">{t('Item Not Found', 'الصنف غير موجود')}</h2>
        <p className="text-muted-foreground mt-2 text-xs">{t('This record may have been deleted or you do not have permission to view it.', 'قد يكون هذا السجل محذوفاً أو لا تملك صلاحية لعرضه.')}</p>
        <Button className="mt-4 text-xs h-9" onClick={() => setLocation(`/finance/items`)}>{t('Back to Items', 'العودة للمنتجات والخدمات')}</Button>
      </div>
    );
  }

  const handleToggleStatus = () => {
    const nextStatus = data.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    updateStatus.mutate({
      organizationId: orgId,
      itemId: id,
      data: { status: nextStatus }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetCatalogItemQueryKey(orgId, id) });
        queryClient.invalidateQueries({ queryKey: getListCatalogItemsQueryKey(orgId) });
        showAlert.success(
          nextStatus === 'ACTIVE' ? t('Item Reactivated!', 'تمت إعادة تنشيط الصنف!') : t('Item Deactivated!', 'تم إلغاء تنشيط الصنف!'),
          nextStatus === 'ACTIVE' ? t('Catalog item is now active.', 'الصنف أصبح نشطاً الآن.') : t('Catalog item is now inactive.', 'الصنف أصبح غير نشط الآن.')
        );
      },
      onError: (err: any) => {
        showAlert.error(t('Status Update Failed', 'فشل تحديث الحالة'), getErrorMessage(err, t('Could not update item status.', 'تعذر تحديث حالة الصنف.')));
      }
    });
  };

  const unit = units?.find(u => u.id === data.unitId);
  const unitName = unit ? (isRtl ? unit.nameAr : unit.name) : '-';

  return (
    <div className="space-y-5 fade-up pb-12">
      {/* Back button */}
      <button 
        onClick={() => setLocation(`/finance/items`)} 
        className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer select-none"
      >
        {isRtl ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}
        <span>{t('Back to Products & Services', 'العودة للمنتجات والخدمات')}</span>
      </button>

      {/* Top Header Card */}
      <div className="bg-card/70 backdrop-blur-md p-4 sm:p-5 rounded-2xl border border-border shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-12 w-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20 shadow-xs">
            {data.type === 'PRODUCT' ? <Package size={24} /> : <FileCode2 size={24} />}
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl font-bold tracking-tight text-foreground">{isRtl && data.nameAr ? data.nameAr : data.name}</h1>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                data.status === 'ACTIVE' 
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30' 
                  : 'bg-muted text-muted-foreground border border-border'
              }`}>
                {data.status === 'ACTIVE' ? t('Active', 'نشط') : t('Inactive', 'غير نشط')}
              </span>
              <span className="font-mono bg-muted px-2 py-0.5 rounded text-[10px] font-semibold border border-border">
                {data.code}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{data.type === 'PRODUCT' ? t('Product', 'منتج ملموس') : t('Service', 'خدمة')}</span>
              <span>•</span>
              <span>{t('Unit:', 'الوحدة:')} <strong className="text-foreground">{unitName}</strong></span>
              <span>•</span>
              <span>{t('VAT:', 'الضريبة:')} <strong className="text-foreground">{data.taxRate}%</strong></span>
            </div>
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)} className="gap-1.5 text-xs h-9 px-3.5 cursor-pointer font-semibold">
            <Edit size={14} />
            <span>{t('Edit', 'تعديل')}</span>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 w-9 p-0 flex items-center justify-center rounded-lg border-border cursor-pointer">
                <MoreHorizontal className="w-4 h-4 text-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align={isRtl ? "start" : "end"} className="w-48">
              <DropdownMenuItem onClick={handleToggleStatus} className={data.status === 'ACTIVE' ? "text-destructive focus:text-destructive focus:bg-destructive/10 gap-2 font-medium cursor-pointer" : "gap-2 font-medium cursor-pointer"}>
                <Power size={14} />
                <span>{data.status === 'ACTIVE' ? t('Deactivate Item', 'إلغاء التنشيط') : t('Reactivate Item', 'إعادة التنشيط')}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* KPI Summary Cards with Cursor Pointer and Hover Feedback */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="bg-card border border-border rounded-xl p-3.5 shadow-2xs hover:border-primary/40 transition-all cursor-pointer select-none group">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">{t('Sales Price', 'سعر البيع')}</span>
            <div className="w-6 h-6 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <DollarSign size={13} />
            </div>
          </div>
          <div className="text-lg font-bold font-mono text-foreground">SAR {Number(data.salesPrice).toFixed(2)}</div>
          <div className="text-[10px] text-muted-foreground mt-0.5">{t('Excl. 15% VAT', 'قبل الضريبة')}</div>
        </div>

        <div className="bg-card border border-border rounded-xl p-3.5 shadow-2xs hover:border-primary/40 transition-all cursor-pointer select-none group">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">{t('Purchase Price', 'سعر الشراء')}</span>
            <div className="w-6 h-6 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Scale size={13} />
            </div>
          </div>
          <div className="text-lg font-bold font-mono text-foreground">SAR {Number(data.purchasePrice || 0).toFixed(2)}</div>
          <div className="text-[10px] text-muted-foreground mt-0.5">{t('Vendor cost estimate', 'تقدير تكلفة المورد')}</div>
        </div>

        <div className="bg-card border border-border rounded-xl p-3.5 shadow-2xs hover:border-primary/40 transition-all cursor-pointer select-none group">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">{t('Unit of Measure', 'وحدة القياس')}</span>
            <div className="w-6 h-6 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Layers size={13} />
            </div>
          </div>
          <div className="text-lg font-bold truncate text-foreground" title={unitName}>{unitName}</div>
          <div className="text-[10px] text-muted-foreground mt-0.5">{t('Standard billing unit', 'وحدة الفوترة المعتمدة')}</div>
        </div>

        <div className="bg-card border border-border rounded-xl p-3.5 shadow-2xs hover:border-primary/40 transition-all cursor-pointer select-none group">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">{t('VAT Treatment', 'المعاملة الضريبية')}</span>
            <div className="w-6 h-6 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Percent size={13} />
            </div>
          </div>
          <div className="text-lg font-bold text-foreground">{data.taxRate}%</div>
          <div className="text-[10px] text-muted-foreground mt-0.5 truncate">{data.taxCategory.replace('_', ' ')}</div>
        </div>
      </div>

      {/* Tabs with Clear Spacing */}
      <Tabs defaultValue="overview" className="w-full space-y-3.5">
        <div className="border-b border-border">
          <TabsList className="bg-transparent h-11 p-0 space-x-6 rtl:space-x-reverse border-0 overflow-x-auto overflow-y-hidden flex-nowrap w-full justify-start rounded-none">
            <TabsTrigger value="overview" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none h-11 px-0 bg-transparent shadow-none border-transparent text-muted-foreground data-[state=active]:text-foreground font-semibold text-xs cursor-pointer">
              {t('Specifications & Details', 'المواصفات والتفاصيل')}
            </TabsTrigger>
            <TabsTrigger value="transactions" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none h-11 px-0 bg-transparent shadow-none border-transparent text-muted-foreground data-[state=active]:text-foreground font-semibold text-xs cursor-pointer">
              {t('Transactions', 'العمليات')}
            </TabsTrigger>
            <TabsTrigger value="activity" className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none h-11 px-0 bg-transparent shadow-none border-transparent text-muted-foreground data-[state=active]:text-foreground font-semibold text-xs cursor-pointer">
              {t('Activity', 'سجل النشاط')}
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Overview Tab Content */}
        <TabsContent value="overview" className="mt-0 outline-none space-y-4">
          <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Tag className="w-4 h-4 text-primary" />
                <span>{t('Master Specifications', 'المواصفات الرئيسية للصنف')}</span>
              </h3>
              <span className="text-xs text-muted-foreground font-mono">{data.code}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-y-3.5 gap-x-8 text-xs">
              <div className="flex justify-between items-center py-1.5 border-b border-border/40">
                <span className="text-muted-foreground font-medium">{t('English Name', 'الاسم (إنجليزي)')}</span>
                <span className="font-semibold text-foreground">{data.name}</span>
              </div>

              <div className="flex justify-between items-center py-1.5 border-b border-border/40">
                <span className="text-muted-foreground font-medium">{t('Arabic Name', 'الاسم (عربي)')}</span>
                <span className="font-semibold text-foreground arabic" dir="rtl">{data.nameAr || '-'}</span>
              </div>

              <div className="flex justify-between items-center py-1.5 border-b border-border/40">
                <span className="text-muted-foreground font-medium">{t('Item Type', 'نوع الصنف')}</span>
                <span className="font-semibold text-foreground">{data.type === 'PRODUCT' ? t('Physical Product', 'منتج مادي') : t('Service', 'خدمة')}</span>
              </div>

              <div className="flex justify-between items-center py-1.5 border-b border-border/40">
                <span className="text-muted-foreground font-medium">{t('VAT Treatment', 'المعاملة الضريبية')}</span>
                <span className="font-semibold text-foreground">{data.taxCategory.replace('_', ' ')} (15%)</span>
              </div>

              {data.type === 'PRODUCT' && (
                <>
                  <div className="flex justify-between items-center py-1.5 border-b border-border/40">
                    <span className="text-muted-foreground font-medium">{t('Track Inventory', 'تتبع المخزون')}</span>
                    <span className="font-semibold text-foreground">{data.trackInventory ? t('Enabled', 'مفعل') : t('Disabled', 'معطل')}</span>
                  </div>

                  <div className="flex justify-between items-center py-1.5 border-b border-border/40">
                    <span className="text-muted-foreground font-medium">{t('SKU Code', 'رمز التخزين')}</span>
                    <span className="font-mono font-semibold text-foreground">{data.sku || t('Not set', 'غير محدد')}</span>
                  </div>

                  <div className="flex justify-between items-center py-1.5 border-b border-border/40">
                    <span className="text-muted-foreground font-medium">{t('Barcode (GTIN)', 'الباركود')}</span>
                    <span className="font-mono font-semibold text-foreground">{data.barcode || t('Not set', 'غير محدد')}</span>
                  </div>
                </>
              )}
            </div>

            {(data.description || data.descriptionAr) && (
              <div className="pt-3 border-t border-border grid grid-cols-1 md:grid-cols-2 gap-4">
                {data.description && (
                  <div className="p-3 bg-muted/30 rounded-lg border border-border">
                    <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">{t('Description (English)', 'الوصف (إنجليزي)')}</div>
                    <p className="text-xs leading-relaxed text-foreground whitespace-pre-wrap">{data.description}</p>
                  </div>
                )}
                {data.descriptionAr && (
                  <div className="p-3 bg-muted/30 rounded-lg border border-border" dir="rtl">
                    <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">{t('Description (Arabic)', 'الوصف (عربي)')}</div>
                    <p className="text-xs leading-relaxed arabic text-foreground whitespace-pre-wrap">{data.descriptionAr}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="transactions" className="mt-0 outline-none">
          <div className="bg-card border border-border rounded-xl p-10 text-center flex flex-col items-center justify-center border-dashed">
            <h3 className="text-sm font-bold text-foreground mb-1">{t('No transactions yet', 'لا توجد عمليات مسجلة')}</h3>
            <p className="text-xs text-muted-foreground max-w-sm">
              {t('Invoices, purchase bills, quotations and inventory movements referencing this item will appear here.', 'ستظهر فواتير المبيعات والمشتريات وعروض الأسعار وحركات المخزون المرتبطة بهذا الصنف هنا.')}
            </p>
          </div>
        </TabsContent>

        <TabsContent value="activity" className="mt-0 outline-none">
          <CatalogActivityTab entityId={id} orgId={orgId} />
        </TabsContent>
      </Tabs>

      {/* Edit Drawer */}
      <CatalogCreateSheet 
        open={editOpen}
        onOpenChange={setEditOpen}
        orgId={orgId}
        mode="edit"
        initialData={data}
        onSuccess={() => setEditOpen(false)}
      />
    </div>
  );
}
