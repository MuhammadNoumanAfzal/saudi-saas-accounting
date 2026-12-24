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
import { Building2, Landmark, Loader2, MapPin, Package, Plus, UserPlus } from 'lucide-react';

function formatDetailedError(err: any, fallback: string): string {
  const base = getErrorMessage(err, fallback);
  const details = err?.data?.details || err?.response?.data?.details || err?.details;
  if (Array.isArray(details) && details.length > 0) {
    const msgs = details
      .map((d: any) => {
        const path = Array.isArray(d?.path) ? d.path.join('.') : '';
        const msg = d?.message || '';
        return path ? `${path}: ${msg}` : msg;
      })
      .filter(Boolean);
    if (msgs.length > 0) return msgs.join(' · ');
  }
  return base;
}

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

  const [partyType, setPartyType] = useState<'organization' | 'individual'>('organization');
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [vatNumber, setVatNumber] = useState('');
  const [crNumber, setCrNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [street, setStreet] = useState('');
  const [buildingNumber, setBuildingNumber] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [additionalNumber, setAdditionalNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setPartyType('organization');
      setNameEn('');
      setNameAr('');
      setVatNumber('');
      setCrNumber('');
      setPhone('');
      setEmail('');
      setPaymentTerms('');
      setCreditLimit('');
      setCity('');
      setDistrict('');
      setStreet('');
      setBuildingNumber('');
      setPostalCode('');
      setAdditionalNumber('');
      setNotes('');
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
    if (cleanVat && !/^3\d{13}3$/.test(cleanVat)) {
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
        ...(crNumber.trim() ? { commercialRegistrationNumber: crNumber.trim() } : {}),
        ...(phone.trim() ? { primaryPhone: phone.trim() } : {}),
        ...(email.trim() ? { primaryEmail: email.trim() } : {}),
        ...(paymentTerms.trim() ? { paymentTerms: paymentTerms.trim() } : {}),
        ...(creditLimit.trim() && !Number.isNaN(Number(creditLimit)) ? { creditLimit: String(Number(creditLimit).toFixed(2)) } : {}),
        ...(city.trim() ? { city: city.trim() } : {}),
        ...(district.trim() ? { billingDistrict: district.trim() } : {}),
        ...(street.trim() ? { billingStreet: street.trim() } : {}),
        ...(buildingNumber.trim() ? { billingBuildingNumber: buildingNumber.trim() } : {}),
        ...(postalCode.trim() ? { billingPostalCode: postalCode.trim() } : {}),
        ...(additionalNumber.trim() ? { billingAdditionalNumber: additionalNumber.trim() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      };
      if (partyType === 'organization') {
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
      const msg = formatDetailedError(err, t('Failed to save. Please try again.', 'فشل الحفظ. يرجى المحاولة مرة أخرى.'));
      setError(msg);
      showAlert.toast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-2xl max-h-[90vh] rounded-2xl p-0 flex flex-col overflow-hidden"
        dir={isRtl ? 'rtl' : 'ltr'}
      >
        <DialogHeader className="px-6 py-4 border-b border-border bg-muted/20 shrink-0">
          <DialogTitle className="text-base font-bold flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-[#027C45]/10 text-[#027C45]">
              {isCustomer ? <UserPlus size={18} /> : <Building2 size={18} />}
            </span>
            {isCustomer
              ? t('Add New Customer', 'إضافة عميل جديد')
              : t('Add New Supplier', 'إضافة مورد جديد')}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {isCustomer
              ? t('Create a complete customer profile and select it immediately in your document.', 'إنشاء ملف عميل كامل وتحديده فوراً في المستند.')
              : t('Create a complete supplier profile and select it immediately in your document.', 'إنشاء ملف مورد كامل وتحديده فوراً في المستند.')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            {error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs font-medium text-red-600 dark:text-red-400">
                {error}
              </div>
            )}

            {/* Party Type Toggle */}
            <div className="flex gap-2 bg-muted p-1 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setPartyType('organization')}
                className={`flex-1 py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                  partyType === 'organization' ? 'bg-[#027C45] text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t('Company / B2B', 'شركة / مؤسسة')}
              </button>
              <button
                type="button"
                onClick={() => setPartyType('individual')}
                className={`flex-1 py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                  partyType === 'individual' ? 'bg-[#027C45] text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t('Individual / B2C', 'فرد')}
              </button>
            </div>

            {/* Identity & Contact */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                  className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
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
                  className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                />
              </div>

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
                  className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">
                  {t('CR Number', 'رقم السجل التجاري')}
                </label>
                <input
                  type="text"
                  value={crNumber}
                  onChange={(e) => setCrNumber(e.target.value)}
                  placeholder="1010XXXXXX"
                  className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">
                  {t('Primary Phone', 'رقم الجوال')}
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+966 5X XXX XXXX"
                  className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">
                  {t('Primary Email', 'البريد الإلكتروني')}
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="accounts@company.sa"
                  className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">
                  {t('Payment Terms', 'شروط الدفع')}
                </label>
                <input
                  type="text"
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  placeholder={t('e.g. Net 15 / Net 30', 'مثال: صافي 15 يوم')}
                  className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">
                  {t('Credit Limit (SAR)', 'الحد الائتماني (ر.س)')}
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                />
              </div>
            </div>

            {/* Saudi National Address (ZATCA) */}
            <div className="pt-3 border-t border-border space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                <MapPin size={14} className="text-[#027C45]" />
                {t('Saudi National Address (Optional — for ZATCA)', 'العنوان الوطني السعودي (اختياري — لهيئة الزكاة)')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted-foreground uppercase">{t('City', 'المدينة')}</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder={t('Riyadh', 'الرياض')}
                    className="w-full h-9.5 px-3 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted-foreground uppercase">{t('District', 'الحي')}</label>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder={t('Al Olaya', 'العليا')}
                    className="w-full h-9.5 px-3 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted-foreground uppercase">{t('Street', 'الشارع')}</label>
                  <input
                    type="text"
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    placeholder={t('King Fahd Rd', 'طريق الملك فهد')}
                    className="w-full h-9.5 px-3 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted-foreground uppercase">{t('Building No', 'رقم المبنى')}</label>
                  <input
                    type="text"
                    maxLength={4}
                    value={buildingNumber}
                    onChange={(e) => setBuildingNumber(e.target.value.replace(/\D/g, ''))}
                    placeholder="1234"
                    className="w-full h-9.5 px-3 bg-background border border-input rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted-foreground uppercase">{t('Postal Code', 'الرمز البريدي')}</label>
                  <input
                    type="text"
                    maxLength={5}
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="12211"
                    className="w-full h-9.5 px-3 bg-background border border-input rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted-foreground uppercase">{t('Additional No', 'الرقم الإضافي')}</label>
                  <input
                    type="text"
                    maxLength={4}
                    value={additionalNumber}
                    onChange={(e) => setAdditionalNumber(e.target.value.replace(/\D/g, ''))}
                    placeholder="5678"
                    className="w-full h-9.5 px-3 bg-background border border-input rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                  />
                </div>
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-muted-foreground uppercase">
                {t('Internal Notes', 'ملاحظات داخلية')}
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('Optional notes...', 'ملاحظات اختيارية...')}
                className="w-full px-3 py-2 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
              />
            </div>
          </div>

          <div className="px-6 py-4 border-t border-border bg-muted/20 flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold border border-input bg-background hover:bg-muted transition-colors cursor-pointer"
            >
              {t('Cancel', 'إلغاء')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#027C45] hover:bg-[#026638] text-white inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors cursor-pointer shadow-xs"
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
  const [barcode, setBarcode] = useState('');
  const [unitId, setUnitId] = useState('');
  const [salesPrice, setSalesPrice] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [taxCategory, setTaxCategory] = useState<'STANDARD' | 'ZERO_RATED' | 'EXEMPT' | 'OUT_OF_SCOPE'>('STANDARD');
  const [trackInventory, setTrackInventory] = useState(false);
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setType('SERVICE');
      setName('');
      setNameAr('');
      setSku('');
      setBarcode('');
      setSalesPrice('');
      setPurchasePrice('');
      setTaxCategory('STANDARD');
      setTrackInventory(false);
      setDescription('');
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
          barcode: barcode.trim() || undefined,
          description: description.trim() || undefined,
          unitId: chosenUnitId,
          salesPrice: sPrice.toFixed(2),
          purchasePrice: pPrice.toFixed(2),
          taxCategory,
          taxRate,
          status: 'ACTIVE',
          trackInventory: type === 'PRODUCT' ? trackInventory : false,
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
      const msg = formatDetailedError(err, t('Failed to create catalog item.', 'فشل إنشاء المنتج / الخدمة.'));
      setError(msg);
      showAlert.toast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-2xl max-h-[90vh] rounded-2xl p-0 flex flex-col overflow-hidden"
        dir={isRtl ? 'rtl' : 'ltr'}
      >
        <DialogHeader className="px-6 py-4 border-b border-border bg-muted/20 shrink-0">
          <DialogTitle className="text-base font-bold flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-[#027C45]/10 text-[#027C45]">
              <Package size={18} />
            </span>
            {t('Add New Catalog Item', 'إضافة منتج / خدمة جديدة')}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {t('Create a complete product or service and fill this line item immediately.', 'إنشاء منتج أو خدمة كاملة وملء هذا البند فوراً.')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs font-medium text-red-600 dark:text-red-400">
                {error}
              </div>
            )}

            <div className="flex gap-2 bg-muted p-1 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => { setType('SERVICE'); setTrackInventory(false); }}
                className={`flex-1 py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                  type === 'SERVICE' ? 'bg-[#027C45] text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t('Service', 'خدمة')}
              </button>
              <button
                type="button"
                onClick={() => setType('PRODUCT')}
                className={`flex-1 py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                  type === 'PRODUCT' ? 'bg-[#027C45] text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t('Product', 'منتج')}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                  className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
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
                  className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">
                  {t('SKU / Code', 'الرمز / SKU')}
                </label>
                <input
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="SKU-001"
                  className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">
                  {t('Barcode (Optional)', 'الباركود (اختياري)')}
                </label>
                <input
                  type="text"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  placeholder="6281000000000"
                  className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">
                  {t('Sales Price (SAR)', 'سعر البيع (ر.س)')}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={salesPrice}
                  onChange={(e) => setSalesPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">
                  {t('Purchase Price (SAR)', 'سعر الشراء (ر.س)')}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground uppercase">
                  {t('VAT Category', 'فئة الضريبة')}
                </label>
                <select
                  value={taxCategory}
                  onChange={(e) => setTaxCategory(e.target.value as any)}
                  className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                >
                  <option value="STANDARD">{t('Standard VAT 15%', 'ضريبة 15%')}</option>
                  <option value="ZERO_RATED">{t('Zero-Rated 0%', 'نسبة صفرية 0%')}</option>
                  <option value="EXEMPT">{t('Exempt 0%', 'معفى 0%')}</option>
                  <option value="OUT_OF_SCOPE">{t('Out of Scope', 'خارج النطاق')}</option>
                </select>
              </div>

              {units.length > 0 && (
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted-foreground uppercase">
                    {t('Unit', 'الوحدة')}
                  </label>
                  <select
                    value={unitId}
                    onChange={(e) => setUnitId(e.target.value)}
                    className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
                  >
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {isRtl && u.nameAr ? u.nameAr : u.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {type === 'PRODUCT' && (
              <label className="flex items-center justify-between p-3 rounded-xl bg-muted/30 border border-border cursor-pointer">
                <div>
                  <span className="text-xs font-bold text-foreground block">{t('Track Inventory', 'تتبع المخزون')}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {t('Automatically deduct/add stock levels on invoices and purchase bills.', 'خصم وإضافة الكميات تلقائياً في المخزون عند الفوترة.')}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={trackInventory}
                  onChange={(e) => setTrackInventory(e.target.checked)}
                  className="h-4 w-4 accent-[#027C45]"
                />
              </label>
            )}

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-muted-foreground uppercase">
                {t('Description (Optional)', 'الوصف (اختياري)')}
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t('Optional item description...', 'وصف اختياري للمنتج أو الخدمة...')}
                className="w-full px-3 py-2 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
              />
            </div>
          </div>

          <div className="px-6 py-4 border-t border-border bg-muted/20 flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold border border-input bg-background hover:bg-muted transition-colors cursor-pointer"
            >
              {t('Cancel', 'إلغاء')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#027C45] hover:bg-[#026638] text-white inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors cursor-pointer shadow-xs"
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

export interface QuickBankDetailsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgId: string;
  initial?: {
    bankName?: string | null;
    bankAccountName?: string | null;
    bankIban?: string | null;
    bankSwift?: string | null;
    legalNameEnglish?: string | null;
  };
  onSaved: () => void;
}

export function QuickBankDetailsModal({
  open,
  onOpenChange,
  orgId,
  initial,
  onSaved,
}: QuickBankDetailsModalProps) {
  const { t, isRtl } = useTranslation();
  const [bankName, setBankName] = useState('');
  const [bankAccountName, setBankAccountName] = useState('');
  const [bankIban, setBankIban] = useState('');
  const [bankSwift, setBankSwift] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setBankName(initial?.bankName || '');
      setBankAccountName(initial?.bankAccountName || initial?.legalNameEnglish || '');
      setBankIban(initial?.bankIban || '');
      setBankSwift(initial?.bankSwift || '');
      setError('');
    }
  }, [open, initial]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!bankName.trim() && !bankIban.trim()) {
      setError(t('Please enter at least Bank Name or IBAN.', 'يرجى إدخال اسم البنك أو رقم الآيبان على الأقل.'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      await customFetch(`/api/organizations/${orgId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bankName: bankName.trim() || null,
          bankAccountName: bankAccountName.trim() || null,
          bankIban: bankIban.trim() || null,
          bankSwift: bankSwift.trim() || null,
        }),
      });
      await queryClient.invalidateQueries({
        predicate: (q) => {
          const k = JSON.stringify(q.queryKey || []);
          return k.includes('session') || k.includes('organizations') || k.includes('invoices');
        },
      });
      showAlert.toast(t('Bank / IBAN details saved!', 'تم حفظ تفاصيل الحساب البنكي!'), 'success');
      onSaved();
      onOpenChange(false);
    } catch (err: any) {
      const msg = formatDetailedError(err, t('Could not save bank details.', 'تعذر حفظ تفاصيل البنك.'));
      setError(msg);
      showAlert.toast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg rounded-2xl p-0 overflow-hidden" dir={isRtl ? 'rtl' : 'ltr'}>
        <DialogHeader className="px-6 py-4 border-b border-border bg-muted/20">
          <DialogTitle className="text-base font-bold flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-[#027C45]/10 text-[#027C45]">
              <Landmark size={18} />
            </span>
            {t('Company Bank / IBAN Details', 'تفاصيل الحساب البنكي / الآيبان للمنشأة')}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {t('Saved to your organization profile and displayed on invoices when enabled.', 'تُحفظ في ملف المنشأة وتظهر على الفواتير عند تفعيل الخيار.')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-muted-foreground uppercase">
              {t('Bank Name', 'اسم البنك')}
            </label>
            <input
              type="text"
              autoFocus
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder={t('e.g. Al Rajhi Bank / SNB', 'مثال: مصرف الراجحي / البنك الأهلي')}
              className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-muted-foreground uppercase">
              {t('Beneficiary / Account Holder Name', 'اسم المستفيد / صاحب الحساب')}
            </label>
            <input
              type="text"
              value={bankAccountName}
              onChange={(e) => setBankAccountName(e.target.value)}
              placeholder={initial?.legalNameEnglish || t('Company Legal Name', 'الاسم القانوني للمنشأة')}
              className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-muted-foreground uppercase">
              {t('IBAN Number', 'رقم الآيبان (IBAN)')}
            </label>
            <input
              type="text"
              value={bankIban}
              onChange={(e) => setBankIban(e.target.value)}
              placeholder="SA00 0000 0000 0000 0000 0000"
              className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-muted-foreground uppercase">
              {t('SWIFT / BIC Code (Optional)', 'رمز السويفت (اختياري)')}
            </label>
            <input
              type="text"
              value={bankSwift}
              onChange={(e) => setBankSwift(e.target.value)}
              placeholder="RJHISARI"
              className="w-full h-10 px-3 bg-background border border-input rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#027C45]/25"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold border border-input bg-background hover:bg-muted transition-colors cursor-pointer"
            >
              {t('Cancel', 'إلغاء')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#027C45] hover:bg-[#026638] text-white inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors cursor-pointer shadow-xs"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Landmark size={14} />}
              {t('Save Bank Details', 'حفظ تفاصيل البنك')}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
