import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  customFetch,
  getFindPartiesQueryKey,
  getGetCustomersQueryKey,
  getGetSuppliersQueryKey,
  getListCatalogItemsQueryKey,
} from '@workspace/api-client-react';
import { queryClient } from '@/lib/queryClient';
import { useTranslation } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Building2, Loader2, Package, Plus, UserPlus } from 'lucide-react';

export interface QuickCreatePartyModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgId: string;
  role: 'customer' | 'supplier';
  onCreated: (party: any) => void;
}

export function QuickCreatePartyModal({
  open,
  onOpenChange,
  orgId,
  role,
  onCreated,
}: QuickCreatePartyModalProps) {
  const { t, isRtl } = useTranslation();
  const isCustomer = role === 'customer';

  const [partyType, setPartyType] = useState<'company' | 'individual'>('company');
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [vatNumber, setVatNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setPartyType('company');
      setNameEn('');
      setNameAr('');
      setVatNumber('');
      setPhone('');
      setEmail('');
      setError('');
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const trimmedEn = nameEn.trim();
    const trimmedAr = nameAr.trim();
    if (!trimmedEn && !trimmedAr) {
      setError(t('Please enter a name (English or Arabic).', 'يرجى إدخال الاسم (بالعربية أو الإنجليزية).'));
      return;
    }
    const cleanVat = vatNumber.trim();
    if (cleanVat && !(/^3\d{13}3$/.test(cleanVat))) {
      setError(t('Saudi VAT number must be 15 digits starting and ending with 3.', 'الرقم الضريبي السعودي يجب أن يكون 15 رقماً يبدأ وينتهي بـ 3.'));
      return;
    }

    setSaving(true);
    setError('');
    try {
      const payload: Record<string, any> = {
        partyType,
        status: 'active',
        vatRegistered: !!cleanVat,
        ...(cleanVat ? { vatNumber: cleanVat } : {}),
        ...(phone.trim() ? { primaryPhone: phone.trim() } : {}),
        ...(email.trim() ? { primaryEmail: email.trim() } : {}),
      };
      if (partyType === 'company') {
        payload.businessNameEnglish = trimmedEn || trimmedAr;
        if (trimmedAr) payload.businessNameArabic = trimmedAr;
      } else {
        payload.firstName = trimmedEn || trimmedAr;
        if (trimmedAr) payload.arabicName = trimmedAr;
      }

      const endpoint = isCustomer
        ? `/api/organizations/${orgId}/customers`
        : `/api/organizations/${orgId}/suppliers`;

      const created = await customFetch<any>(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getGetCustomersQueryKey(orgId) }),
        queryClient.invalidateQueries({ queryKey: getGetSuppliersQueryKey(orgId) }),
        queryClient.invalidateQueries({ queryKey: getFindPartiesQueryKey(orgId) }),
        queryClient.invalidateQueries({
          predicate: (q) => {
            const k = JSON.stringify(q.queryKey || []);
            return k.includes('customers') || k.includes('suppliers') || k.includes('parties');
          },
        }),
      ]);

      showAlert.toast(
        isCustomer
          ? t('Customer added & selected!', 'تمت إضافة العميل وتحديده!')
          : t('Supplier added & selected!', 'تمت إضافة المورد وتحديده!'),
        'success'
      );
      onCreated(created);
      onOpenChange(false);
    } catch (err: any) {
      setError(getErrorMessage(err, t('Failed to save. Please try again.', 'فشل الحفظ. يرجى المحاولة مرة أخرى.')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-2xl p-0 overflow-hidden" dir={isRtl ? 'rtl' : 'ltr'}>
        <DialogHeader className="px-5 py-4 border-b border-border bg-muted/20">
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-[#027C45]/10 text-[#027C45]">
              {isCustomer ? <UserPlus size={16} /> : <Building2 size={16} />}
            </span>
            {isCustomer
              ? t('Quick Add Customer', 'إضافة عميل سريع')
              : t('Quick Add Supplier', 'إضافة مورد سريع')}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {isCustomer
              ? t('Create a new customer and select them immediately.', 'إنشاء عميل جديد وتحديده فوراً في النموذج.')
              : t('Create a new supplier and select them immediately.', 'إنشاء مورد جديد وتحديده فوراً في النموذج.')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          {error && (
            <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <div className="flex gap-2 bg-muted p-1 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setPartyType('company')}
              className={`flex-1 py-1.5 rounded-md font-semibold transition-colors ${
                partyType === 'company' ? 'bg-[#027C45] text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('Company / B2B', 'شركة / مؤسسة')}
            </button>
            <button
              type="button"
              onClick={() => setPartyType('individual')}
              className={`flex-1 py-1.5 rounded-md font-semibold transition-colors ${
                partyType === 'individual' ? 'bg-[#027C45] text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('Individual / B2C', 'فرد')}
            </button>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-muted-foreground uppercase">
              {t('Name (English)', 'الاسم بالإنجليزية')} <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              autoFocus
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              placeholder={isCustomer ? t('e.g. Al-Noor Trading Co.', 'مثال: شركة النور للتجارة') : t('e.g. Riyadh Supply Co.', 'مثال: شركة الرياض للتوريد')}
              className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-muted-foreground uppercase">
              {t('Name (Arabic)', 'الاسم بالعربية')}
            </label>
            <input
              type="text"
              dir="rtl"
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              placeholder="الاسم بالعربية (اختياري)"
              className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-muted-foreground uppercase">
                {t('VAT / TRN (15 digits)', 'الرقم الضريبي')}
              </label>
              <input
                type="text"
                maxLength={15}
                value={vatNumber}
                onChange={(e) => setVatNumber(e.target.value.replace(/\D/g, ''))}
                placeholder="300000000000003"
                className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-muted-foreground uppercase">
                {t('Phone', 'رقم الجوال')}
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+966 5X XXX XXXX"
                className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-muted-foreground uppercase">
              {t('Email', 'البريد الإلكتروني')}
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="accounts@company.sa"
              className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="px-4 py-2 rounded-lg text-xs font-semibold border border-input bg-background hover:bg-muted transition-colors"
            >
              {t('Cancel', 'إلغاء')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#027C45] hover:bg-[#026638] text-white inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              {isCustomer ? t('Save & Select Customer', 'حفظ وتحديد العميل') : t('Save & Select Supplier', 'حفظ وتحديد المورد')}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface QuickCreateCatalogModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgId: string;
  defaultMode?: 'sales' | 'purchase';
  onCreated: (item: any) => void;
}

export function QuickCreateCatalogModal({
  open,
  onOpenChange,
  orgId,
  defaultMode = 'sales',
  onCreated,
}: QuickCreateCatalogModalProps) {
  const { t, isRtl } = useTranslation();

  const { data: unitsData } = useQuery<any[]>({
    queryKey: ['catalog-units', orgId],
    enabled: !!orgId && open,
    queryFn: () => customFetch<any[]>(`/api/organizations/${orgId}/catalog/units`),
    staleTime: 5 * 60 * 1000,
  });
  const units = Array.isArray(unitsData) ? unitsData : [];

  const [type, setType] = useState<'SERVICE' | 'PRODUCT'>('SERVICE');
  const [name, setName] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [sku, setSku] = useState('');
  const [unitId, setUnitId] = useState('');
  const [salesPrice, setSalesPrice] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [taxCategory, setTaxCategory] = useState<'STANDARD' | 'ZERO_RATED' | 'EXEMPT' | 'OUT_OF_SCOPE'>('STANDARD');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setType('SERVICE');
      setName('');
      setNameAr('');
      setSku('');
      setSalesPrice('');
      setPurchasePrice('');
      setTaxCategory('STANDARD');
      setError('');
    }
  }, [open]);

  useEffect(() => {
    if (open && units.length > 0 && !unitId) {
      const preferred = units.find((u) => u.code === 'unit' || u.code === 'piece' || u.code === 'service') || units[0];
      if (preferred?.id) setUnitId(preferred.id);
    }
  }, [open, units, unitId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!name.trim()) {
      setError(t('Item name is required.', 'اسم المنتج أو الخدمة مطلوب.'));
      return;
    }
    const chosenUnitId = unitId || units[0]?.id;
    if (!chosenUnitId) {
      setError(t('Loading units, please try again in a moment.', 'جارٍ تحميل الوحدات، يرجى المحاولة مرة أخرى.'));
      return;
    }

    const sPrice = parseFloat(salesPrice || '0');
    const pPrice = parseFloat(purchasePrice || '0');
    if (Number.isNaN(sPrice) || sPrice < 0 || Number.isNaN(pPrice) || pPrice < 0) {
      setError(t('Prices must be valid non-negative numbers.', 'يجب أن تكون الأسعار أرقاماً صحيحة غير سالبة.'));
      return;
    }

    setSaving(true);
    setError('');
    try {
      const taxRate = taxCategory === 'STANDARD' ? '15.00' : '0.00';
      const created = await customFetch<any>(`/api/organizations/${orgId}/catalog/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          name: name.trim(),
          nameAr: nameAr.trim() || undefined,
          sku: sku.trim() || undefined,
          unitId: chosenUnitId,
          salesPrice: sPrice.toFixed(2),
          purchasePrice: pPrice.toFixed(2),
          taxCategory,
          taxRate,
          status: 'ACTIVE',
          trackInventory: false,
        }),
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListCatalogItemsQueryKey(orgId) }),
        queryClient.invalidateQueries({
          predicate: (q) => JSON.stringify(q.queryKey || []).includes('catalog'),
        }),
      ]);

      showAlert.toast(
        t('Catalog item added & selected!', 'تمت إضافة المنتج وتحديده!'),
        'success'
      );
      onCreated(created);
      onOpenChange(false);
    } catch (err: any) {
      setError(getErrorMessage(err, t('Failed to create catalog item.', 'فشل إنشاء المنتج / الخدمة.')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-2xl p-0 overflow-hidden" dir={isRtl ? 'rtl' : 'ltr'}>
        <DialogHeader className="px-5 py-4 border-b border-border bg-muted/20">
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-[#027C45]/10 text-[#027C45]">
              <Package size={16} />
            </span>
            {t('Quick Add Catalog Item', 'إضافة منتج / خدمة سريع')}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {t('Add a new product or service and fill this line immediately.', 'أضف منتجاً أو خدمة جديدة واملأ هذا البند فوراً.')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          {error && (
            <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <div className="flex gap-2 bg-muted p-1 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setType('SERVICE')}
              className={`flex-1 py-1.5 rounded-md font-semibold transition-colors ${
                type === 'SERVICE' ? 'bg-[#027C45] text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('Service', 'خدمة')}
            </button>
            <button
              type="button"
              onClick={() => setType('PRODUCT')}
              className={`flex-1 py-1.5 rounded-md font-semibold transition-colors ${
                type === 'PRODUCT' ? 'bg-[#027C45] text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('Product', 'منتج')}
            </button>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-muted-foreground uppercase">
              {t('Item Name (English)', 'اسم المنتج / الخدمة')} <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('e.g. Consulting Service', 'مثال: خدمة استشارية')}
              className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-muted-foreground uppercase">
                {t('Name (Arabic)', 'الاسم بالعربية')}
              </label>
              <input
                type="text"
                dir="rtl"
                value={nameAr}
                onChange={(e) => setNameAr(e.target.value)}
                placeholder="الاسم بالعربية"
                className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-muted-foreground uppercase">
                {t('SKU / Code (Optional)', 'الرمز / SKU')}
              </label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="SKU-001"
                className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-muted-foreground uppercase">
                {defaultMode === 'purchase' ? t('Purchase Price (SAR)', 'سعر الشراء') : t('Sales Price (SAR)', 'سعر البيع')}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={defaultMode === 'purchase' ? purchasePrice : salesPrice}
                onChange={(e) =>
                  defaultMode === 'purchase' ? setPurchasePrice(e.target.value) : setSalesPrice(e.target.value)
                }
                placeholder="0.00"
                className="w-full px-3 py-2 bg-background border border-input rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-muted-foreground uppercase">
                {t('VAT Category', 'فئة الضريبة')}
              </label>
              <select
                value={taxCategory}
                onChange={(e) => setTaxCategory(e.target.value as any)}
                className="w-full px-2.5 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
              >
                <option value="STANDARD">{t('Standard VAT 15%', 'ضريبة 15%')}</option>
                <option value="ZERO_RATED">{t('Zero-Rated 0%', 'نسبة صفرية 0%')}</option>
                <option value="EXEMPT">{t('Exempt 0%', 'معفى 0%')}</option>
                <option value="OUT_OF_SCOPE">{t('Out of Scope', 'خارج النطاق')}</option>
              </select>
            </div>
          </div>

          {units.length > 0 && (
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-muted-foreground uppercase">
                {t('Unit', 'الوحدة')}
              </label>
              <select
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
                className="w-full px-2.5 py-2 bg-background border border-input rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
              >
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {isRtl && u.nameAr ? u.nameAr : u.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="px-4 py-2 rounded-lg text-xs font-semibold border border-input bg-background hover:bg-muted transition-colors"
            >
              {t('Cancel', 'إلغاء')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#027C45] hover:bg-[#026638] text-white inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              {t('Save & Select Item', 'حفظ وتحديد المنتج')}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
