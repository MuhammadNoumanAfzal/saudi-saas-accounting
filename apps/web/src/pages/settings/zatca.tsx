import { useEffect, useMemo, useState } from 'react';
import { Link } from 'wouter';
import { Button, useTranslation, cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { customFetch, getGetCurrentSessionQueryKey, useGetCurrentSession } from '@workspace/api-client-react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Zap,
} from 'lucide-react';

type EnvMode = 'sandbox' | 'simulation' | 'production';
type ZatcaSubmission = {
  id: string;
  invoiceId?: string | null;
  environment: string;
  submissionType: string;
  status: string;
  zatcaStatus?: string | null;
  submittedAt: string;
  httpStatus?: string | null;
  errorMessage?: string | null;
  responsePayload?: any;
  uuid?: string | null;
};
type ZatcaStatus = {
  configured?: boolean;
  hasCsr?: boolean;
  hasEncryptionKey?: boolean;
  envMode?: EnvMode;
  csidActive?: boolean;
  complianceCsidActive?: boolean;
  productionCsidActive?: boolean;
  complianceTestPassed?: boolean;
  latestComplianceTestStatus?: string | null;
  productionReady?: boolean;
  credentials?: Array<{
    id: string;
    environment: EnvMode;
    credentialType: 'compliance' | 'production';
    status: string;
    vatNumber?: string | null;
    companyName?: string | null;
    requestId?: string | null;
    issuedAt?: string | null;
    lastUsedAt?: string | null;
  }>;
  endpoints?: Record<string, string>;
};

