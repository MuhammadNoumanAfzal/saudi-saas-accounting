import { useState, useEffect, useMemo } from 'react';
import { 
  useGetCurrentSession, 
  useGetOrganization, 
  useUpdateOrganization, 
  getGetOrganizationQueryKey, 
  getGetCurrentSessionQueryKey 
} from '@workspace/api-client-react';
import { useTranslation, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { queryClient } from '@/lib/queryClient';
import { 
  Building2, 
  MapPin, 
  Globe2, 
  Save, 
  RefreshCw, 
  Printer, 
  Landmark, 
  Check, 
  ChevronDown,
  ArrowLeft, 
  ArrowRight, 
  Upload, 
  Trash2, 
  CheckCircle2, 
  AlertCircle, 
  ShieldCheck,
  FileText,
  BadgeCheck
} from 'lucide-react';
import type { OrganizationInput } from '@workspace/api-client-react';
import { OrgKpiCards } from '@/components/settings/org-kpi-cards';
import { showAlert } from '@/lib/alerts';
import { FISCAL_YEAR_STARTS, organizationProfileErrors } from '@workspace/platform-core';

export function OrganizationProfile() {
  const { data: session } = useGetCurrentSession();
  const { t, isRtl } = useTranslation();
  
  const fallbackOrgId = session?.organizations?.[0]?.organization?.id || 'org_default';
  const orgId =
    session?.organizations?.find(
      item => item.organization.id === session?.preferences?.currentOrganizationId,
    )?.organization?.id ?? fallbackOrgId;

  // Fast React Query caching for organization profile
  const { data: org, isLoading, refetch } = useGetOrganization(orgId, { 
    query: { 
      enabled: Boolean(orgId) && orgId !== 'org_default', 
      staleTime: 10 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
      queryKey: getGetOrganizationQueryKey(orgId) 
    } 
  });
  
  const update = useUpdateOrganization();

  const userOrg = session?.organizations?.find(
    item => item.organization.id === session?.preferences?.currentOrganizationId,
  )?.organization ?? session?.organizations?.[0]?.organization;

  const activeOrg = org || userOrg;

  const [form, setForm] = useState<Partial<OrganizationInput> & { logoUrl?: string | null; bankName?: string | null; bankAccountName?: string | null; bankIban?: string | null; bankSwift?: string | null }>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [logoPending, setLogoPending] = useState(false);
  const role = session?.organizations?.find(item => item.organization.id === orgId)?.role;
  const canEdit = role === 'owner' || role === 'admin';
  const [saved, setSaved] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  
  // Multi-step form step state (0 to 3)
  const [activeStep, setActiveStep] = useState(0);
  const [fiscalOpen, setFiscalOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);

  useEffect(() => {
    if (activeOrg) {
      setForm({ ...activeOrg });
      setIsDirty(false);
    }
  }, [activeOrg]);

  const set = (key: keyof OrganizationInput | 'logoUrl' | 'bankName' | 'bankAccountName' | 'bankIban' | 'bankSwift', value: any) => {
    setForm(prev => ({ ...prev, [key]: value }));
    setIsDirty(true);
    setErrors(prev => { const next = { ...prev }; delete next[key]; return next; });
  };

  const chooseLogo = async (file?: File) => {
    if (!file || !canEdit) return;
    setLogoPending(true);
    try {
      if (file.size > 2 * 1024 * 1024) {
        throw Error(t('Image must be 2 MB or smaller.', 'يجب أن يكون حجم الصورة 2 ميجابايت أو أقل.'));
      }
      const bitmap = await createImageBitmap(file);
      try {
        const ratio = Math.min(1, 512 / bitmap.width, 512 / bitmap.height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
        canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
        canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const value = canvas.toDataURL('image/webp', 0.85);
        set('logoUrl', value);
      } finally { bitmap.close(); }
    } catch (error) {
      setErrors(prev => ({ ...prev, logoUrl: error instanceof Error ? error.message : 'Could not read logo.' }));
    } finally { setLogoPending(false); }
  };

  const validateStep = (stepIdx: number): Record<string, string> => {
    const stepErrors: Record<string, string> = {};
    const allErrors = organizationProfileErrors(form);
    if (stepIdx === 0) {
      if (!(form.legalNameEnglish ?? '').trim()) {
        stepErrors.legalNameEnglish = t('Legal name (English) is required.', 'الاسم القانوني مطلوب.');
      }
      if (form.commercialRegistrationNumber && !/^\d{10}$/.test(form.commercialRegistrationNumber.trim())) {
        stepErrors.commercialRegistrationNumber = t('CR number must be exactly 10 digits.', 'رقم السجل التجاري يجب أن يكون 10 أرقام.');
      }
      if (form.vatNumber && !/^3\d{13}3$/.test(form.vatNumber.trim())) {
        stepErrors.vatNumber = t('VAT number must be 15 digits starting and ending with 3.', 'الرقم الضريبي يجب أن يكون 15 رقماً يبدأ وينتهي بـ 3.');
      }
      if (allErrors.legalNameEnglish) stepErrors.legalNameEnglish = allErrors.legalNameEnglish;
      if (allErrors.commercialRegistrationNumber) stepErrors.commercialRegistrationNumber = allErrors.commercialRegistrationNumber;
      if (allErrors.vatNumber) stepErrors.vatNumber = allErrors.vatNumber;
    } else if (stepIdx === 1) {
      if (form.buildingNumber && !/^\d{4}$/.test(form.buildingNumber.trim())) {
        stepErrors.buildingNumber = t('Building number must be 4 digits.', 'رقم المبنى يجب أن يكون 4 أرقام.');
      }
      if (form.postalCode && !/^\d{5}$/.test(form.postalCode.trim())) {
        stepErrors.postalCode = t('Postal code must be 5 digits.', 'الرمز البريدي يجب أن يكون 5 أرقام.');
      }
      if (allErrors.buildingNumber) stepErrors.buildingNumber = allErrors.buildingNumber;
      if (allErrors.postalCode) stepErrors.postalCode = allErrors.postalCode;
      if (allErrors.additionalNumber) stepErrors.additionalNumber = allErrors.additionalNumber;
    } else if (stepIdx === 2) {
      if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
        stepErrors.email = t('Enter a valid email address.', 'أدخل بريداً إلكترونياً صحيحاً.');
      }
      if (allErrors.email) stepErrors.email = allErrors.email;
    }
    return stepErrors;
  };

  const handleNextStep = () => {
    const stepErrors = validateStep(activeStep);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(prev => ({ ...prev, ...stepErrors }));
      const firstError = Object.values(stepErrors)[0];
      showAlert.error(t('Check Required Fields', 'تحقق من الحقول'), firstError);
      return;
    }
    setActiveStep(prev => Math.min(3, prev + 1));
  };

  const save = () => {
    if (!canEdit || logoPending) return;
    const fieldErrors = {
      ...organizationProfileErrors(form),
      ...validateStep(0),
      ...validateStep(1),
      ...validateStep(2),
    };
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length) {
      if (fieldErrors.legalNameEnglish || fieldErrors.vatNumber || fieldErrors.commercialRegistrationNumber) {
        setActiveStep(0);
      } else if (fieldErrors.buildingNumber || fieldErrors.postalCode || fieldErrors.additionalNumber) {
        setActiveStep(1);
      } else if (fieldErrors.email) {
        setActiveStep(2);
      }
      const firstError = Object.values(fieldErrors)[0];
      showAlert.error(t('Please Fix Validation Errors', 'يرجى تصحيح الأخطاء'), firstError);
      return;
    }
    const legalNameEnglish = (form.legalNameEnglish ?? activeOrg?.legalNameEnglish ?? '').trim();
    if (!legalNameEnglish) {
      setActiveStep(0);
      showAlert.error(t('Missing Legal Name', 'الاسم القانوني مطلوب'), t('Legal name (English) is required.', 'الاسم القانوني مطلوب.'));
      return;
    }
    if (orgId && orgId !== 'org_default') {
      update.mutate({ 
        organizationId: orgId, 
        data: { ...form, legalNameEnglish } 
      }, {
        onSuccess: (value) => {
          queryClient.setQueryData(getGetOrganizationQueryKey(orgId), value);
          queryClient.invalidateQueries({ queryKey: getGetCurrentSessionQueryKey() });
          setSaved(true);
          setIsDirty(false);
          showAlert.success(
            t('Profile Saved!', 'تم حفظ الملف بنجاح!'),
            t('Your organization details have been updated.', 'تم تحديث بيانات منشأتك بنجاح.')
          );
          window.setTimeout(() => setSaved(false), 3000);
        },
        onError: (error) => {
          const details = (error as { data?: { fieldErrors?: Record<string, string> } }).data?.fieldErrors;
          if (details) setErrors(details);
          showAlert.error(t('Save Failed', 'فشل الحفظ'), t('Could not save organization profile. Please try again.', 'تعذر حفظ بيانات المنشأة. يرجى المحاولة مرة أخرى.'));
        }
      });
    } else {
      showAlert.toast(t('Select an organization before saving.', 'حدد منشأة قبل الحفظ.'), 'error');
    }
  };

  // Steps Definition
  const steps = [
    {
      id: 'business',
      number: 1,
      titleEn: 'Identity & Registration',
      titleAr: 'الهوية والسجل التجاري',
      descEn: 'Official name, CR, VAT, and company branding',
      descAr: 'الاسم الرسمي، السجل، الرقم الضريبي والشعار',
      icon: Building2,
    },
    {
      id: 'address',
      number: 2,
      titleEn: 'National Address',
      titleAr: 'العنوان الوطني',
      descEn: 'ZATCA-compliant Saudi location parameters',
      descAr: 'بيانات العنوان المعتمدة لفوترة هيئة الزكاة',
      icon: MapPin,
    },
    {
      id: 'contact',
      number: 3,
      titleEn: 'Digital Contact',
      titleAr: 'الاتصال والتواصل',
      descEn: 'Phone, official email, and online presence',
      descAr: 'الهاتف، البريد الإلكتروني والموقع الإلكتروني',
      icon: Globe2,
    },
    {
      id: 'fiscal',
      number: 4,
      titleEn: 'Fiscal & Tax Setup',
      titleAr: 'الإعدادات المالية والضريبية',
      descEn: 'Currency, fiscal year start, and language controls',
      descAr: 'العملة، بداية السنة المالية، واللغات',
      icon: Landmark,
    },
  ];

  // Calculate overall profile completeness
  const completeness = useMemo(() => {
    const keyFields = [
      Boolean(form.legalNameEnglish),
      Boolean(form.commercialRegistrationNumber),
      Boolean(form.vatNumber),
      Boolean(form.city),
      Boolean(form.district),
      Boolean(form.streetName),
      Boolean(form.buildingNumber),
      Boolean(form.postalCode),
      Boolean(form.phone),
      Boolean(form.email),
      Boolean(form.logoUrl),
      Boolean(form.fiscalYearStart),
    ];
    const filledCount = keyFields.filter(Boolean).length;
    return Math.round((filledCount / keyFields.length) * 100);
  }, [form]);

  // Step-based completion check
  const stepStatus = useMemo(() => {
    const step1Done = Boolean(
      form.legalNameEnglish?.trim() &&
      form.vatNumber?.trim() &&
      form.commercialRegistrationNumber?.trim()
    );
    const step2Done = Boolean(
      form.city?.trim() &&
      form.buildingNumber?.trim() &&
      form.postalCode?.trim()
    );
    const step3Done = Boolean(form.phone?.trim() && form.email?.trim());
    const step4Done = Boolean(
      saved ||
      (activeOrg?.commercialRegistrationNumber && activeOrg?.vatNumber && form.fiscalYearStart)
    );
    return [step1Done, step2Done, step3Done, step4Done];
  }, [form, activeOrg, saved]);

  return (
    <div className="max-w-7xl mx-auto space-y-6 fade-up pb-16 print:p-0 print:m-0 print:space-y-0">
      {/* 1. Minimal Clean Header + Contextual Save Button */}
      <div className="print:hidden px-1 flex items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
          {t('Organization Profile', 'ملف المنشأة')}
        </h1>
        {isDirty && canEdit && (
          <Button
            type="button"
            onClick={save}
            disabled={update.isPending || logoPending}
            className="h-9 px-5 rounded-xl btn-primary shadow-sm hover:shadow-md transition-all text-xs font-bold cursor-pointer flex items-center gap-1.5"
          >
            {update.isPending ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>{t('Saving...', 'جاري الحفظ...')}</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>{t('Save Changes', 'حفظ التغييرات')}</span>
              </>
            )}
          </Button>
        )}
      </div>

      {/* 2. Clean Compact Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 print:hidden">
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {t('Organization', 'المنشأة')}
          </div>
          <div className="mt-1 text-sm font-bold text-foreground truncate">
            {form.legalNameEnglish || activeOrg?.legalNameEnglish || t('Not set', 'غير محدد')}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {t('VAT Number', 'الرقم الضريبي')}
          </div>
          <div className="mt-1 text-sm font-bold text-emerald-700 dark:text-emerald-400 truncate">
            {form.vatNumber || activeOrg?.vatNumber || t('Not set', 'غير محدد')}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {t('City', 'المدينة')}
          </div>
          <div className="mt-1 text-sm font-bold text-foreground truncate">
            {form.city || activeOrg?.city || t('Not set', 'غير محدد')}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {t('Currency', 'العملة')}
          </div>
          <div className="mt-1 text-sm font-bold text-primary">
            {form.currency || activeOrg?.currency || 'SAR'}
          </div>
        </div>
      </div>

      {/* 3. Multi-Form Stepper & Progress Bar Card */}
      <div className="p-3.5 sm:p-5 rounded-2xl bg-card border border-border shadow-xs space-y-4 sm:space-y-5">
        {/* Progress Bar Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <span className="text-xs font-bold text-foreground">
              {t(`Step ${activeStep + 1} of 4:`, `الخطوة ${activeStep + 1} من 4:`)}{' '}
              <span className="text-primary font-semibold">
                {t(steps[activeStep].titleEn, steps[activeStep].titleAr)}
              </span>
            </span>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {t(steps[activeStep].descEn, steps[activeStep].descAr)}
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <span className="text-[11px] font-bold text-muted-foreground font-mono shrink-0">
              {completeness}% {t('Completed', 'مكتمل')}
            </span>
            <div className="flex-1 sm:flex-none sm:w-28 bg-muted rounded-full h-2 overflow-hidden border border-border/40">
              <div 
                className="bg-primary h-2 rounded-full transition-all duration-500 ease-out" 
                style={{ width: `${completeness}%` }} 
              />
            </div>
          </div>
        </div>

        {/* Stepper Steps Interactive Navigation */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-2.5 pt-1 sm:pt-2">
          {steps.map((st, idx) => {
            const Icon = st.icon;
            const isActive = activeStep === idx;
            const isDone = stepStatus[idx];

            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setActiveStep(idx)}
                className={cn(
                  'flex items-center gap-2 sm:gap-3 p-2.5 sm:p-3 rounded-xl border text-left rtl:text-right transition-all cursor-pointer select-none relative overflow-hidden',
                  isActive
                    ? 'bg-primary/10 border-primary shadow-xs ring-1 ring-primary/30'
                    : 'bg-background hover:bg-muted/40 border-border text-muted-foreground'
                )}
              >
                <div
                  className={cn(
                    'w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : isDone
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                      : 'bg-muted text-muted-foreground'
                  )}
                >
                  {isDone && !isActive ? <Check size={14} /> : <Icon size={15} />}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {t(`Step ${idx + 1}`, `خطوة ${idx + 1}`)}
                    </span>
                    {isDone && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    )}
                  </div>
                  <p
                    className={cn(
                      'text-[11px] sm:text-xs font-bold truncate mt-0.5',
                      isActive ? 'text-primary' : 'text-foreground'
                    )}
                  >
                    {t(st.titleEn, st.titleAr)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Multi-Step Form Body */}
      <fieldset disabled={!canEdit || update.isPending} className="border-0 p-0 m-0 min-w-0">
        {/* STEP 1: IDENTITY & REGISTRATION + LOGO */}
        {activeStep === 0 && (
          <div className="space-y-6 fade-up">
            {/* Logo Upload Card */}
            <div className="p-5 rounded-2xl bg-card border border-border shadow-xs">
              <div className="flex items-center gap-2.5 mb-3.5">
                <div className="p-2 rounded-lg bg-primary/10 text-primary">
                  <Upload size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-foreground">
                    {t('Company Logo', 'شعار المنشأة')}
                  </h2>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-xl bg-muted/30 border border-border/80">
                <div className="w-24 h-24 rounded-2xl bg-card border-2 border-dashed border-border flex items-center justify-center overflow-hidden shrink-0 shadow-xs relative group">
                  {form.logoUrl ? (
                    <img 
                      src={form.logoUrl} 
                      alt="Organization logo" 
                      className="w-full h-full object-contain p-2" 
                    />
                  ) : (
                    <div className="text-center p-2 text-muted-foreground/50 flex flex-col items-center">
                      <Building2 className="w-8 h-8 mb-1" />
                      <span className="text-[9px] font-semibold">{t('No logo', 'لا يوجد شعار')}</span>
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-2 text-center sm:text-left rtl:sm:text-right">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <label className="cursor-pointer">
                      <span className="h-8.5 px-3.5 rounded-lg btn-primary text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs hover:shadow-sm transition-all">
                        <Upload size={13} />
                        <span>{t('Upload New Logo', 'رفع شعار جديد')}</span>
                      </span>
                      <input 
                        id="organization-logo" 
                        type="file" 
                        accept="image/png,image/jpeg,image/webp" 
                        disabled={!canEdit || logoPending}
                        className="hidden"
                        onChange={event => { 
                          void chooseLogo(event.target.files?.[0]); 
                          event.target.value = ''; 
                        }} 
                      />
                    </label>

                    {form.logoUrl && (
                      <Button 
                        type="button" 
                        variant="outline" 
                        size="sm"
                        disabled={!canEdit || logoPending} 
                        onClick={() => set('logoUrl', null)}
                        className="h-8.5 px-3 rounded-lg text-xs font-semibold text-destructive hover:bg-destructive/10 border-destructive/30 flex items-center gap-1.5"
                      >
                        <Trash2 size={13} />
                        <span>{t('Remove Logo', 'إزالة الشعار')}</span>
                      </Button>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {t('Accepts PNG, JPG or WebP (max 2MB, recommended 512x512 square transparent PNG).', 'يقبل صور PNG أو JPG أو WebP (أقصى حجم 2MB، يفضل 512x512 بخلفية شفافة).')}
                  </p>
                  {errors.logoUrl && (
                    <p role="alert" className="text-xs text-destructive font-semibold flex items-center gap-1">
                      <AlertCircle size={13} />
                      <span>{errors.logoUrl}</span>
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Registration Fields Card */}
            <div className="p-4 sm:p-6 rounded-2xl bg-card border border-border shadow-xs space-y-5">
              <div className="flex items-center gap-2.5 border-b border-border/80 pb-3.5">
                <div className="p-2 bg-primary/10 rounded-xl text-primary">
                  <Building2 size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-foreground">
                    {t('Business Registration & Identity', 'بيانات السجل التجاري والهوية الرسمية')}
                  </h2>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-foreground">
                    {t('Legal name (English)', 'الاسم القانوني (إنجليزي)')} <span className="text-destructive">*</span>
                  </span>
                  <input 
                    aria-invalid={Boolean(errors.legalNameEnglish)}
                    maxLength={500}
                    className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                    value={form.legalNameEnglish || ''} 
                    onChange={e => set('legalNameEnglish', e.target.value)}
                    placeholder="e.g. Al-Falak Modern Trading & Technology Co."
                  />
                  {errors.legalNameEnglish && <span role="alert" className="mt-1 block text-xs text-destructive font-medium">{errors.legalNameEnglish}</span>}
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-foreground">
                    {t('Legal name (Arabic)', 'الاسم القانوني (عربي)')}
                  </span>
                  <input 
                    aria-invalid={Boolean(errors.legalNameArabic)}
                    maxLength={500}
                    dir="rtl"
                    className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                    value={form.legalNameArabic || ''} 
                    onChange={e => set('legalNameArabic', e.target.value)}
                    placeholder="مثال: شركة الفلك للتجارة والتقنية"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-foreground">
                    {t('Trading name (English)', 'الاسم التجاري (إنجليزي)')}
                  </span>
                  <input 
                    maxLength={500}
                    className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                    value={form.tradingNameEnglish || ''} 
                    onChange={e => set('tradingNameEnglish', e.target.value)}
                    placeholder="e.g. Al-Falak Tech"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-foreground">
                    {t('Trading name (Arabic)', 'الاسم التجاري (عربي)')}
                  </span>
                  <input 
                    maxLength={500}
                    dir="rtl"
                    className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                    value={form.tradingNameArabic || ''} 
                    onChange={e => set('tradingNameArabic', e.target.value)}
                    placeholder="مثال: الفلك تك"
                  />
                </label>

                <label className="block">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-foreground">
                      {t('Commercial Registration (CR)', 'السجل التجاري')}
                    </span>
                    <span className="text-[10px] text-muted-foreground font-mono">10 digits</span>
                  </div>
                  <input 
                    aria-invalid={Boolean(errors.commercialRegistrationNumber)}
                    maxLength={10}
                    inputMode="numeric"
                    className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-mono font-bold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                    value={form.commercialRegistrationNumber || ''} 
                    onChange={e => set('commercialRegistrationNumber', e.target.value)}
                    placeholder="1010XXXXXX"
                  />
                  {errors.commercialRegistrationNumber && <span role="alert" className="mt-1 block text-xs text-destructive font-medium">{errors.commercialRegistrationNumber}</span>}
                </label>

                <label className="block">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 mb-1.5">
                    <span className="text-xs font-bold text-foreground">
                      {t('VAT Number (ZATCA)', 'الرقم الضريبي (هيئة الزكاة والضريبة)')}
                    </span>
                    <span className="text-[10px] text-muted-foreground font-mono">15 digits (starts/ends with 3)</span>
                  </div>
                  <input 
                    aria-invalid={Boolean(errors.vatNumber)}
                    maxLength={15}
                    inputMode="numeric"
                    className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                    value={form.vatNumber || ''} 
                    onChange={e => set('vatNumber', e.target.value)}
                    placeholder="3XXXXXXXXXXXX03"
                  />
                  {errors.vatNumber && <span role="alert" className="mt-1 block text-xs text-destructive font-medium">{errors.vatNumber}</span>}
                </label>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: NATIONAL ADDRESS & LOCATION */}
        {activeStep === 1 && (
          <div className="p-4 sm:p-6 rounded-2xl bg-card border border-border shadow-xs space-y-5 fade-up">
            <div className="flex items-center gap-2.5 border-b border-border/80 pb-3.5">
              <div className="p-2 bg-primary/10 rounded-xl text-primary">
                <MapPin size={16} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  {t('National Address', 'العنوان الوطني')}
                </h2>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-foreground">
                  {t('City', 'المدينة')}
                </span>
                <input 
                  maxLength={100}
                  className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                  value={form.city || ''} 
                  onChange={e => set('city', e.target.value)}
                  placeholder="e.g. Riyadh (الرياض)"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-foreground">
                  {t('District', 'الحي')}
                </span>
                <input 
                  maxLength={100}
                  className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                  value={form.district || ''} 
                  onChange={e => set('district', e.target.value)}
                  placeholder="e.g. Al Olaya (العليا)"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-foreground">
                  {t('Street Name', 'اسم الشارع')}
                </span>
                <input 
                  maxLength={200}
                  className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                  value={form.streetName || ''} 
                  onChange={e => set('streetName', e.target.value)}
                  placeholder="e.g. King Fahd Road (طريق الملك فهد)"
                />
              </label>

              <label className="block">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-foreground">
                    {t('Building Number', 'رقم المبنى')}
                  </span>
                  <span className="text-[10px] text-muted-foreground font-mono">4 digits</span>
                </div>
                <input 
                  maxLength={4}
                  inputMode="numeric"
                  className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-mono font-bold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                  value={form.buildingNumber || ''} 
                  onChange={e => set('buildingNumber', e.target.value)}
                  placeholder="3245"
                />
                {errors.buildingNumber && <span role="alert" className="mt-1 block text-xs text-destructive font-medium">{errors.buildingNumber}</span>}
              </label>

              <label className="block">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-foreground">
                    {t('Additional Number', 'الرقم الإضافي')}
                  </span>
                  <span className="text-[10px] text-muted-foreground font-mono">4 digits</span>
                </div>
                <input 
                  maxLength={4}
                  inputMode="numeric"
                  className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-mono font-bold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                  value={form.additionalNumber || ''} 
                  onChange={e => set('additionalNumber', e.target.value)}
                  placeholder="7120"
                />
                {errors.additionalNumber && <span role="alert" className="mt-1 block text-xs text-destructive font-medium">{errors.additionalNumber}</span>}
              </label>

              <label className="block">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-foreground">
                    {t('Postal Code', 'الرمز البريدي')}
                  </span>
                  <span className="text-[10px] text-muted-foreground font-mono">5 digits</span>
                </div>
                <input 
                  maxLength={5}
                  inputMode="numeric"
                  className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-mono font-bold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                  value={form.postalCode || ''} 
                  onChange={e => set('postalCode', e.target.value)}
                  placeholder="12214"
                />
                {errors.postalCode && <span role="alert" className="mt-1 block text-xs text-destructive font-medium">{errors.postalCode}</span>}
              </label>
            </div>
          </div>
        )}

        {/* STEP 3: CONTACT & DIGITAL COMMUNICATION */}
        {activeStep === 2 && (
          <div className="p-4 sm:p-6 rounded-2xl bg-card border border-border shadow-xs space-y-5 fade-up">
            <div className="flex items-center gap-2.5 border-b border-border/80 pb-3.5">
              <div className="p-2 bg-primary/10 rounded-xl text-primary">
                <Globe2 size={16} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  {t('Contact Details', 'بيانات التواصل')}
                </h2>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-foreground">
                  {t('Phone / Landline', 'الهاتف / الهاتف الثابت')}
                </span>
                <input 
                  maxLength={30}
                  className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-mono font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                  value={form.phone || ''} 
                  onChange={e => set('phone', e.target.value)}
                  placeholder="+966 11 482 9100"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-foreground">
                  {t('Official Email', 'البريد الإلكتروني الرسمي')}
                </span>
                <input 
                  type="email"
                  maxLength={100}
                  className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-mono font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                  value={form.email || ''} 
                  onChange={e => set('email', e.target.value)}
                  placeholder="billing@alfalaktech.com.sa"
                />
              </label>

              <label className="block md:col-span-2">
                <span className="mb-1.5 block text-xs font-bold text-foreground">
                  {t('Website URL', 'الموقع الإلكتروني')}
                </span>
                <input 
                  maxLength={200}
                  className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-mono font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                  value={form.website || ''} 
                  onChange={e => set('website', e.target.value)}
                  placeholder="https://www.alfalaktech.com.sa"
                />
              </label>
            </div>
          </div>
        )}

        {/* STEP 4: FINANCIAL & TAX ACCOUNTING PARAMETERS */}
        {activeStep === 3 && (
          <div className="p-4 sm:p-6 rounded-2xl bg-card border border-border shadow-xs space-y-5 fade-up">
            <div className="flex items-center gap-2.5 border-b border-border/80 pb-3.5">
              <div className="p-2 bg-primary/10 rounded-xl text-primary">
                <Landmark size={16} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  {t('Financial & Tax Setup', 'الإعدادات المالية والضريبية')}
                </h2>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="block">
                <span className="mb-1.5 block text-xs font-bold text-foreground">
                  {t('Fiscal Year Start', 'بداية السنة المالية')}
                </span>
                <Popover open={fiscalOpen} onOpenChange={setFiscalOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      disabled={!canEdit || update.isPending}
                      className="h-10 w-full rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground cursor-pointer hover:border-[#027C45]/50 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary shadow-xs flex items-center justify-between gap-2 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                    >
                      <span className="truncate text-start">
                        {(() => {
                          const currentVal = form.fiscalYearStart || '01-01';
                          const idx = FISCAL_YEAR_STARTS.indexOf(currentVal);
                          if (idx === -1) return currentVal;
                          return t(
                            new Intl.DateTimeFormat('en', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, idx, 1))),
                            new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, idx, 1))),
                          );
                        })()}
                      </span>
                      <ChevronDown className={cn('w-4 h-4 text-muted-foreground shrink-0 transition-transform', fiscalOpen && 'rotate-180')} />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    sideOffset={6}
                    collisionPadding={12}
                    className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] p-1.5 rounded-xl border border-border bg-card shadow-xl max-h-60 overflow-y-auto z-50"
                  >
                    <div className="space-y-0.5">
                      {FISCAL_YEAR_STARTS.map((value, month) => {
                        const isSelected = (form.fiscalYearStart || '01-01') === value;
                        const label = t(
                          new Intl.DateTimeFormat('en', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, month, 1))),
                          new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, month, 1))),
                        );
                        return (
                          <button
                            key={value}
                            type="button"
                            onClick={() => {
                              set('fiscalYearStart', value);
                              setFiscalOpen(false);
                            }}
                            className={cn(
                              'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-start text-xs font-medium transition-colors cursor-pointer',
                              isSelected ? 'bg-[#027C45]/10 text-[#027C45] font-semibold' : 'text-foreground hover:bg-muted',
                            )}
                          >
                            <span className="truncate">{label}</span>
                            {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-[#027C45]" />}
                          </button>
                        );
                      })}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              <div className="block">
                <span className="mb-1.5 block text-xs font-bold text-foreground">
                  {t('Default System Language', 'لغة النظام المفضلة')}
                </span>
                <Popover open={langOpen} onOpenChange={setLangOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      disabled={!canEdit || update.isPending}
                      className="h-10 w-full rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground cursor-pointer hover:border-[#027C45]/50 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary shadow-xs flex items-center justify-between gap-2 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                    >
                      <span className="truncate text-start">
                        {(form.defaultLanguage || 'en') === 'ar' ? 'العربية (Arabic)' : 'English (الإنجليزية)'}
                      </span>
                      <ChevronDown className={cn('w-4 h-4 text-muted-foreground shrink-0 transition-transform', langOpen && 'rotate-180')} />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    sideOffset={6}
                    collisionPadding={12}
                    className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] p-1.5 rounded-xl border border-border bg-card shadow-xl z-50"
                  >
                    <div className="space-y-0.5">
                      {[
                        { value: 'en', label: 'English (الإنجليزية)' },
                        { value: 'ar', label: 'العربية (Arabic)' },
                      ].map((opt) => {
                        const isSelected = (form.defaultLanguage || 'en') === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              set('defaultLanguage', opt.value);
                              setLangOpen(false);
                            }}
                            className={cn(
                              'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-start text-xs font-medium transition-colors cursor-pointer',
                              isSelected ? 'bg-[#027C45]/10 text-[#027C45] font-semibold' : 'text-foreground hover:bg-muted',
                            )}
                          >
                            <span className="truncate">{opt.label}</span>
                            {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-[#027C45]" />}
                          </button>
                        );
                      })}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {/* Saudi ZATCA Auto-Configured Standards (Read-Only Summary) */}
            <div className="mt-5 rounded-xl border border-emerald-500/20 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 sm:p-4">
              <div className="flex items-center gap-2 mb-3">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-xs font-bold text-foreground">
                  {t('Saudi ZATCA System Standards (Auto-Configured)', 'معايير هيئة الزكاة المعتمدة (مُعدّة تلقائياً)')}
                </span>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                <div className="rounded-lg bg-background/80 border border-border/60 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {t('Base Currency', 'العملة الأساسية')}
                  </div>
                  <div className="mt-1 text-xs font-bold text-foreground">SAR — Saudi Riyal</div>
                </div>
                <div className="rounded-lg bg-background/80 border border-border/60 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {t('Invoice Language', 'لغة الفاتورة')}
                  </div>
                  <div className="mt-1 text-xs font-bold text-foreground">
                    {t('Bilingual (AR / EN)', 'ثنائية اللغة')}
                  </div>
                </div>
                <div className="rounded-lg bg-background/80 border border-border/60 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {t('Number Format', 'تنسيق الأرقام')}
                  </div>
                  <div className="mt-1 text-xs font-bold text-foreground">1,234,567.89</div>
                </div>
                <div className="rounded-lg bg-background/80 border border-border/60 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {t('Timezone', 'المنطقة الزمنية')}
                  </div>
                  <div className="mt-1 text-xs font-bold text-foreground">Asia/Riyadh (GMT+3)</div>
                </div>
              </div>
            </div>

            {/* Bank / IBAN Details for Invoices */}
            <div className="pt-4 border-t border-border/80 space-y-3.5">
              <div>
                <h3 className="text-xs font-bold text-foreground">
                  {t('Bank / IBAN Details (for Invoices)', 'تفاصيل الحساب البنكي / الآيبان (للفواتير)')}
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {t(
                    'Optional. Displayed on sales invoices and PDFs whenever "Show Bank / IBAN Details" is enabled.',
                    'اختياري. يظهر على فواتير المبيعات وملفات PDF عند تفعيل خيار "إظهار تفاصيل الحساب البنكي".'
                  )}
                </p>
              </div>
              <div className="grid gap-3.5 md:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-foreground">
                    {t('Bank Name', 'اسم البنك')}
                  </span>
                  <input
                    maxLength={120}
                    className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                    value={form.bankName || ''}
                    onChange={(e) => set('bankName', e.target.value)}
                    placeholder={t('e.g. Al Rajhi Bank / SNB', 'مثال: مصرف الراجحي / البنك الأهلي')}
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-foreground">
                    {t('Beneficiary / Account Holder Name', 'اسم المستفيد / صاحب الحساب')}
                  </span>
                  <input
                    maxLength={160}
                    className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                    value={form.bankAccountName || ''}
                    onChange={(e) => set('bankAccountName', e.target.value)}
                    placeholder={form.legalNameEnglish || t('Company Legal Name', 'الاسم القانوني للمنشأة')}
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-foreground">
                    {t('IBAN Number', 'رقم الآيبان (IBAN)')}
                  </span>
                  <input
                    maxLength={64}
                    className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-mono font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                    value={form.bankIban || ''}
                    onChange={(e) => set('bankIban', e.target.value)}
                    placeholder="SA00 0000 0000 0000 0000 0000"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-foreground">
                    {t('SWIFT / BIC Code (Optional)', 'رمز السويفت (اختياري)')}
                  </span>
                  <input
                    maxLength={32}
                    className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-mono font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                    value={form.bankSwift || ''}
                    onChange={(e) => set('bankSwift', e.target.value)}
                    placeholder="RJHISARI"
                  />
                </label>
              </div>
            </div>
          </div>
        )}
      </fieldset>

      {/* 5. Stepper Navigation Bottom Controls */}
      <div className="p-3.5 sm:p-4 sm:px-5 rounded-2xl bg-card border border-border shadow-xs flex items-center justify-between gap-2 sm:gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={activeStep === 0}
          onClick={() => setActiveStep(prev => Math.max(0, prev - 1))}
          className="h-9 px-3 sm:px-4 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          {isRtl ? <ArrowRight size={15} /> : <ArrowLeft size={15} />}
          <span>{t('Previous Step', 'الخطوة السابقة')}</span>
        </Button>

        <div className="flex items-center gap-2 min-w-0">
          {activeStep < 3 ? (
            <Button
              type="button"
              size="sm"
              onClick={handleNextStep}
              className="h-9 px-3.5 sm:px-5 rounded-xl btn-primary text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-xs whitespace-nowrap"
            >
              <span>{t('Next Step', 'الخطوة التالية')}</span>
              {isRtl ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={save}
              disabled={update.isPending || !canEdit || logoPending}
              className="h-9 px-3.5 sm:px-6 rounded-xl btn-primary text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-xs whitespace-nowrap"
            >
              {update.isPending ? (
                <RefreshCw size={14} className="animate-spin shrink-0" />
              ) : (
                <CheckCircle2 size={15} className="shrink-0" />
              )}
              <span className="truncate">{t('Complete & Save Profile', 'اعتماد وحفظ الملف بالكامل')}</span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
