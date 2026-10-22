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
import { queryClient } from '@/lib/queryClient';
import { 
  Building2, 
  MapPin, 
  Globe2, 
  Save, 
  Sparkles, 
  RefreshCw, 
  Printer, 
  Landmark, 
  Check, 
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

  const [form, setForm] = useState<Partial<OrganizationInput> & { logoUrl?: string | null }>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [logoPending, setLogoPending] = useState(false);
  const role = session?.organizations?.find(item => item.organization.id === orgId)?.role;
  const canEdit = role === 'owner' || role === 'admin';
  const [saved, setSaved] = useState(false);
  
  // Multi-step form step state (0 to 3)
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    if (activeOrg) setForm({ ...activeOrg });
  }, [activeOrg]);

  const set = (key: keyof OrganizationInput | 'logoUrl', value: any) => {
    setForm(prev => ({ ...prev, [key]: value }));
    setErrors(prev => { const next = { ...prev }; delete next[key]; return next; });
  };

  const chooseLogo = async (file?: File) => {
    if (!file || !canEdit) return;
    setLogoPending(true);
    try {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
        throw Error(t('Choose a PNG, JPG or WebP image up to 2 MB.', 'اختر صورة بصيغة PNG أو JPG أو WebP بحجم أقصاه 2 ميجابايت.'));
      }
      const bitmap = await createImageBitmap(file);
      try {
        if (bitmap.width * bitmap.height > 16_000_000) {
          throw Error(t('Image dimensions are too large.', 'أبعاد الصورة كبيرة جداً.'));
        }
        const ratio = Math.min(1, 512 / bitmap.width, 512 / bitmap.height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
        canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
        canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const value = canvas.toDataURL('image/png');
        if (value.length > 273_100) {
          throw Error(t('Logo is too detailed. Choose a simpler or smaller image.', 'الشعار يحتوي على تفاصيل دقيقة جداً. يرجى اختيار صورة أصغر.'));
        }
        set('logoUrl', value);
      } finally { bitmap.close(); }
    } catch (error) {
      setErrors(prev => ({ ...prev, logoUrl: error instanceof Error ? error.message : 'Could not read logo.' }));
    } finally { setLogoPending(false); }
  };

  const save = () => {
    if (!canEdit || logoPending) return;
    const fieldErrors = organizationProfileErrors(form);
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length) {
      // Find which step contains the first error and switch to it
      if (fieldErrors.legalNameEnglish || fieldErrors.vatNumber || fieldErrors.commercialRegistrationNumber) {
        setActiveStep(0);
      } else if (fieldErrors.buildingNumber || fieldErrors.postalCode || fieldErrors.additionalNumber) {
        setActiveStep(1);
      }
      showAlert.toast(t('Please review required fields before saving.', 'يرجى مراجعة الحقول الإلزامية قبل الحفظ.'), 'error');
      return;
    }
    const legalNameEnglish = (form.legalNameEnglish ?? activeOrg?.legalNameEnglish ?? '').trim();
    if (!legalNameEnglish) {
      setActiveStep(0);
      showAlert.toast(t('Legal name is required.', 'الاسم القانوني مطلوب.'), 'error');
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
          showAlert.toast(t('Organization profile saved successfully!', 'تم حفظ بيانات المنشأة بنجاح!'), 'success');
          window.setTimeout(() => setSaved(false), 3000);
        },
        onError: (error) => {
          const details = (error as { data?: { fieldErrors?: Record<string, string> } }).data?.fieldErrors;
          if (details) setErrors(details);
          showAlert.toast(t('Error saving organization profile.', 'حدث خطأ أثناء حفظ بيانات المنشأة.'), 'error');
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
    return [
      Boolean(form.legalNameEnglish && form.vatNumber && form.commercialRegistrationNumber),
      Boolean(form.city && form.buildingNumber && form.postalCode),
      Boolean(form.phone || form.email),
      Boolean(form.fiscalYearStart),
    ];
  }, [form]);

  return (
    <div className="max-w-7xl mx-auto space-y-6 fade-up pb-16 print:p-0 print:m-0 print:space-y-0">
      {/* 1. Executive Header & Action Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden p-5 rounded-2xl bg-gradient-to-r from-card via-card to-primary/5 border border-border shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-extrabold uppercase tracking-wider border border-primary/20">
              <Sparkles className="w-3 h-3 text-amber-500" />
              <span>{t('Legal Entity Profile', 'هوية الكيان القانوني')}</span>
            </span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-foreground">
            {t('Organization Profile', 'ملف المنشأة')}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t('Manage the official legal identity, VAT tax parameters, and national address of your Saudi enterprise.', 'إدارة الهوية القانونية والتجارية، البيانات الضريبية والعنوان الوطني لمنشأتك.')}
          </p>
        </div>

        {/* Uniform Single-Line Action Toolbar */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 shrink-0">
          <Button
            type="button"
            onClick={() => refetch()}
            variant="outline"
            size="sm"
            className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-muted text-foreground transition-all duration-200 text-xs font-semibold cursor-pointer shrink-0 shadow-xs flex items-center gap-1.5"
            title={t('Refresh Data', 'تحديث')}
          >
            <RefreshCw className={cn('w-3.5 h-3.5 text-muted-foreground', isLoading && 'animate-spin text-primary')} />
            <span className="text-xs">{t('Refresh', 'تحديث')}</span>
          </Button>

          <Button
            type="button"
            onClick={() => window.print()}
            variant="outline"
            size="sm"
            className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-muted text-foreground transition-all duration-200 text-xs font-semibold cursor-pointer shrink-0 shadow-xs flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-xs">{t('Print Profile', 'طباعة الهوية')}</span>
          </Button>

          <Button 
            type="button"
            onClick={save} 
            disabled={update.isPending || !canEdit || logoPending}
            className="h-9 px-4.5 rounded-xl btn-primary shadow-xs hover:shadow-md transition-all duration-200 text-xs font-bold cursor-pointer shrink-0 flex items-center gap-1.5"
          >
            {update.isPending ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>{t('Saving...', 'جاري الحفظ...')}</span>
              </>
            ) : saved ? (
              <>
                <Check className="w-4 h-4 text-emerald-300" />
                <span>{t('Saved', 'تم الحفظ')}</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>{t('Save Changes', 'حفظ التغييرات')}</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* 2. Top Summary KPI Cards Component */}
      <OrgKpiCards
        legalName={form.legalNameEnglish || activeOrg?.legalNameEnglish || ''}
        vatNumber={form.vatNumber || activeOrg?.vatNumber || ''}
        city={form.city || activeOrg?.city || ''}
        currency={form.currency || activeOrg?.currency || 'SAR'}
        isLoading={isLoading && !activeOrg}
      />

      {/* 3. Multi-Form Stepper & Progress Bar Card */}
      <div className="p-5 rounded-2xl bg-card border border-border shadow-xs space-y-5">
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

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="text-[11px] font-bold text-muted-foreground font-mono">
              {completeness}% {t('Completed', 'مكتمل')}
            </span>
            <div className="w-28 bg-muted rounded-full h-2 overflow-hidden border border-border/40">
              <div 
                className="bg-primary h-2 rounded-full transition-all duration-500 ease-out" 
                style={{ width: `${completeness}%` }} 
              />
            </div>
          </div>
        </div>

        {/* Stepper Steps Interactive Navigation */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 pt-2">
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
                  'flex items-center gap-3 p-3 rounded-xl border text-left rtl:text-right transition-all cursor-pointer select-none relative overflow-hidden',
                  isActive
                    ? 'bg-primary/10 border-primary shadow-xs ring-1 ring-primary/30'
                    : 'bg-background hover:bg-muted/40 border-border text-muted-foreground'
                )}
              >
                <div
                  className={cn(
                    'w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold transition-colors',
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
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {t(`Step ${idx + 1}`, `خطوة ${idx + 1}`)}
                    </span>
                    {isDone && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    )}
                  </div>
                  <p
                    className={cn(
                      'text-xs font-bold truncate mt-0.5',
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
                    {t('Official Company Logo & Branding', 'شعار المنشأة والعلامة التجارية')}
                  </h2>
                  <p className="text-[11px] text-muted-foreground">
                    {t('Printed on electronic tax invoices and PDF financial vouchers.', 'يظهر في الفواتير الضريبية الإلكترونية والسندات المالية المصدرة.')}
                  </p>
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
            <div className="p-6 rounded-2xl bg-card border border-border shadow-xs space-y-5">
              <div className="flex items-center gap-2.5 border-b border-border/80 pb-3.5">
                <div className="p-2 bg-primary/10 rounded-xl text-primary">
                  <Building2 size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-foreground">
                    {t('Business Registration & Identity', 'بيانات السجل التجاري والهوية الرسمية')}
                  </h2>
                  <p className="text-[11px] text-muted-foreground">
                    {t('Official ZATCA tax invoice & commercial registration attributes.', 'بيانات الفوترة والتسجيل الرسمي لدى الجهات الحكومية.')}
                  </p>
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
                  <div className="flex items-center justify-between mb-1.5">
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
          <div className="p-6 rounded-2xl bg-card border border-border shadow-xs space-y-5 fade-up">
            <div className="flex items-center gap-2.5 border-b border-border/80 pb-3.5">
              <div className="p-2 bg-primary/10 rounded-xl text-primary">
                <MapPin size={16} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  {t('Saudi National Address & Location', 'العنوان الوطني والموقع الجغرافي')}
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  {t('Mandatory address attributes required for ZATCA Phase-2 cryptographic clearance.', 'حقول العنوان الوطني الإلزامية المطلوبة لاعتماد الفاتورة الإلكترونية لدى هيئة الزكاة.')}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/20 text-xs text-foreground flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
              <span>
                {t(
                  'Building number, street name, district, city, and postal code will be embedded in QR codes generated for B2C and B2B invoices.',
                  'يتم تضمين رقم المبنى واسم الشارع والحي والمدينة والرمز البريدي في الختم المشفر ورمز QR للفواتير الضريبية.'
                )}
              </span>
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
          <div className="p-6 rounded-2xl bg-card border border-border shadow-xs space-y-5 fade-up">
            <div className="flex items-center gap-2.5 border-b border-border/80 pb-3.5">
              <div className="p-2 bg-primary/10 rounded-xl text-primary">
                <Globe2 size={16} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  {t('Contact & Digital Communication', 'بيانات التواصل والاتصال الرقمي')}
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  {t('Direct channels displayed to clients on quotes, invoices, and payment receipts.', 'قنوات التواصل المباشرة المطبوعة على عروض الأسعار والفواتير وسندات القبض.')}
                </p>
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
          <div className="p-6 rounded-2xl bg-card border border-border shadow-xs space-y-5 fade-up">
            <div className="flex items-center gap-2.5 border-b border-border/80 pb-3.5">
              <div className="p-2 bg-primary/10 rounded-xl text-primary">
                <Landmark size={16} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  {t('Financial & Tax Accounting Parameters', 'الإعدادات المالية والضريبية')}
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  {t('Fiscal year cycles, invoice bilingual layout, and SAR currency controls.', 'إعدادات السنة المالية، الفاتورة الضريبية ثنائية اللغة والعملة المحاسبية.')}
                </p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-foreground">
                    {t('Base Currency', 'العملة الأساسية')}
                  </span>
                  <span className="text-[10px] text-muted-foreground">{t('Locked by System', 'محمي نظامياً')}</span>
                </div>
                <select 
                  disabled 
                  title="Base-currency changes are not supported." 
                  className="h-9.5 w-full rounded-xl border border-border bg-muted/60 px-3 text-xs font-bold text-foreground cursor-not-allowed shadow-xs" 
                  value={form.currency || 'SAR'}
                >
                  <option value="SAR">SAR — Saudi Riyal (الريال السعودي)</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-foreground">
                  {t('Fiscal Year Start', 'بداية السنة المالية')}
                </span>
                <select 
                  className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary shadow-xs" 
                  value={form.fiscalYearStart || '01-01'} 
                  onChange={e => set('fiscalYearStart', e.target.value)}
                >
                  {form.fiscalYearStart && !FISCAL_YEAR_STARTS.includes(form.fiscalYearStart) &&
                    <option value={form.fiscalYearStart} disabled>{form.fiscalYearStart}</option>}
                  {FISCAL_YEAR_STARTS.map((value, month) => (
                    <option key={value} value={value}>
                      {t(
                        new Intl.DateTimeFormat('en', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, month, 1))),
                        new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, month, 1))),
                      )}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-foreground">
                    {t('Invoice Document Language', 'لغة الفاتورة الضريبية')}
                  </span>
                  <span className="text-[10px] text-muted-foreground">{t('ZATCA Compliant', 'معتمد زكاة')}</span>
                </div>
                <select 
                  disabled 
                  title="The document engine currently uses bilingual output." 
                  className="h-9.5 w-full rounded-xl border border-border bg-muted/60 px-3 text-xs font-bold text-foreground cursor-not-allowed shadow-xs" 
                  value={form.invoiceLanguage || 'bilingual'}
                >
                  <option value="bilingual">{t('Bilingual Arabic/English (ثنائية اللغة)', 'ثنائية اللغة (عربي/إنجليزي)')}</option>
                  <option value="en">English Only</option>
                  <option value="ar">العربية فقط</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-foreground">
                  {t('Number Format System', 'تنسيق الأرقام')}
                </span>
                <select 
                  disabled 
                  title="Organization-wide number-format switching is not supported." 
                  className="h-9.5 w-full rounded-xl border border-border bg-muted/60 px-3 text-xs font-bold text-foreground cursor-not-allowed shadow-xs" 
                  value={form.numberFormat || 'western'}
                >
                  <option value="western">Western Standard (1,234,567.89)</option>
                  <option value="arabic">Eastern Arabic (١٬٢٣٤٬٥٦٧٫٨٩)</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-foreground">
                  {t('Default System Language', 'لغة النظام المفضلة')}
                </span>
                <select 
                  className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary shadow-xs" 
                  value={form.defaultLanguage || 'en'} 
                  onChange={e => set('defaultLanguage', e.target.value)}
                >
                  <option value="en">English (الإنجليزية)</option>
                  <option value="ar">العربية (Arabic)</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-foreground">
                  {t('Enterprise Timezone', 'المنطقة الزمنية')}
                </span>
                <select 
                  disabled 
                  title="Accounting workers use Asia/Riyadh." 
                  className="h-9.5 w-full rounded-xl border border-border bg-muted/60 px-3 text-xs font-bold text-foreground cursor-not-allowed shadow-xs" 
                  value={form.timezone || 'Asia/Riyadh'}
                >
                  <option value="Asia/Riyadh">Asia/Riyadh (GMT+3 - مكة المكرمة)</option>
                </select>
              </label>
            </div>
          </div>
        )}
      </fieldset>

      {/* 5. Stepper Navigation Bottom Controls */}
      <div className="p-4 px-5 rounded-2xl bg-card border border-border shadow-xs flex items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={activeStep === 0}
          onClick={() => setActiveStep(prev => Math.max(0, prev - 1))}
          className="h-9 px-4 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5"
        >
          {isRtl ? <ArrowRight size={15} /> : <ArrowLeft size={15} />}
          <span>{t('Previous Step', 'الخطوة السابقة')}</span>
        </Button>

        <div className="flex items-center gap-2">
          {activeStep < 3 ? (
            <Button
              type="button"
              size="sm"
              onClick={() => setActiveStep(prev => Math.min(3, prev + 1))}
              className="h-9 px-5 rounded-xl btn-primary text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-xs"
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
              className="h-9 px-6 rounded-xl btn-primary text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-xs"
            >
              {update.isPending ? (
                <RefreshCw size={14} className="animate-spin" />
              ) : (
                <CheckCircle2 size={15} />
              )}
              <span>{t('Complete & Save Profile', 'اعتماد وحفظ الملف بالكامل')}</span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