export function ZatcaSettings() {
  const { t } = useTranslation();
  const { data: session } = useGetCurrentSession({
    query: {
      queryKey: getGetCurrentSessionQueryKey(),
      staleTime: 10 * 60 * 1000,
    },
  });

  const orgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';
  const org =
    session?.organizations?.find((item) => item.organization.id === orgId)?.organization ||
    session?.organizations?.[0]?.organization;

  const [envMode, setEnvMode] = useState<EnvMode>('production');
  const [vatNumber, setVatNumber] = useState(org?.vatNumber || '');
  const [companyName, setCompanyName] = useState(org?.legalNameEnglish || org?.legalNameArabic || '');
  const [otpCode, setOtpCode] = useState('');
  const [status, setStatus] = useState<ZatcaStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [productionLoading, setProductionLoading] = useState(false);
  const [complianceRequestId, setComplianceRequestId] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [testing, setTesting] = useState(false);
  const [submissions, setSubmissions] = useState<ZatcaSubmission[]>([]);
  const [submissionSearch, setSubmissionSearch] = useState('');
  const [submissionStatus, setSubmissionStatus] = useState('');
  const [statusPickerOpen, setStatusPickerOpen] = useState(false);

  const normalizedVatNumber = vatNumber.trim();
  const complianceCredential = useMemo(
    () =>
      status?.credentials?.find(
        (c) => c.environment === envMode && c.credentialType === 'compliance' && c.status === 'ACTIVE',
      ),
    [envMode, status?.credentials],
  );
  const productionCredential = useMemo(
    () =>
      status?.credentials?.find(
        (c) => c.environment === envMode && c.credentialType === 'production' && c.status === 'ACTIVE',
      ),
    [envMode, status?.credentials],
  );
  const credentialMatchesVat =
    !normalizedVatNumber ||
    [complianceCredential, productionCredential].some((c) => c?.vatNumber === normalizedVatNumber);
  const complianceDone = Boolean(credentialMatchesVat && complianceCredential);
  const productionDone = Boolean(credentialMatchesVat && productionCredential);
  const productionRequestId = complianceCredential?.requestId || complianceRequestId;

  useEffect(() => {
    if (org?.vatNumber) setVatNumber(org.vatNumber);
    if (org?.legalNameEnglish || org?.legalNameArabic) {
      setCompanyName(org.legalNameEnglish || org.legalNameArabic || '');
    }
  }, [org]);

  const loadStatus = async (mode: EnvMode = envMode) => {
    if (!orgId) return;
    try {
      const data = await customFetch<ZatcaStatus>(`/api/organizations/${orgId}/zatca/status?envMode=${mode}`, {
        responseType: 'json',
      });
      setStatus(data);
      const logParams = new URLSearchParams({ limit: '20', envMode: mode });
      if (submissionSearch.trim()) logParams.set('search', submissionSearch.trim());
      if (submissionStatus) logParams.set('status', submissionStatus);
      const logs = await customFetch<{ submissions: ZatcaSubmission[] }>(
        `/api/organizations/${orgId}/zatca/submissions?${logParams.toString()}`,
        { responseType: 'json' },
      );
      setSubmissions(logs?.submissions || []);
      if (data?.credentials?.length) {
        const cur = data.credentials.find((c) => c.environment === mode && c.credentialType === 'compliance');
        setComplianceRequestId(cur?.requestId || '');
      } else {
        setComplianceRequestId('');
      }
    } catch (error) {
      showAlert.error(t('Could not load ZATCA status', 'تعذر تحميل حالة الزكاة'), getErrorMessage(error));
    }
  };

  useEffect(() => {
    void loadStatus(envMode);
  }, [orgId]);

  const handleEnvChange = (mode: EnvMode) => {
    setEnvMode(mode);
    void loadStatus(mode);
  };

  const handleOnboard = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(otpCode.trim())) {
      showAlert.warning(
        t('Invalid OTP', 'رمز تحقق غير صحيح'),
        t('Enter the 6-digit OTP from the ZATCA Fatoora portal.', 'أدخل رمز OTP المكون من 6 أرقام من بوابة فاتورة.'),
      );
      return;
    }
    if (!orgId) return;
    setLoading(true);
    try {
      const data = await customFetch<any>(`/api/organizations/${orgId}/zatca/onboard`, {
        method: 'POST',
        responseType: 'json',
        body: JSON.stringify({ otpCode: otpCode.trim(), vatNumber, companyName, envMode }),
      });
      setComplianceRequestId(data?.certificate?.requestId || '');
      showAlert.success(
        t('Step 1 Complete!', 'اكتملت الخطوة 1 بنجاح!'),
        t('Compliance CSID issued and stored securely. Now activate Production CSID below.', 'تم إصدار شهادة الامتثال وحفظها بأمان. قم الآن بتفعيل شهادة الإنتاج أدناه.'),
      );
      await loadStatus(envMode);
    } catch (error) {
      showAlert.error(t('ZATCA onboarding failed', 'فشل ربط الزكاة'), getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const handleProductionCsid = async () => {
    if (!orgId) return;
    setProductionLoading(true);
    try {
      await customFetch<any>(`/api/organizations/${orgId}/zatca/production-csid`, {
        method: 'POST',
        responseType: 'json',
        body: JSON.stringify({ envMode, complianceRequestId: productionRequestId }),
      });
      showAlert.success(
        t('ZATCA Connected!', 'تم الربط مع هيئة الزكاة بنجاح!'),
        t('Your workspace is now ready to clear and report e-invoices directly with ZATCA.', 'منشأتك جاهزة الآن لإصدار واعتماد الفواتير الإلكترونية مباشرة مع هيئة الزكاة.'),
      );
      await loadStatus(envMode);
    } catch (error) {
      showAlert.error(t('Activation failed', 'فشل التفعيل'), getErrorMessage(error));
    } finally {
      setProductionLoading(false);
    }
  };

  const handleRunComplianceTest = async () => {
    if (!orgId) return;
    setTesting(true);
    try {
      await customFetch<any>(`/api/organizations/${orgId}/zatca/compliance-test`, {
        method: 'POST',
        responseType: 'json',
        body: JSON.stringify({ envMode }),
      });
      showAlert.success(
        t('Compliance Test Passed!', 'نجح اختبار الامتثال!'),
        t('Signed UBL 2.1 XML invoice was accepted by ZATCA.', 'تم قبول الفاتورة الموقعة بنجاح من بوابة الزكاة.'),
      );
      await loadStatus(envMode);
    } catch (error) {
      showAlert.error(t('Compliance test failed', 'فشل اختبار الامتثال'), getErrorMessage(error));
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 fade-up pb-16">
      {/* 1. Clean Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 px-1">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
            {t('ZATCA E-Invoicing', 'الفوترة الإلكترونية (ZATCA)')}
          </h1>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border whitespace-nowrap ${
              productionDone
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20'
            }`}
          >
            <ShieldCheck size={13} />
            {productionDone ? t('Connected', 'متصل ومفعل') : t('Setup Required', 'يتطلب الإعداد')}
          </span>
        </div>

        <Link
          href="/settings/zatca/bulk"
          className="h-9 px-4 rounded-xl border border-border bg-card hover:border-primary/40 text-xs font-bold text-foreground inline-flex items-center justify-center gap-1.5 shadow-xs transition cursor-pointer w-full sm:w-auto"
        >
          <Zap size={14} className="text-primary" />
          <span>{t('Bulk Submissions', 'الإرسال الجماعي')}</span>
        </Link>
      </div>

      {/* 2. Clean 4-Card Status Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-xl border border-border bg-card p-3.5 sm:p-4 shadow-xs min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground truncate">
            {t('Connection Status', 'حالة الربط')}
          </div>
          <div className={`mt-1.5 text-sm font-extrabold ${productionDone ? 'text-emerald-600' : 'text-amber-600'}`}>
            {productionDone ? t('Active & Ready', 'نشط وجاهز') : t('Not Connected', 'غير متصل')}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3.5 sm:p-4 shadow-xs min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground truncate">
            {t('Environment', 'البيئة')}
          </div>
          <div className="mt-1.5 text-sm font-extrabold text-foreground capitalize">{envMode}</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3.5 sm:p-4 shadow-xs min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground truncate">
            {t('VAT Number', 'الرقم الضريبي')}
          </div>
          <div className="mt-1.5 text-sm font-extrabold text-primary truncate">
            {vatNumber || t('Not set', 'غير محدد')}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3.5 sm:p-4 shadow-xs min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground truncate">
            {t('Submissions Logged', 'الفواتير المرسلة')}
          </div>
          <div className="mt-1.5 text-sm font-extrabold text-foreground">{submissions.length}</div>
        </div>
      </div>

      {status && (!status.hasCsr || !status.hasEncryptionKey) && (
        <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-800 flex items-center gap-3">
          <AlertCircle size={17} className="text-amber-600 shrink-0" />
          <span>
            {t(
              'Server ZATCA encryption configuration is pending. Contact your administrator.',
              'إعدادات التشفير للخادم قيد التجهيز. يرجى التواصل مع الدعم الفني.',
            )}
          </span>
        </div>
      )}

      {/* 3. Guided 2-Step Onboarding Card */}
      <div className="rounded-2xl bg-card border border-border shadow-xs p-4 sm:p-6 space-y-5 sm:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 border-b border-border pb-4">
          <h2 className="text-sm sm:text-base font-extrabold text-foreground flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-primary shrink-0" />
            <span>{t('Fatoora Portal Connection', 'الربط مع بوابة فاتورة')}</span>
          </h2>

          {/* Environment Switcher */}
          <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 bg-muted/70 p-1 rounded-xl border border-border/60 shrink-0 w-full sm:w-auto">
            {(['production', 'simulation', 'sandbox'] as EnvMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => handleEnvChange(mode)}
                className={`px-2 sm:px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer capitalize text-center ${
                  envMode === mode
                    ? 'bg-card text-primary shadow-xs border border-border/50'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic Environment & Setup Instruction Banner */}
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 sm:p-4 text-xs space-y-1.5">
          <div className="font-bold text-foreground flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              {envMode === 'production'
                ? t('Production Mode (Live ZATCA Tax Reporting)', 'وضع الإنتاج (الربط الفعلي مع هيئة الزكاة)')
                : envMode === 'simulation'
                ? t('Simulation Mode (ZATCA Pre-Production Testing)', 'وضع المحاكاة (بيئة اختبار ما قبل الإنتاج)')
                : t('Sandbox Mode (Developer Test Environment)', 'وضع التجربة (بيئة المطورين للاختبار)')}
            </span>
          </div>
          <p className="text-muted-foreground leading-relaxed pl-0 sm:pl-6">
            {envMode === 'production'
              ? t(
                  '1. Sign in to the official ZATCA Fatoora Portal (fatoora.zatca.gov.sa) → 2. Click "Onboard New Solution Unit / Device" to generate a 6-digit OTP → 3. Enter the OTP below and click Connect, then click Activate E-Invoicing.',
                  '1. سجّل الدخول إلى بوابة فاتورة (fatoora.zatca.gov.sa) ← 2. اختر "ربط وحدة حلول جديدة" لإنشاء رمز OTP من 6 أرقام ← 3. أدخل الرمز أدناه واضغط ربط، ثم تفعيل الفوترة.',
                )
              : envMode === 'simulation'
              ? t(
                  'Test real ZATCA Phase 2 clearance using your company VAT without affecting live tax filings. Generate a Simulation OTP from the ZATCA Fatoora Simulation Portal and enter it below.',
                  'اختبر الربط الفعلي للمرحلة الثانية باستخدام الرقم الضريبي لمنشأتك دون التأثير على الإقرارات الفعلية عبر رمز OTP من بوابة المحاكاة.',
                )
              : t(
                  'Public ZATCA developer sandbox for quick connectivity tests. Use the public test OTP 123345 in Step 1 to issue a test certificate.',
                  'بيئة تجريبية للمطورين للتحقق السريع من الربط. استخدم رمز الاختبار 123345 في الخطوة 1.',
                )}
          </p>
        </div>

        {/* Step 1: Fatoora OTP */}
        <form onSubmit={handleOnboard} className="space-y-4">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center ${
                complianceDone ? 'bg-emerald-600 text-white' : 'bg-primary text-white'
              }`}
            >
              {complianceDone ? '✓' : '1'}
            </span>
            <h3 className="text-sm font-bold text-foreground">
              {t('Step 1: Verify with Fatoora 6-Digit OTP', 'الخطوة 1: التحقق برمز OTP من بوابة فاتورة')}
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pl-0 sm:pl-8">
            <label className="block">
              <span className="text-xs font-semibold text-muted-foreground mb-1.5 block">
                {t('VAT Number (15 digits)', 'الرقم الضريبي')}
              </span>
              <input
                type="text"
                required
                value={vatNumber}
                onChange={(e) => setVatNumber(e.target.value)}
                maxLength={15}
                className="w-full h-10 px-3.5 rounded-xl border border-border bg-background text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                placeholder="300123456700003"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-muted-foreground mb-1.5 block">
                {t('Legal Company Name', 'اسم المنشأة القانوني')}
              </span>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl border border-border bg-background text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                placeholder="Company Legal Name"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-muted-foreground mb-1.5 block">
                {t('Fatoora OTP (6 digits)', 'رمز فاتورة OTP')}
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  maxLength={6}
                  className="h-10 px-3 rounded-xl border border-border bg-background text-sm font-extrabold tracking-widest text-center w-28 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  placeholder="000000"
                />
                <Button
                  type="submit"
                  disabled={loading || complianceDone}
                  className="h-10 px-4 rounded-xl btn-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 flex-1 justify-center"
                >
                  {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                  <span>{complianceDone ? t('Verified ✓', 'تم التحقق ✓') : t('Connect', 'ربط')}</span>
                </Button>
              </div>
            </label>
          </div>
        </form>

        {/* Step 2: Activate Production CSID */}
        <div className="pt-5 border-t border-border/60 space-y-4">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center ${
                productionDone
                  ? 'bg-emerald-600 text-white'
                  : complianceDone
                  ? 'bg-primary text-white'
                  : 'bg-muted text-muted-foreground'
              }`}
            >
              {productionDone ? '✓' : '2'}
            </span>
            <h3 className="text-sm font-bold text-foreground">
              {t('Step 2: Activate Live E-Invoicing Certificate', 'الخطوة 2: تفعيل شهادة الفوترة المباشرة')}
            </h3>
          </div>

          <div className="pl-0 sm:pl-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-xs text-muted-foreground">
              {productionDone
                ? t(
                    'Your Production CSID is active and encrypted. You can submit B2B & B2C invoices directly to ZATCA.',
                    'شهادة الإنتاج مفعلة ومشفرة. يمكنك الآن إرسال الفواتير مباشرة إلى هيئة الزكاة.',
                  )
                : t(
                    'After verifying your OTP in Step 1, click Activate to issue your permanent ZATCA signing certificate.',
                    'بعد التحقق من رمز OTP في الخطوة 1، اضغط تفعيل لإصدار شهادة التوقيع الدائمة.',
                  )}
            </p>
            <Button
              type="button"
              onClick={handleProductionCsid}
              disabled={productionLoading || !complianceDone || productionDone}
              className="h-10 px-5 rounded-xl btn-primary text-xs font-bold flex items-center justify-center gap-2 shrink-0 w-full sm:w-auto cursor-pointer disabled:opacity-50"
            >
              {productionLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>
                {productionDone
                  ? t('Certificate Active ✓', 'الشهادة مفعلة ✓')
                  : t('Activate E-Invoicing', 'تفعيل الفوترة')}
              </span>
            </Button>
          </div>
        </div>

        {/* Collapsible Advanced Compliance Self-Test */}
        <div className="pt-4 border-t border-border/60">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-foreground cursor-pointer"
          >
            {showAdvanced ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            <span>{t('Advanced: Run Compliance Self-Test', 'خيارات متقدمة: اختبار الامتثال')}</span>
          </button>

          {showAdvanced && (
            <div className="mt-4 p-4 rounded-xl bg-muted/40 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                {t(
                  'Automatically generates a signed test UBL 2.1 XML invoice and submits it to ZATCA to verify connectivity.',
                  'يقوم بتوليد فاتورة XML موقعة تجريبية وإرسالها لهيئة الزكاة للتحقق من الربط.',
                )}
              </p>
              <Button
                type="button"
                variant="outline"
                disabled={testing || !complianceDone}
                onClick={handleRunComplianceTest}
                className="h-9 px-4 rounded-xl text-xs font-bold shrink-0 cursor-pointer flex items-center gap-1.5"
              >
                {testing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5 text-primary" />}
                <span>{testing ? t('Testing...', 'جاري الاختبار...') : t('Run Compliance Test', 'تشغيل الاختبار')}</span>
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* 4. Clean Recent Submissions Table */}
      <div className="rounded-2xl bg-card border border-border shadow-xs p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-extrabold text-foreground">
            {t('Recent ZATCA Submissions', 'آخر الفواتير المرسلة للزكاة')}
          </h2>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
            <input
              value={submissionSearch}
              onChange={(e) => setSubmissionSearch(e.target.value)}
              placeholder={t('Search UUID or status...', 'بحث...')}
              className="h-9 rounded-xl border border-border bg-background px-3 text-xs w-full sm:w-48 focus:outline-none focus:border-primary"
            />
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Popover open={statusPickerOpen} onOpenChange={setStatusPickerOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="h-9 flex-1 sm:flex-none sm:w-36 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground cursor-pointer hover:border-primary/50 flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="truncate text-start">
                      {submissionStatus || t('All statuses', 'كل الحالات')}
                    </span>
                    <ChevronDown
                      size={14}
                      className={cn(
                        'text-muted-foreground shrink-0 transition-transform duration-150',
                        statusPickerOpen && 'rotate-180',
                      )}
                    />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  sideOffset={6}
                  collisionPadding={12}
                  className="w-[var(--radix-popover-trigger-width)] min-w-[160px] max-w-[calc(100vw-2rem)] p-1.5 rounded-xl border border-border bg-card shadow-xl z-50"
                >
                  <div className="space-y-0.5">
                    {[
                      { value: '', label: t('All statuses', 'كل الحالات') },
                      { value: 'ACCEPTED', label: 'ACCEPTED' },
                      { value: 'REJECTED', label: 'REJECTED' },
                      { value: 'FAILED', label: 'FAILED' },
                    ].map((opt) => {
                      const isSelected = submissionStatus === opt.value;
                      return (
                        <button
                          key={opt.value || 'all'}
                          type="button"
                          onClick={() => {
                            setSubmissionStatus(opt.value);
                            setStatusPickerOpen(false);
                          }}
                          className={cn(
                            'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-start text-xs font-medium transition-colors cursor-pointer',
                            isSelected ? 'bg-[#027C45]/10 text-[#027C45] font-semibold' : 'text-foreground hover:bg-muted',
                          )}
                        >
                          <span className="truncate">{opt.label}</span>
                          {isSelected && <Check size={14} className="shrink-0 text-[#027C45]" />}
                        </button>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loadStatus(envMode)}
                className="h-9 px-3.5 rounded-xl text-xs font-bold cursor-pointer shrink-0"
              >
                {t('Filter', 'تصفية')}
              </Button>
            </div>
          </div>
        </div>

        <div className="-mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto">
          <table className="w-full min-w-[540px] text-xs">
            <thead>
              <tr className="border-b border-border text-left text-[11px] uppercase text-muted-foreground whitespace-nowrap">
                <th className="py-2.5 pr-3">{t('Type', 'النوع')}</th>
                <th className="py-2.5 pr-3">{t('Status', 'الحالة')}</th>
                <th className="py-2.5 pr-3">{t('Gateway', 'البوابة')}</th>
                <th className="py-2.5 pr-3">{t('HTTP', 'الرمز')}</th>
                <th className="py-2.5">{t('Time', 'الوقت')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {submissions.length ? (
                submissions.map((item) => (
                  <tr key={item.id} className="whitespace-nowrap">
                    <td className="py-3 pr-3 font-semibold text-foreground">{item.submissionType}</td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          item.status === 'ACCEPTED' || item.status === 'ACCEPTED_WITH_WARNINGS'
                            ? 'bg-emerald-500/10 text-emerald-700'
                            : 'bg-red-500/10 text-red-700'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-muted-foreground">{item.zatcaStatus || item.errorMessage || '—'}</td>
                    <td className="py-3 pr-3 font-semibold">{item.httpStatus || '—'}</td>
                    <td className="py-3 text-muted-foreground">
                      {item.submittedAt ? new Date(item.submittedAt).toLocaleString() : '—'}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-muted-foreground">
                    {t('No submissions yet.', 'لا توجد فواتير مرسلة بعد.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
