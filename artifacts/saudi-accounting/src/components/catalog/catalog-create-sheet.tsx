import { useState, useEffect } from 'react';
import { useTranslation, Button } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { 
  useCreateCatalogItem,
  useUpdateCatalogItem,
  useListCatalogUnits,
  getListCatalogItemsQueryKey,
  getListCatalogUnitsQueryKey,
  getGetDashboardSummaryQueryKey,
  getGetCatalogItemQueryKey,
  CatalogItemType,
  TaxCategory,
  CatalogItem
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { getErrorMessage } from '@/lib/form-errors';
import { 
  ChevronDown, ChevronUp, Package, FileCode2, AlertCircle, AlertTriangle, 
  CheckCircle2, DollarSign, Tag, Layers, Loader2, ShieldCheck, Barcode 
} from 'lucide-react';

export function CatalogCreateSheet({ 
  open, 
  onOpenChange, 
  orgId, 
  onSuccess,
  mode = 'create',
  initialData
}: { 
  open: boolean; 
  onOpenChange: (open: boolean) => void; 
  orgId: string; 
  onSuccess: (id: string) => void;
  mode?: 'create' | 'edit';
  initialData?: CatalogItem;
}) {
  const { t, isRtl } = useTranslation();
  const queryClient = useQueryClient();

  const createItem = useCreateCatalogItem();
  const updateItem = useUpdateCatalogItem();
  const { data: units } = useListCatalogUnits(orgId, {
    query: { enabled: !!orgId && open, queryKey: getListCatalogUnitsQueryKey(orgId) }
  });

  const [type, setType] = useState<CatalogItemType>('PRODUCT');
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [unitId, setUnitId] = useState('');
  const [salesPrice, setSalesPrice] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [taxCategory, setTaxCategory] = useState<TaxCategory>('STANDARD');
  
  const [showMore, setShowMore] = useState(false);
  const [descriptionEn, setDescriptionEn] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [trackInventory, setTrackInventory] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      if (mode === 'edit' && initialData) {
        setType(initialData.type || 'PRODUCT');
        setNameEn(initialData.name || '');
        setNameAr(initialData.nameAr || '');
        setUnitId(initialData.unitId || '');
        setSalesPrice(initialData.salesPrice ? String(initialData.salesPrice) : '');
        setPurchasePrice(initialData.purchasePrice ? String(initialData.purchasePrice) : '');
        setTaxCategory(initialData.taxCategory || 'STANDARD');
        setDescriptionEn(initialData.description || '');
        setDescriptionAr(initialData.descriptionAr || '');
        setSku(initialData.sku || '');
        setBarcode(initialData.barcode || '');
        setTrackInventory(Boolean(initialData.trackInventory));
        setShowMore(Boolean(initialData.sku || initialData.barcode || initialData.description || initialData.descriptionAr));
      } else {
        setType('PRODUCT');
        setNameEn('');
        setNameAr('');
        setUnitId('');
        setSalesPrice('');
        setPurchasePrice('');
        setTaxCategory('STANDARD');
        setDescriptionEn('');
        setDescriptionAr('');
        setSku('');
        setBarcode('');
        setTrackInventory(false);
        setShowMore(false);
      }
      setErrors({});
    }
  }, [open, mode, initialData]);

  // Default unit fallback
  useEffect(() => {
    if (open && !unitId && units && units.length > 0) {
      setUnitId(units[0].id);
    }
  }, [open, units, unitId]);

  const validateField = (field: string, val: string) => {
    const nextErrors = { ...errors };

    if (field === 'nameEn') {
      if (!val.trim()) {
        nextErrors.nameEn = t('Name (English) is required', 'الاسم (إنجليزي) مطلوب');
      } else if (val.trim().length < 2) {
        nextErrors.nameEn = t('At least 2 characters required', 'يجب إدخال حرفين على الأقل');
      } else {
        delete nextErrors.nameEn;
      }
    }

    if (field === 'nameAr') {
      if (!val.trim()) {
        nextErrors.nameAr = t('Name (Arabic) is required', 'الاسم (عربي) مطلوب');
      } else if (val.trim().length < 2) {
        nextErrors.nameAr = t('At least 2 characters required', 'يجب إدخال حرفين على الأقل');
      } else {
        delete nextErrors.nameAr;
      }
    }

    if (field === 'salesPrice') {
      const num = Number(val);
      if (!val.trim()) {
        nextErrors.salesPrice = t('Sales price is required', 'سعر البيع مطلوب');
      } else if (isNaN(num) || num < 0) {
        nextErrors.salesPrice = t('Please enter a valid positive price', 'يرجى إدخال سعر صحيح وموجب');
      } else {
        delete nextErrors.salesPrice;
      }
    }

    setErrors(nextErrors);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};

    if (!nameEn.trim()) {
      newErrors.nameEn = t('Name (English) is required', 'الاسم (إنجليزي) مطلوب');
    }
    if (!nameAr.trim()) {
      newErrors.nameAr = t('Name (Arabic) is required', 'الاسم (عربي) مطلوب');
    }
    if (!salesPrice.trim() || isNaN(Number(salesPrice)) || Number(salesPrice) < 0) {
      newErrors.salesPrice = t('Valid sales price is required', 'سعر البيع مطلوب');
    }
    if (purchasePrice.trim() && (isNaN(Number(purchasePrice)) || Number(purchasePrice) < 0)) {
      newErrors.purchasePrice = t('Purchase price must be a valid positive amount', 'سعر الشراء يجب أن يكون رقماً موجباً');
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      const container = document.getElementById('catalog-form-container');
      if (container) container.scrollTop = 0;
      return;
    }

    const payload = {
      type,
      name: nameEn.trim(),
      nameAr: nameAr.trim(),
      unitId: unitId || (units?.length ? units[0].id : 'default'),
      salesPrice: String(Number(salesPrice).toFixed(2)),
      purchasePrice: purchasePrice ? String(Number(purchasePrice).toFixed(2)) : '0.00',
      taxCategory,
      taxRate: taxCategory === 'STANDARD' ? '15.00' : '0.00',
      description: descriptionEn.trim() || null,
      descriptionAr: descriptionAr.trim() || null,
      sku: sku.trim() || null,
      barcode: barcode.trim() || null,
      trackInventory: type === 'PRODUCT' ? trackInventory : false,
    };

    if (mode === 'edit' && initialData) {
      updateItem.mutate({
        organizationId: orgId,
        itemId: initialData.id,
        data: payload
      }, {
        onSuccess: updated => {
          queryClient.setQueryData(getGetCatalogItemQueryKey(orgId, initialData!.id), updated);
          queryClient.invalidateQueries({ queryKey: getListCatalogItemsQueryKey(orgId) });
          queryClient.invalidateQueries({ queryKey: getGetCatalogItemQueryKey(orgId, initialData.id) });
          showAlert.toast(
            t('Item Updated Successfully!', 'تم تحديث الصنف بنجاح!'),
            'success'
          );
          onOpenChange(false);
          onSuccess(initialData.id);
        },
        onError: (err: any) => {
          setErrors({ submit: getErrorMessage(err, t('Something went wrong', 'حدث خطأ ما')) });
          const container = document.getElementById('catalog-form-container');
          if (container) container.scrollTop = 0;
        }
      });
    } else {
      createItem.mutate({
        organizationId: orgId,
        data: payload
      }, {
        onSuccess: (data) => {
          queryClient.setQueryData(getGetCatalogItemQueryKey(orgId, data.id), data);
          queryClient.invalidateQueries({ queryKey: getListCatalogItemsQueryKey(orgId) });
          queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey(orgId) });
          showAlert.toast(
            t('Item Created Successfully!', 'تم إنشاء الصنف بنجاح!'),
            'success'
          );
          onOpenChange(false);
          onSuccess(data.id);
        },
        onError: (err: any) => {
          setErrors({ submit: getErrorMessage(err, t('Something went wrong', 'حدث خطأ ما')) });
          const container = document.getElementById('catalog-form-container');
          if (container) container.scrollTop = 0;
        }
      });
    }
  };

  const isSaving = createItem.isPending || updateItem.isPending;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {/* Wide modal container to avoid vertical scrolling */}
      <SheetContent side={isRtl ? 'left' : 'right'} className="w-full sm:max-w-2xl md:max-w-3xl lg:max-w-4xl p-0 flex flex-col bg-background">
        
        {/* Clean Header with Icon Badge */}
        <SheetHeader className="p-4 px-6 border-b border-border bg-card/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20 shadow-xs">
              {type === 'PRODUCT' ? <Package className="w-5 h-5" /> : <FileCode2 className="w-5 h-5" />}
            </div>
            <div>
              <SheetTitle className="text-lg font-bold tracking-tight text-foreground">
                {mode === 'edit' ? t('Edit Item', 'تعديل الصنف') : t('New Item / Service', 'منتج أو خدمة جديدة')}
              </SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                {mode === 'edit' 
                  ? t('Update item specifications, pricing and tax settings.', 'تحديث مواصفات الصنف والتسعير والإعدادات الضريبية.') 
                  : t('Add a sellable product or service to your catalog with ZATCA tax rules.', 'إضافة منتج أو خدمة للكتالوج مع تطبيق قواعد ضريبة القيمة المضافة.')}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        {/* Scrollable Form Body with Organized 2-Column Grid */}
        <div id="catalog-form-container" className="flex-1 overflow-y-auto p-5 md:p-6 space-y-4">
          <form id="catalog-form" onSubmit={handleSubmit} className="space-y-4">
            
            {/* Submit-level Error Alert */}
            {errors.submit && (
              <div className="p-3 bg-destructive/10 text-destructive rounded-lg text-xs font-semibold border border-destructive/20 flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{errors.submit}</span>
              </div>
            )}

            {/* Validation Alert */}
            {Object.keys(errors).length > 0 && !errors.submit && (
              <div className="p-3 bg-destructive/10 text-destructive rounded-lg text-xs font-semibold border border-destructive/20 flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0" />
                <span>{t('Please correct highlighted fields below.', 'يرجى تصحيح الحقول المحددة أدناه.')}</span>
              </div>
            )}

            {/* Section 1: Item Identity & Type */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-xs space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-foreground uppercase tracking-wide flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-primary" />
                  <span>{t('Item Identity & Unit', 'هوية الصنف والوحدة')}</span>
                </span>
                
                {/* Segmented Type Control */}
                <div className="flex bg-muted p-0.5 rounded-lg border border-border">
                  <button 
                    type="button" 
                    onClick={() => setType('PRODUCT')} 
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                      type === 'PRODUCT' ? 'bg-background shadow-xs text-foreground font-bold' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Package size={13} />
                    <span>{t('Product', 'منتج')}</span>
                  </button>
                  <button 
                    type="button" 
                    onClick={() => setType('SERVICE')} 
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                      type === 'SERVICE' ? 'bg-background shadow-xs text-foreground font-bold' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <FileCode2 size={13} />
                    <span>{t('Service', 'خدمة')}</span>
                  </button>
                </div>
              </div>

              {/* Names in 2 columns */}
              <div className="grid sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>{t('Name (English)', 'الاسم (إنجليزي)')} <span className="text-destructive">*</span></span>
                  </label>
                  <input 
                    className={`h-9 w-full rounded-lg border bg-background px-3 text-xs font-semibold transition-colors focus:outline-none focus:ring-1 ${
                      errors.nameEn ? 'border-destructive bg-destructive/5 focus:ring-destructive/30' : 'border-border focus:border-primary focus:ring-primary/20'
                    }`} 
                    value={nameEn} 
                    onChange={e => { setNameEn(e.target.value); validateField('nameEn', e.target.value); }} 
                    placeholder="e.g. ERP Consulting & Implementation" 
                  />
                  {errors.nameEn && (
                    <p className="text-[11px] font-medium text-destructive flex items-center gap-1 mt-0.5">
                      <AlertCircle size={12} />
                      <span>{errors.nameEn}</span>
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>{t('Name (Arabic)', 'الاسم (عربي)')} <span className="text-destructive">*</span></span>
                  </label>
                  <input 
                    className={`h-9 w-full rounded-lg border bg-background px-3 text-xs font-semibold arabic transition-colors focus:outline-none focus:ring-1 ${
                      errors.nameAr ? 'border-destructive bg-destructive/5 focus:ring-destructive/30' : 'border-border focus:border-primary focus:ring-primary/20'
                    }`} 
                    value={nameAr} 
                    onChange={e => { setNameAr(e.target.value); validateField('nameAr', e.target.value); }} 
                    dir="rtl" 
                    placeholder="مثال: استشارات وتطبيق أنظمة تخطيط الموارد" 
                  />
                  {errors.nameAr && (
                    <p className="text-[11px] font-medium text-destructive flex items-center gap-1 mt-0.5">
                      <AlertCircle size={12} />
                      <span>{errors.nameAr}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Unit of measure */}
              <div className="grid sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>{t('Unit of Measure', 'وحدة القياس')} <span className="text-destructive">*</span></span>
                  </label>
                  <select 
                    className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 cursor-pointer"
                    value={unitId} 
                    onChange={e => setUnitId(e.target.value)}
                  >
                    {units?.map(u => (
                      <option key={u.id} value={u.id}>{isRtl ? u.nameAr : u.name}</option>
                    ))}
                    {!units?.length && <option value="default">{t('Piece / Unit (PCE)', 'قطعة / وحدة')}</option>}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>{t('Tax Treatment', 'المعاملة الضريبية')} <span className="text-destructive">*</span></span>
                  </label>
                  <select 
                    className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 cursor-pointer"
                    value={taxCategory} 
                    onChange={e => setTaxCategory(e.target.value as TaxCategory)}
                  >
                    <option value="STANDARD">{t('Standard Rate 15% (ZATCA)', 'النسبة الأساسية 15% (زكاة وضريبة)')}</option>
                    <option value="ZERO_RATED">{t('Zero Rated (0%)', 'خاضع لنسبة الصفر (0%)')}</option>
                    <option value="EXEMPT">{t('Exempt from VAT', 'معفى من الضريبة')}</option>
                    <option value="OUT_OF_SCOPE">{t('Out of Scope', 'خارج النطاق الضريبي')}</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Section 2: Pricing & Commercial Terms */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-xs space-y-3">
              <span className="text-xs font-bold text-foreground uppercase tracking-wide flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5 text-primary" />
                <span>{t('Pricing & Rates', 'التسعير والمعدلات')}</span>
              </span>

              <div className="grid sm:grid-cols-2 gap-3.5">
                {/* Sales Price */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>{t('Sales Price', 'سعر البيع')} <span className="text-destructive">*</span></span>
                    <span className="text-[10px] text-muted-foreground font-normal">{t('Excl. VAT', 'قبل الضريبة')}</span>
                  </label>
                  <div className={`flex rounded-lg overflow-hidden border bg-background transition-colors ${errors.salesPrice ? 'border-destructive bg-destructive/5' : 'border-border focus-within:border-primary'}`}>
                    <span className="bg-muted px-3 flex items-center text-xs font-mono font-bold text-muted-foreground border-r border-border rtl:border-r-0 rtl:border-l select-none shrink-0">
                      SAR
                    </span>
                    <input 
                      type="number" 
                      min="0"
                      step="0.01"
                      className="w-full bg-transparent px-3 py-1.5 text-xs font-mono font-semibold outline-none" 
                      value={salesPrice} 
                      onChange={e => { setSalesPrice(e.target.value); validateField('salesPrice', e.target.value); }} 
                      placeholder="0.00" 
                    />
                  </div>
                  {errors.salesPrice && (
                    <p className="text-[11px] font-medium text-destructive flex items-center gap-1 mt-0.5">
                      <AlertCircle size={12} />
                      <span>{errors.salesPrice}</span>
                    </p>
                  )}
                </div>

                {/* Purchase Price */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>{t('Purchase / Cost Price', 'سعر الشراء / التكلفة')}</span>
                    <span className="text-[10px] text-muted-foreground font-normal">{t('Optional', 'اختياري')}</span>
                  </label>
                  <div className="flex rounded-lg overflow-hidden border border-border bg-background transition-colors focus-within:border-primary">
                    <span className="bg-muted px-3 flex items-center text-xs font-mono font-bold text-muted-foreground border-r border-border rtl:border-r-0 rtl:border-l select-none shrink-0">
                      SAR
                    </span>
                    <input 
                      type="number" 
                      min="0"
                      step="0.01"
                      className="w-full bg-transparent px-3 py-1.5 text-xs font-mono font-semibold outline-none" 
                      value={purchasePrice} 
                      onChange={e => setPurchasePrice(e.target.value)} 
                      placeholder="0.00" 
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Section 3: Collapsible Additional Details (SKU, Barcode, Descriptions) */}
            <div className="pt-1">
              <button 
                type="button" 
                onClick={() => setShowMore(!showMore)} 
                className="inline-flex items-center gap-2 text-xs font-bold text-primary hover:underline cursor-pointer select-none py-1"
              >
                {showMore ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                <span>{showMore ? t('Hide additional details', 'إخفاء التفاصيل الإضافية') : t('+ Show additional specifications (SKU, Barcode, Descriptions, Inventory)', '+ عرض تفاصيل إضافية (رمز SKU، الباركود، الوصف، تتبع المخزون)')}</span>
              </button>
            </div>

            {showMore && (
              <div className="bg-card border border-border rounded-xl p-4 shadow-xs space-y-3.5 fade-up">
                <span className="text-xs font-bold text-foreground uppercase tracking-wide flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-primary" />
                  <span>{t('Additional Specifications', 'مواصفات إضافية')}</span>
                </span>

                {type === 'PRODUCT' && (
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        <Tag size={13} className="text-muted-foreground" />
                        <span>{t('SKU (Stock Keeping Unit)', 'رمز الصنف المخزني (SKU)')}</span>
                      </label>
                      <input 
                        className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-mono font-semibold" 
                        value={sku} 
                        onChange={e => setSku(e.target.value)} 
                        placeholder="e.g. PRD-9001"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        <Barcode size={13} className="text-muted-foreground" />
                        <span>{t('Barcode / GTIN', 'الباركود الدولي')}</span>
                      </label>
                      <input 
                        className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-mono font-semibold" 
                        value={barcode} 
                        onChange={e => setBarcode(e.target.value)} 
                        placeholder="6281000123456"
                      />
                    </div>
                  </div>
                )}

                {/* Inventory Toggle */}
                {type === 'PRODUCT' && (
                  <label className="flex items-center gap-2 cursor-pointer select-none py-1">
                    <input 
                      type="checkbox" 
                      className="h-4 w-4 rounded border-border text-primary focus:ring-primary/20 cursor-pointer" 
                      checked={trackInventory} 
                      onChange={e => setTrackInventory(e.target.checked)} 
                    />
                    <span className="text-xs font-semibold text-foreground">{t('Track Inventory Balance for this product', 'تتبع رصيد المخزون لهذا المنتج')}</span>
                  </label>
                )}

                {/* Descriptions */}
                <div className="grid sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground">{t('Description (English)', 'الوصف (إنجليزي)')}</label>
                    <textarea 
                      className="w-full rounded-lg border border-border bg-background p-2.5 text-xs font-medium min-h-20 resize-none focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20" 
                      value={descriptionEn} 
                      onChange={e => setDescriptionEn(e.target.value)} 
                      placeholder="Detailed item description shown on invoices..."
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground">{t('Description (Arabic)', 'الوصف (عربي)')}</label>
                    <textarea 
                      className="w-full rounded-lg border border-border bg-background p-2.5 text-xs font-medium arabic min-h-20 resize-none focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20" 
                      value={descriptionAr} 
                      onChange={e => setDescriptionAr(e.target.value)} 
                      dir="rtl"
                      placeholder="وصف تفصيلي يظهر في الفواتير..."
                    />
                  </div>
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Sticky Action Footer */}
        <div className="p-4 px-6 border-t border-border bg-card/60 flex items-center justify-between gap-3 mt-auto">
          <div className="text-xs text-muted-foreground hidden sm:block">
            <span className="text-destructive">*</span> {t('indicates required fields', 'تشير إلى حقول إلزامية')}
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-auto rtl:sm:mr-auto rtl:sm:ml-0">
            <Button 
              type="button" 
              variant="outline" 
              size="sm"
              onClick={() => onOpenChange(false)} 
              className="h-9 px-4 rounded-lg text-xs font-semibold cursor-pointer flex-1 sm:flex-initial"
            >
              {t('Cancel', 'إلغاء')}
            </Button>
            <Button 
              type="submit" 
              form="catalog-form" 
              size="sm"
              className="h-9 px-5 rounded-lg btn-primary shadow-xs text-xs font-semibold cursor-pointer flex-1 sm:flex-initial flex items-center justify-center gap-1.5" 
              disabled={isSaving}
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSaving ? t('Saving...', 'جاري الحفظ...') : (mode === 'edit' ? t('Save Changes', 'حفظ التعديلات') : t('Save Item', 'حفظ الصنف'))}</span>
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
