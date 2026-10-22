import { useEffect, useMemo, useState } from 'react';
import { Button, useTranslation } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { customFetch, getGetCurrentSessionQueryKey, useGetCurrentSession } from '@workspace/api-client-react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileCheck,
  KeyRound,
  Lock,
  RefreshCw,
  Server,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { ZatcaKpiCards } from '@/components/settings/zatca-kpi-cards';
import {Link} from 'wouter';

type EnvMode = 'sandbox' | 'simulation' | 'production';
type ZatcaSubmission={id:string;invoiceId?:string|null;environment:string;submissionType:string;status:string;zatcaStatus?:string|null;submittedAt:string;httpStatus?:string|null;errorMessage?:string|null;responsePayload?:any;uuid?:string|null};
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

type TestResult = {
  status: 'idle' | 'testing' | 'success' | 'error';
  message?: string;
};

export function ZatcaSettings() {
  const { t } = useTranslation();
  const { data: session, refetch: refetchSession } = useGetCurrentSession({
    query: {
      queryKey: getGetCurrentSessionQueryKey(),
      staleTime: 10 * 60 * 1000,
    },
  });

  const orgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';
  const org = session?.organizations?.find((item) => item.organization.id === orgId)?.organization || session?.organizations?.[0]?.organization;

  const [envMode, setEnvMode] = useState<EnvMode>('simulation');
  const [vatNumber, setVatNumber] = useState(org?.vatNumber || '');
  const [companyName, setCompanyName] = useState(org?.legalNameEnglish || org?.legalNameArabic || '');
  const [otpCode, setOtpCode] = useState('');
  const [status, setStatus] = useState<ZatcaStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [productionLoading, setProductionLoading] = useState(false);
  const [complianceRequestId, setComplianceRequestId] = useState('');
  const [invoiceHash, setInvoiceHash] = useState('');
  const [invoiceUuid, setInvoiceUuid] = useState('');
  const [signedInvoiceBase64, setSignedInvoiceBase64] = useState('');
  const [testResult, setTestResult] = useState<TestResult>({ status: 'idle' });
  const [submissions, setSubmissions] = useState<ZatcaSubmission[]>([]);
  const [submissionSearch, setSubmissionSearch] = useState('');
  const [submissionStatus, setSubmissionStatus] = useState('');

  const normalizedVatNumber = vatNumber.trim();
  const complianceCredential = useMemo(
    () => status?.credentials?.find((credential) => credential.environment === envMode && credential.credentialType === 'compliance' && credential.status === 'ACTIVE'),
    [envMode, status?.credentials],
  );
  const productionCredential = useMemo(
    () => status?.credentials?.find((credential) => credential.environment === envMode && credential.credentialType === 'production' && credential.status === 'ACTIVE'),
    [envMode, status?.credentials],
  );
  const credentialMatchesVat = !normalizedVatNumber || [complianceCredential, productionCredential].some((credential) => credential?.vatNumber === normalizedVatNumber);
  const csidActive = Boolean(credentialMatchesVat && status?.csidActive);
  const productionCsidActive = Boolean(credentialMatchesVat && status?.productionCsidActive);
  const complianceTestPassed = Boolean(credentialMatchesVat && (status?.complianceTestPassed || testResult.status === 'success'));
  const productionReady = Boolean(credentialMatchesVat && status?.productionReady);
  const productionRequestId = complianceCredential?.requestId || complianceRequestId;

  useEffect(() => {
    if (org?.vatNumber) setVatNumber(org.vatNumber);
    if (org?.legalNameEnglish || org?.legalNameArabic) setCompanyName(org.legalNameEnglish || org.legalNameArabic || '');
  }, [org]);

  const loadStatus = async (mode: EnvMode = envMode) => {
    if (!orgId) return;
    setStatusLoading(true);
    try {
      const data = await customFetch<ZatcaStatus>(`/api/organizations/${orgId}/zatca/status?envMode=${mode}`, { responseType: 'json' });
      setStatus(data);
      if (data?.envMode) setEnvMode(data.envMode);
      const logParams = new URLSearchParams({ limit: '25',envMode:mode });
      if (submissionSearch.trim()) logParams.set('search', submissionSearch.trim());
      if (submissionStatus) logParams.set('status', submissionStatus);
      const logs = await customFetch<{ submissions: ZatcaSubmission[] }>(`/api/organizations/${orgId}/zatca/submissions?${logParams.toString()}`, { responseType: 'json' });
      setSubmissions(logs?.submissions || []);
      if (data?.credentials?.length) {
        const currentCompliance = data.credentials.find((credential) => credential.environment === mode && credential.credentialType === 'compliance');
        setComplianceRequestId(currentCompliance?.requestId || '');
      }
    } catch (error) {
      showAlert.error(t('Could not load ZATCA status', 'تعذر تحميل حالة الزكاة'), getErrorMessage(error));
    } finally {
      setStatusLoading(false);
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
      showAlert.warning(t('Invalid OTP', 'رمز تحقق غير صحيح'), t('Enter the 6-digit OTP from the ZATCA Fatoora portal.', 'أدخل رمز OTP المكون من 6 أرقام من بوابة فاتورة.'));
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
      showAlert.success(t('Compliance CSID issued', 'تم إصدار شهادة الامتثال'), data?.message || t('ZATCA compliance credential was stored securely.', 'تم حفظ بيانات الامتثال بشكل آمن.'));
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
      const data = await customFetch<any>(`/api/organizations/${orgId}/zatca/production-csid`, {
        method: 'POST',
        responseType: 'json',
        body: JSON.stringify({ envMode, complianceRequestId: productionRequestId }),
      });
      showAlert.success(t('Production CSID issued', 'تم إصدار شهادة الإنتاج'), data?.message || t('ZATCA production credential was stored securely.', 'تم حفظ بيانات الإنتاج بشكل آمن.'));
      await loadStatus(envMode);
    } catch (error) {
      showAlert.error(t('Production CSID failed', 'فشل إصدار شهادة الإنتاج'), getErrorMessage(error));
    } finally {
      setProductionLoading(false);
    }
  };

  const handleRunComplianceTest = async () => {
    if (!orgId) return;
    const manualPayload = invoiceHash.trim() && invoiceUuid.trim() && signedInvoiceBase64.trim()
      ? { invoiceHash: invoiceHash.trim(), uuid: invoiceUuid.trim(), invoice: signedInvoiceBase64.trim() }
      : {};

    setTestResult({ status: 'testing' });
    try {
      const data = await customFetch<any>(`/api/organizations/${orgId}/zatca/compliance-test`, {
        method: 'POST',
        responseType: 'json',
        body: JSON.stringify({ envMode, ...manualPayload }),
      });
      setTestResult({ status: 'success', message: `${data?.status || 'ACCEPTED'} - ${data?.zatcaStatus || 'Submitted to ZATCA'}` });
      showAlert.success(t('Compliance test submitted', 'تم إرسال اختبار الامتثال'), t('ZATCA returned a successful response.', 'رجعت بوابة الزكاة برد ناجح.'));
      await loadStatus(envMode);
    } catch (error) {
      const message = getErrorMessage(error);
      setTestResult({ status: 'error', message });
      showAlert.error(t('Compliance test failed', 'فشل اختبار الامتثال'), message);
    }
  };

  const handleExportZatcaConfig = () => {
    const configData = JSON.stringify(
      {
        organization: companyName,
        vatNumber,
        environment: envMode,
        configured: status?.configured,
        complianceCsidActive: status?.complianceCsidActive,
        productionCsidActive: status?.productionCsidActive,
        endpoints: status?.endpoints,
        timestamp: new Date().toISOString(),
      },
      null,
      2,
    );

    const blob = new Blob([configData], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `zatca_config_${envMode}_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showAlert.toast(t('ZATCA configuration exported', 'تم تصدير إعدادات الزكاة'), 'success');
  };

  return (
    <div className="space-y-6 fade-up pb-16 print:p-0 print:m-0 print:space-y-0">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden p-5 rounded-2xl bg-card border border-border shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-extrabold uppercase border border-primary/20">
              <Zap className="w-3 h-3" /> {t('ZATCA Phase 2', 'المرحلة الثانية')}
            </span>
            <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full border ${productionReady ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' : 'bg-amber-500/10 text-amber-700 border-amber-500/20'}`}>
              <ShieldCheck size={13} /> {productionReady ? t('Production ready', 'جاهز للإنتاج') : t('Setup required', 'الإعداد مطلوب')}
            </span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-foreground">{t('ZATCA E-Invoicing Integration', 'ربط الفوترة الإلكترونية')}</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t('Manage compliance CSID, production CSID, signed invoice tests, and gateway status.', 'إدارة شهادات الامتثال والإنتاج واختبار الفواتير الموقعة وحالة الربط.')}
          </p>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 shrink-0">
          <Button type="button" onClick={() => { void refetchSession(); void loadStatus(envMode); }} variant="outline" size="sm" className="h-9 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 text-primary ${statusLoading ? 'animate-spin' : ''}`} /> {t('Refresh', 'تحديث')}
          </Button>
          <Link href="/settings/zatca/bulk" className="h-9 px-3 text-xs font-semibold inline-flex items-center gap-1.5 text-primary underline cursor-pointer"><Zap size={14}/>Bulk Submissions</Link>
          <Button type="button" onClick={handleExportZatcaConfig} variant="outline" size="sm" className="h-9 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" /> {t('Export', 'تصدير')}
          </Button>
        </div>
      </div>

      <ZatcaKpiCards
        csidActive={csidActive}
        productionCsidActive={productionCsidActive}
        envMode={envMode === 'simulation' ? 'sandbox' : envMode}
        testPassed={complianceTestPassed}
      />

      {status && (!status.hasCsr || !status.hasEncryptionKey) && (
        <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-sm text-amber-800 flex items-start gap-3">
          <AlertCircle size={18} className="text-amber-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-extrabold">{t('Environment setup incomplete', 'إعداد البيئة غير مكتمل')}</div>
            <div className="text-xs mt-1">
              {!status.hasCsr && <div>{t('Missing ZATCA_CSR_BASE64. Generate CSR/private key first, then paste the base64 CSR in .env.', 'قيمة ZATCA_CSR_BASE64 غير موجودة.')}</div>}
              {!status.hasEncryptionKey && <div>{t('Missing ZATCA_SECRET_ENCRYPTION_KEY for encrypted CSID storage.', 'مفتاح تشفير بيانات ZATCA غير موجود.')}</div>}
            </div>
          </div>
        </div>
      )}

      {testResult.status === 'success' && (
        <div className="p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-mono text-emerald-700 flex items-start gap-3 shadow-xs">
          <CheckCircle2 size={18} className="text-emerald-500 shrink-0 mt-0.5" />
          <div>{testResult.message}</div>
        </div>
      )}
      {testResult.status === 'error' && (
        <div className="p-4 rounded-2xl border border-red-500/30 bg-red-500/10 text-xs text-red-700 flex items-start gap-3 shadow-xs">
          <AlertCircle size={18} className="text-red-500 shrink-0 mt-0.5" />
          <div>{testResult.message}</div>
        </div>
      )}

      <div className="rounded-2xl bg-card border border-border/80 shadow-xs p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/60 pb-5">
          <div>
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-primary" />
              <h2 className="text-base font-extrabold text-foreground">{t('Device Onboarding', 'تسجيل الجهاز')}</h2>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">{t('Use the OTP from the ZATCA Fatoora portal to issue a compliance CSID.', 'استخدم OTP من بوابة فاتورة لإصدار شهادة الامتثال.')}</p>
          </div>

          <div className="flex items-center gap-1 bg-muted/80 p-1 rounded-xl border border-border/60 shrink-0">
            {(['sandbox', 'simulation', 'production'] as EnvMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => handleEnvChange(mode)}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${envMode === mode ? 'bg-card text-primary shadow-xs border border-border/40' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {mode === 'sandbox' ? 'Sandbox' : mode === 'simulation' ? 'Simulation' : 'Production'}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleOnboard} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <label className="block">
              <span className="text-xs font-extrabold uppercase text-muted-foreground mb-1.5 block">{t('VAT Number', 'الرقم الضريبي')}</span>
              <input type="text" required value={vatNumber} onChange={(event) => setVatNumber(event.target.value)} maxLength={15} className="w-full h-10 px-3.5 rounded-xl border border-border bg-background font-mono text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" placeholder="300123456700003" />
            </label>
            <label className="block">
              <span className="text-xs font-extrabold uppercase text-muted-foreground mb-1.5 block">{t('Legal Company Name', 'اسم الشركة القانوني')}</span>
              <input type="text" required value={companyName} onChange={(event) => setCompanyName(event.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" placeholder="Company Legal Name" />
            </label>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="text-xs font-extrabold uppercase text-muted-foreground mb-1.5 block">{t('Fatoora OTP', 'رمز فاتورة OTP')}</span>
              <input type="text" required value={otpCode} onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, ''))} maxLength={6} className="h-10 px-3.5 rounded-xl border border-border bg-background font-mono text-base font-extrabold tracking-widest text-center w-36 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" placeholder="000000" />
            </label>
            <Button type="submit" disabled={loading || Boolean(credentialMatchesVat && complianceCredential)} className="h-10 px-6 rounded-xl bg-primary text-primary-foreground font-bold text-xs flex items-center gap-2 disabled:opacity-60">
              {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
              {credentialMatchesVat && complianceCredential ? t('Compliance CSID issued', 'تم إصدار شهادة الامتثال') : t('Issue Compliance CSID', 'إصدار شهادة الامتثال')}
            </Button>
          </div>
        </form>
      </div>

      <div className="rounded-2xl bg-card border border-border/80 shadow-xs p-6 space-y-5">
        <div className="flex items-center gap-2">
          <FileCheck className="w-4 h-4 text-primary" />
          <h2 className="text-base font-extrabold text-foreground">{t('Production CSID', 'شهادة الإنتاج')}</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end">
          <label className="block">
            <span className="text-xs font-extrabold uppercase text-muted-foreground mb-1.5 block">{t('Compliance Request ID', 'معرف طلب الامتثال')}</span>
            <input type="text" value={productionRequestId} readOnly className="w-full h-10 px-3.5 rounded-xl border border-border bg-muted/40 font-mono text-sm text-muted-foreground focus:outline-none" placeholder="Returned from compliance CSID" />
          </label>
          <Button type="button" onClick={handleProductionCsid} disabled={productionLoading || !complianceCredential || !productionRequestId || productionCsidActive} className="h-10 px-6 rounded-xl bg-primary text-primary-foreground font-bold text-xs flex items-center gap-2 disabled:opacity-60">
            {productionLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            {productionCsidActive ? t('Production CSID issued', 'تم إصدار شهادة الإنتاج') : t('Issue Production CSID', 'إصدار شهادة الإنتاج')}
          </Button>
        </div>
      </div>

      <div className="rounded-2xl bg-card border border-border/80 shadow-xs p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-primary" />
          <h2 className="text-base font-extrabold text-foreground">{t('Automatic Signed Invoice Compliance Test', 'اختبار الفاتورة الموقعة تلقائياً')}</h2>
        </div>
        <p className="text-xs text-muted-foreground -mt-2">{t('The system generates invoiceHash, UUID, signed UBL XML, and QR automatically. Fill the fields only to override with a manual payload.', 'يقوم النظام بإنشاء الهاش والمعرف وملف UBL الموقع ورمز QR تلقائياً. املأ الحقول فقط لاستخدام بيانات يدوية.')}</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs font-extrabold uppercase text-muted-foreground mb-1.5 block">invoiceHash</span>
            <input type="text" value={invoiceHash} onChange={(event) => setInvoiceHash(event.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-border bg-background font-mono text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" />
          </label>
          <label className="block">
            <span className="text-xs font-extrabold uppercase text-muted-foreground mb-1.5 block">UUID</span>
            <input type="text" value={invoiceUuid} onChange={(event) => setInvoiceUuid(event.target.value)} className="w-full h-10 px-3.5 rounded-xl border border-border bg-background font-mono text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" />
          </label>
          <label className="block md:col-span-2">
            <span className="text-xs font-extrabold uppercase text-muted-foreground mb-1.5 block">{t('Base64 Signed XML Invoice', 'الفاتورة الموقعة Base64')}</span>
            <textarea value={signedInvoiceBase64} onChange={(event) => setSignedInvoiceBase64(event.target.value)} rows={5} className="w-full px-3.5 py-3 rounded-xl border border-border bg-background font-mono text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-y" />
          </label>
        </div>
        <Button type="button" onClick={handleRunComplianceTest} disabled={testResult.status === 'testing'} className="h-10 px-6 rounded-xl bg-primary text-primary-foreground font-bold text-xs flex items-center gap-2">
          {testResult.status === 'testing' ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
          {t('Generate & Submit Compliance Test', 'إنشاء وإرسال اختبار الامتثال')}
        </Button>
      </div>


      {/* recent ZATCA submissions table */}
      <div className="rounded-2xl bg-card border border-border/80 shadow-xs p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileCheck className="w-4 h-4 text-primary" />
            <h2 className="text-base font-extrabold text-foreground">{t('Recent ZATCA Submissions', 'سجلات إرسال الزكاة')}</h2>
          </div>
          <span className="text-[11px] font-bold text-muted-foreground">{submissions.length} recent</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px_auto] gap-2">
          <input
            id="submission-search-input"
            value={submissionSearch}
            onChange={(event) => setSubmissionSearch(event.target.value)}
            placeholder="Search UUID, hash, gateway status, error"
            className="h-9 px-3 rounded-xl border border-border bg-background text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          />
          <select
            value={submissionStatus}
            onChange={(event) => setSubmissionStatus(event.target.value)}
            className="h-9 px-3 rounded-xl border border-border bg-background text-xs font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          >
            <option value="">All statuses</option>
            <option value="ACCEPTED">Accepted</option>
            <option value="ACCEPTED_WITH_WARNINGS">Accepted with warnings</option>
            <option value="REJECTED">Rejected</option>
            <option value="FAILED">Failed</option>
            <option value="PENDING">Pending</option>
          </select>
          <Button type="button" variant="outline" onClick={() => loadStatus(envMode)} disabled={statusLoading} className="h-9 px-4 rounded-xl text-xs font-bold cursor-pointer disabled:cursor-not-allowed">
            {statusLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : null}
            {t('Filter', 'Filter')}
          </Button>
        </div>
        <div className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full text-xs">
            <thead className="bg-muted/60 text-muted-foreground uppercase">
              <tr><th className="p-2 text-left">Type</th><th className="p-2 text-left">Status</th><th className="p-2 text-left">Gateway</th><th className="p-2 text-left">HTTP</th><th className="p-2 text-left">Time</th></tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {submissions.length ? submissions.map((log) => (
                <tr key={log.id}>
                  <td className="p-2 font-semibold">{log.submissionType}</td>
                  <td className="p-2"><span className={`px-2 py-0.5 rounded-full font-bold ${String(log.status).startsWith('ACCEPTED') ? 'bg-emerald-500/10 text-emerald-600' : ['REJECTED','BLOCKED','FAILED','UNCERTAIN'].includes(log.status) ? 'bg-red-500/10 text-red-600' : 'bg-amber-500/10 text-amber-700'}`}>{log.status}</span></td>
                  <td className="p-2 text-muted-foreground">{log.zatcaStatus || '-'}</td>
                  <td className="p-2 font-mono">{log.httpStatus || '-'}</td>
                  <td className="p-2 text-muted-foreground">{log.submittedAt ? new Date(log.submittedAt).toLocaleString() : '-'}</td>
                </tr>
              )) : <tr><td className="p-3 text-muted-foreground" colSpan={5}>{t('No submissions yet.', 'لا توجد عمليات إرسال بعد.')}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-card border border-border/80 shadow-xs">
          <Server size={18} className="text-primary mb-2" />
          <h4 className="font-extrabold text-sm text-foreground">{t('Gateway Endpoints', 'نقاط الربط')}</h4>
          <p className="text-xs text-muted-foreground leading-relaxed mt-1">{status?.endpoints?.baseUrl || t('Load status to view active endpoint.', 'حدث الحالة لعرض الرابط.')}</p>
        </div>
        <div className="p-4 rounded-2xl bg-card border border-border/80 shadow-xs">
          <ShieldCheck size={18} className="text-primary mb-2" />
          <h4 className="font-extrabold text-sm text-foreground">{t('Credential Storage', 'حفظ الشهادات')}</h4>
          <p className="text-xs text-muted-foreground leading-relaxed mt-1">{t('CSID token, secret, and certificate are stored encrypted in PostgreSQL.', 'يتم حفظ التوكن والسر والشهادة مشفرة في PostgreSQL.')}</p>
        </div>
        <div className="p-4 rounded-2xl bg-card border border-border/80 shadow-xs">
          <FileCheck size={18} className="text-primary mb-2" />
          <h4 className="font-extrabold text-sm text-foreground">{t('Submission Logs', 'سجلات الإرسال')}</h4>
          <p className="text-xs text-muted-foreground leading-relaxed mt-1">{t('Every compliance, reporting, and clearance request is saved for audit.', 'كل طلب امتثال أو إبلاغ أو اعتماد يتم حفظه للمراجعة.')}</p>
        </div>
      </div>
    </div>
  );
}
