import { useState, useEffect } from 'react';
import { useTranslation, Button } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { useCreateAccount } from '@workspace/api-client-react';
import type { Account } from '@workspace/api-client-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { customFetch, getListAccountsQueryKey } from '@workspace/api-client-react';
import { 
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription 
} from '@/components/ui/sheet';
import { 
  Landmark, ShieldCheck, AlertCircle, AlertTriangle, 
  Layers, FileText, Loader2, CheckCircle2, ChevronDown, Check, Pencil, Trash2
} from 'lucide-react';

interface AccountCreateSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgId: string;
  initialAccount?: Account | null;
  onSuccess: () => void;
}

export function AccountCreateSheet({
  open,
  onOpenChange,
  orgId,
  initialAccount,
  onSuccess,
}: AccountCreateSheetProps) {
  const { t, isRtl } = useTranslation();
  const queryClient = useQueryClient();
  const createMutation = useCreateAccount();

  const [code, setCode] = useState('');
  const [nameEnglish, setNameEnglish] = useState('');
  const [nameArabic, setNameArabic] = useState('');
  const [type, setType] = useState('EXPENSE');
  const [subtype, setSubtype] = useState('OPERATING_EXPENSE');
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [addingSubtype, setAddingSubtype] = useState(false);
  const [subtypeMenuOpen, setSubtypeMenuOpen] = useState(false);
  const [editingSubtypeId, setEditingSubtypeId] = useState<string | null>(null);
  const [newSubtypeName, setNewSubtypeName] = useState('');
  const [savingSubtype, setSavingSubtype] = useState(false);

  const standardSubtypes = [
    { value: 'CASH_EQUIVALENT', label: t('Cash & Bank Balances', 'نقدية وما في حكمها') },
    { value: 'ACCOUNTS_RECEIVABLE', label: t('Accounts Receivable', 'العملاء والذمم المدينة') },
    { value: 'INVENTORY', label: t('Inventory & Stock', 'المخزون السلعي') },
    { value: 'FIXED_ASSET', label: t('Property, Plant & Equipment', 'الأصول الثابتة') },
    { value: 'ACCOUNTS_PAYABLE', label: t('Accounts Payable', 'الموردون والذمم الدائنة') },
    { value: 'VAT_OUTPUT', label: t('ZATCA VAT Output Payable', 'ضريبة المخرجات المستحقة') },
    { value: 'VAT_INPUT', label: t('ZATCA VAT Input Claimable', 'ضريبة المدخلات القابلة للاسترداد') },
    { value: 'OPERATING_REVENUE', label: t('Operating Sales Revenue', 'إيرادات المبيعات والخدمات') },
    { value: 'COST_OF_SALES', label: t('Cost of Goods Sold', 'تكلفة المبيعات والبضاعة') },
    { value: 'OPERATING_EXPENSE', label: t('General & Administrative Expense', 'مصروفات إدارية وتشغيلية') },
  ];
  const selectedSubtypeLabel =
    standardSubtypes.find((s) => s.value === subtype)?.label || subtype || t('Select subtype...', 'اختر التصنيف الفرعي...');

  const { data: customSubtypes = [], refetch: refetchSubtypes } = useQuery<any[]>({
    queryKey: ['accounting-custom-subtypes', orgId],
    enabled: !!orgId && open,
    queryFn: () => customFetch(`/api/organizations/${orgId}/accounting/subtypes`),
  });

  const handleSaveCustomSubtype = async () => {
    const clean = newSubtypeName.trim();
    if (!clean) return;
    setSavingSubtype(true);
    try {
      if (editingSubtypeId) {
        const updated: any = await customFetch(`/api/organizations/${orgId}/accounting/subtypes/${editingSubtypeId}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: clean }),
        });
        await refetchSubtypes();
        setSubtype(updated?.name || clean);
        showAlert.toast(t('Custom subtype updated!', 'تم تحديث التصنيف الفرعي!'), 'success');
      } else {
        const created: any = await customFetch(`/api/organizations/${orgId}/accounting/subtypes`, {
          method: 'POST',
          body: JSON.stringify({ accountType: type, name: clean }),
        });
        await refetchSubtypes();
        setSubtype(created?.name || clean);
        showAlert.toast(t('Custom subtype added!', 'تمت إضافة التصنيف الفرعي!'), 'success');
      }
      setNewSubtypeName('');
      setEditingSubtypeId(null);
      setAddingSubtype(false);
    } catch (err) {
      showAlert.error(t('Failed', 'فشل'), getErrorMessage(err));
    } finally {
      setSavingSubtype(false);
    }
  };

  const handleDeleteCustomSubtype = async (cs: any) => {
    const ok = await showAlert.confirm(
      t(`Delete "${cs.name}"?`, `حذف "${cs.name}"؟`),
      t('Existing accounts using this subtype will remain unchanged.', 'الحسابات الحالية لن تتأثر.'),
      t('Delete', 'حذف'),
      t('Cancel', 'إلغاء')
    );
    if (!ok) return;
    try {
      await customFetch(`/api/organizations/${orgId}/accounting/subtypes/${cs.id}`, { method: 'DELETE' });
      await refetchSubtypes();
      if (subtype === cs.name) setSubtype('OPERATING_EXPENSE');
      showAlert.toast(t('Custom subtype deleted', 'تم حذف التصنيف الفرعي'), 'success');
    } catch (err) {
      showAlert.error(t('Delete Failed', 'فشل الحذف'), getErrorMessage(err));
    }
  };

  const isEditing = Boolean(initialAccount);

  useEffect(() => {
    if (open) {
      if (initialAccount) {
        setCode(initialAccount.code || '');
        setNameEnglish(initialAccount.nameEnglish || '');
        setNameArabic(initialAccount.nameArabic || '');
        setType(initialAccount.type || 'EXPENSE');
        setSubtype(initialAccount.subtype || 'OPERATING_EXPENSE');
      } else {
        setCode('');
        setNameEnglish('');
        setNameArabic('');
        setType('EXPENSE');
        setSubtype('OPERATING_EXPENSE');
      }
      setErrors({});
    }
  }, [initialAccount, open]);

  const validateField = (field: string, val: string) => {
    const nextErrors = { ...errors };

    if (field === 'code') {
      if (!val.trim()) {
        nextErrors.code = t('Account Code is required', 'رمز الحساب مطلوب');
      } else if (!/^\d{3,8}$/.test(val.trim())) {
        nextErrors.code = t('Must be 3 to 8 numeric digits (e.g. 50600)', 'يجب أن يكون من 3 إلى 8 أرقام (مثال: 50600)');
      } else {
        delete nextErrors.code;
      }
    }

    if (field === 'nameArabic') {
      if (!val.trim()) {
        nextErrors.nameArabic = t('Arabic name is required', 'اسم الحساب بالعربية مطلوب');
      } else if (val.trim().length < 2) {
        nextErrors.nameArabic = t('At least 2 characters required', 'يجب إدخال حرفين على الأقل');
      } else {
        delete nextErrors.nameArabic;
      }
    }

    if (field === 'nameEnglish') {
      if (!val.trim()) {
        nextErrors.nameEnglish = t('English name is required', 'اسم الحساب بالإنجليزية مطلوب');
      } else if (val.trim().length < 2) {
        nextErrors.nameEnglish = t('At least 2 characters required', 'يجب إدخال حرفين على الأقل');
      } else {
        delete nextErrors.nameEnglish;
      }
    }

    setErrors(nextErrors);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};

    if (!isEditing && (!code.trim() || !/^\d{3,8}$/.test(code.trim()))) {
      newErrors.code = t('Valid numeric code (3-8 digits) required', 'رمز الحساب يجب أن يتكون من 3-8 أرقام');
    }
    if (!nameArabic.trim()) {
      newErrors.nameArabic = t('Arabic name is required', 'اسم الحساب بالعربية مطلوب');
    }
    if (!nameEnglish.trim()) {
      newErrors.nameEnglish = t('English name is required', 'اسم الحساب بالإنجليزية مطلوب');
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setSubmitting(true);
    try {
      if (isEditing && initialAccount) {
        await customFetch(`/api/organizations/${orgId}/accounts/${initialAccount.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nameEnglish: nameEnglish.trim(),
            nameArabic: nameArabic.trim(),
            subtype,
          }),
        });
        showAlert.toast(t('Account updated successfully!', 'تم تحديث الحساب بنجاح!'), 'success');
      } else {
        await createMutation.mutateAsync({
          organizationId: orgId,
          data: {
            code: code.trim(),
            nameEnglish: nameEnglish.trim(),
            nameArabic: nameArabic.trim(),
            type: type as any,
            subtype,
          },
        });
        showAlert.toast(t('Account created successfully!', 'تم إضافة الحساب بنجاح!'), 'success');
      }

      await queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey(orgId) });
      onOpenChange(false);
      onSuccess();
    } catch (err: any) {
      console.error(err);
      setErrors({ submit: getErrorMessage(err, t('Failed to save account', 'تعذر حفظ الحساب')) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {/* Wide modal container to avoid vertical scrolling */}
      <SheetContent side={isRtl ? 'left' : 'right'} className="w-full sm:max-w-2xl md:max-w-3xl lg:max-w-4xl p-0 flex flex-col bg-background">
        
        {/* Clean Header with Icon Badge */}
        <SheetHeader className="p-4 px-6 border-b border-border bg-card/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20 shadow-xs">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <SheetTitle className="text-lg font-bold tracking-tight text-foreground">
                  {isEditing ? t('Edit General Ledger Account', 'تعديل حساب دفتر الأستاذ') : t('New Chart of Accounts Entry', 'إضافة حساب جديد بالدليل')}
                </SheetTitle>
              </div>
            </div>
          </div>
        </SheetHeader>

        {/* Scrollable Form Body with Organized 2-Column Grid */}
        <div id="account-form-container" className="flex-1 overflow-y-auto p-5 md:p-6 space-y-4">
          <form id="account-form" onSubmit={handleSubmit} className="space-y-4">
            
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

            {/* Section 1: Code & Classification */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-xs space-y-3.5">
              <span className="text-xs font-bold text-foreground uppercase tracking-wide flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-primary" />
                <span>{t('Account Classification & Code', 'رمز وتصنيف الحساب')}</span>
              </span>

              <div className="grid sm:grid-cols-2 gap-3.5">
                {/* Account Code */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>{t('Account Code', 'رمز الحساب')} <span className="text-destructive">*</span></span>
                    <span className="text-[10px] text-muted-foreground font-normal">{t('Numeric (e.g. 50600)', 'أرقام (مثال: 50600)')}</span>
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => { setCode(e.target.value); validateField('code', e.target.value); }}
                    placeholder="e.g. 50600"
                    disabled={isEditing}
                    className={`h-9 w-full rounded-lg border bg-background px-3 text-xs font-mono font-semibold transition-colors focus:outline-none focus:ring-1 disabled:opacity-60 ${
                      errors.code ? 'border-destructive bg-destructive/5 focus:ring-destructive/30' : 'border-border focus:border-primary focus:ring-primary/20'
                    }`}
                  />
                  {errors.code && (
                    <p className="text-[11px] font-medium text-destructive flex items-center gap-1 mt-0.5">
                      <AlertCircle size={12} />
                      <span>{errors.code}</span>
                    </p>
                  )}
                </div>

                {/* Primary Category */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>{t('Primary Account Category', 'نوع الحساب الرئيسي')} <span className="text-destructive">*</span></span>
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    disabled={isEditing}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 cursor-pointer disabled:opacity-60"
                  >
                    <option value="ASSET">{t('ASSET (1xxxx - الأصول)', 'ASSET (1xxxx - الأصول)')}</option>
                    <option value="LIABILITY">{t('LIABILITY (2xxxx - الخصوم والالتزامات)', 'LIABILITY (2xxxx - الخصوم والالتزامات)')}</option>
                    <option value="EQUITY">{t('EQUITY (3xxxx - حقوق الملكية ورأس المال)', 'EQUITY (3xxxx - حقوق الملكية ورأس المال)')}</option>
                    <option value="REVENUE">{t('REVENUE (4xxxx - الإيرادات والمبيعات)', 'REVENUE (4xxxx - الإيرادات والمبيعات)')}</option>
                    <option value="EXPENSE">{t('EXPENSE (5xxxx - المصروفات التشغيلية)', 'EXPENSE (5xxxx - المصروفات التشغيلية)')}</option>
                  </select>
                </div>
              </div>

              {/* Subtype */}
              <div className="space-y-1.5 pt-1">
                <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                  <span>{t('SOCPA Accounting Subtype', 'التصنيف الفرعي في القوائم المالية')}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingSubtype((v) => !v);
                      setEditingSubtypeId(null);
                      setNewSubtypeName('');
                    }}
                    className="text-[11px] font-bold text-[#027C45] hover:underline cursor-pointer"
                  >
                    {addingSubtype ? t('Cancel', 'إلغاء') : t('+ Add Custom Subtype', '+ إضافة تصنيف فرعي')}
                  </button>
                </label>

                {addingSubtype ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newSubtypeName}
                      onChange={(e) => setNewSubtypeName(e.target.value)}
                      placeholder={t('e.g. Direct Project Costs / Petty Cash', 'مثال: تكاليف مشاريع مباشرة')}
                      className="h-9 flex-1 rounded-lg border border-border bg-background px-3 text-xs font-medium focus:outline-none focus:border-primary"
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={savingSubtype || !newSubtypeName.trim()}
                      onClick={handleSaveCustomSubtype}
                      className="h-9 px-3 rounded-lg bg-[#027C45] hover:bg-[#026437] text-white text-xs font-bold"
                    >
                      {savingSubtype ? t('Saving...', 'جاري الحفظ...') : editingSubtypeId ? t('Update', 'تحديث') : t('Save', 'حفظ')}
                    </Button>
                  </div>
                ) : (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setSubtypeMenuOpen((v) => !v)}
                      className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground flex items-center justify-between gap-2 hover:border-primary/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 cursor-pointer"
                    >
                      <span className="truncate">{selectedSubtypeLabel}</span>
                      <ChevronDown size={14} className={`text-muted-foreground shrink-0 transition-transform ${subtypeMenuOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {subtypeMenuOpen && (
                      <div className="absolute z-50 mt-1.5 w-full rounded-xl border border-border bg-card shadow-xl max-h-64 overflow-y-auto p-1.5 space-y-1">
                        {customSubtypes.length > 0 && (
                          <div className="space-y-0.5 pb-1.5 mb-1 border-b border-border/60">
                            <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                              {t('Custom Subtypes', 'تصنيفات مخصصة')}
                            </p>
                            {customSubtypes.map((cs: any) => (
                              <div
                                key={cs.id}
                                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                                  subtype === cs.name ? 'bg-emerald-50 text-[#027C45] font-bold' : 'hover:bg-muted/70 text-foreground font-medium'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSubtype(cs.name);
                                    setSubtypeMenuOpen(false);
                                  }}
                                  className="flex-1 text-start flex items-center gap-2 truncate cursor-pointer"
                                >
                                  {subtype === cs.name && <Check size={13} className="text-[#027C45] shrink-0" />}
                                  <span className="truncate">{cs.name}</span>
                                </button>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSubtypeMenuOpen(false);
                                      setEditingSubtypeId(cs.id);
                                      setNewSubtypeName(cs.name);
                                      setAddingSubtype(true);
                                    }}
                                    className="p-1 rounded-md text-muted-foreground hover:text-[#027C45] hover:bg-emerald-100/70 cursor-pointer"
                                    title={t('Edit', 'تعديل')}
                                  >
                                    <Pencil size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSubtypeMenuOpen(false);
                                      handleDeleteCustomSubtype(cs);
                                    }}
                                    className="p-1 rounded-md text-muted-foreground hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                    title={t('Delete', 'حذف')}
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                          {t('Standard SOCPA Subtypes', 'التصنيفات القياسية')}
                        </p>
                        {standardSubtypes.map((st) => (
                          <button
                            key={st.value}
                            type="button"
                            onClick={() => {
                              setSubtype(st.value);
                              setSubtypeMenuOpen(false);
                            }}
                            className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-start transition-colors cursor-pointer ${
                              subtype === st.value ? 'bg-emerald-50 text-[#027C45] font-bold' : 'hover:bg-muted/70 text-foreground font-medium'
                            }`}
                          >
                            {subtype === st.value && <Check size={13} className="text-[#027C45] shrink-0" />}
                            <span className="truncate">{st.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Section 2: Bilingual Account Names */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-xs space-y-3.5">
              <span className="text-xs font-bold text-foreground uppercase tracking-wide flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-primary" />
                <span>{t('Bilingual Account Names', 'مسميات الحساب ثنائية اللغة')}</span>
              </span>

              <div className="grid sm:grid-cols-2 gap-3.5">
                {/* Arabic Name */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>{t('Arabic Account Name', 'اسم الحساب (عربي)')} <span className="text-destructive">*</span></span>
                  </label>
                  <input
                    type="text"
                    value={nameArabic}
                    onChange={(e) => { setNameArabic(e.target.value); validateField('nameArabic', e.target.value); }}
                    dir="rtl"
                    placeholder="مثال: مصروفات تسويق وإعلانات"
                    className={`h-9 w-full rounded-lg border bg-background px-3 text-xs font-semibold arabic transition-colors focus:outline-none focus:ring-1 ${
                      errors.nameArabic ? 'border-destructive bg-destructive/5 focus:ring-destructive/30' : 'border-border focus:border-primary focus:ring-primary/20'
                    }`}
                  />
                  {errors.nameArabic && (
                    <p className="text-[11px] font-medium text-destructive flex items-center gap-1 mt-0.5">
                      <AlertCircle size={12} />
                      <span>{errors.nameArabic}</span>
                    </p>
                  )}
                </div>

                {/* English Name */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>{t('English Account Name', 'اسم الحساب (إنجليزي)')} <span className="text-destructive">*</span></span>
                  </label>
                  <input
                    type="text"
                    value={nameEnglish}
                    onChange={(e) => { setNameEnglish(e.target.value); validateField('nameEnglish', e.target.value); }}
                    placeholder="e.g. Marketing & Advertising Expense"
                    className={`h-9 w-full rounded-lg border bg-background px-3 text-xs font-semibold transition-colors focus:outline-none focus:ring-1 ${
                      errors.nameEnglish ? 'border-destructive bg-destructive/5 focus:ring-destructive/30' : 'border-border focus:border-primary focus:ring-primary/20'
                    }`}
                  />
                  {errors.nameEnglish && (
                    <p className="text-[11px] font-medium text-destructive flex items-center gap-1 mt-0.5">
                      <AlertCircle size={12} />
                      <span>{errors.nameEnglish}</span>
                    </p>
                  )}
                </div>
              </div>
            </div>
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
              form="account-form" 
              size="sm"
              className="h-9 px-5 rounded-lg btn-primary shadow-xs text-xs font-semibold cursor-pointer flex-1 sm:flex-initial flex items-center justify-center gap-1.5" 
              disabled={submitting}
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{submitting ? t('Saving...', 'جاري الحفظ...') : (isEditing ? t('Save Changes', 'حفظ التعديلات') : t('Create Account', 'إضافة الحساب'))}</span>
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
