import { useEffect, useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'wouter';
import { customFetch, useGetCurrentSession } from '@workspace/api-client-react';
import { Button, useTranslation, cn } from '@/lib/utils';
import { getErrorMessage } from '@/lib/form-errors';
import { showAlert } from '@/lib/alerts';
import { PlanGate } from '@/components/plan-gate';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import {
  Plus,
  Pause,
  Play,
  X,
  History,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  Calendar,
  CalendarPlus,
  Repeat,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Wallet,
  Receipt,
  ExternalLink,
  FileText,
  Building2,
  Filter,
} from 'lucide-react';

export type Schedule = {
  id: string;
  title: string;
  frequency: string;
  startDate: string;
  endDate: string | null;
  nextRun: string | null;
  status: string;
  retryAt: string | null;
  customerName: string;
  currency: string;
  totalAmount: string;
};

export type Template = {
  id: string;
  invoiceNumber: string;
  customerName: string;
  currency: string;
  totalAmount: string;
};

export type Run = {
  id: string;
  scheduledDate: string;
  status: string;
  attempts: number;
  error: string | null;
  executedAt: string;
  invoiceId: string | null;
  invoiceNumber: string | null;
};

const today = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Riyadh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

function Pager({
  page,
  total,
  setPage,
  busy,
  pageSize = 25,
}: {
  page: number;
  total: number;
  setPage: (p: number) => void;
  busy: boolean;
  pageSize?: number;
}) {
  const { t, isRtl } = useTranslation();
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3.5 border-t border-border bg-muted/20 text-xs">
      <span className="text-muted-foreground font-medium">
        {total} {t('records', 'سجل')} &bull; Page {page} of {totalPages}
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 w-8 p-0 rounded-lg cursor-pointer disabled:opacity-40"
          title="Previous page"
          aria-label="Previous page"
          disabled={busy || page <= 1}
          onClick={() => setPage(page - 1)}
        >
          {isRtl ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
        </Button>
        <span className="px-2 font-mono font-bold text-foreground text-xs">
          {page} / {totalPages}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 w-8 p-0 rounded-lg cursor-pointer disabled:opacity-40"
          title="Next page"
          aria-label="Next page"
          disabled={busy || page * pageSize >= total}
          onClick={() => setPage(page + 1)}
        >
          {isRtl ? <ChevronLeft size={15} /> : <ChevronRight size={15} />}
        </Button>
      </div>
    </div>
  );
}

export function RecurringInvoicesPage() {
  const { t } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const org =
    session?.preferences?.currentOrganizationId ||
    session?.organizations?.[0]?.organization.id ||
    '';
  const membership = session?.organizations?.find((o) => o.organization.id === org);
  const role = membership?.role || '';
  const branch =
    !['owner', 'admin'].includes(role) && membership?.branchId
      ? membership.branchId
      : session?.preferences?.currentBranchId || '';

  return org ? (
    <PlanGate organizationId={org} feature="recurring_invoices" moduleKey="sales">
      <RecurringWorkspace
        key={`${org}:${branch}`}
        org={org}
        branch={branch}
        canEdit={['owner', 'admin', 'accountant', 'sales'].includes(role)}
      />
    </PlanGate>
  ) : (
    <div className="p-8 text-center text-sm text-muted-foreground">
      {t('Loading organization...', 'جاري تحميل المنشأة...')}
    </div>
  );
}

export function RecurringWorkspace({
  org,
  branch,
  canEdit,
}: {
  org: string;
  branch: string;
  canEdit: boolean;
}) {
  const { t, isRtl } = useTranslation();
  const client = useQueryClient();
  const prefix = ['recurring-invoices', org, branch];
  const base = `/api/organizations/${org}/recurring-invoices`;

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('ALL');
  const [frequencyFilter, setFrequencyFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');

  // Form creation state
  const [creating, setCreating] = useState(false);
  const [creationKey, setCreationKey] = useState('');
  const [title, setTitle] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [frequency, setFrequency] = useState('MONTHLY');
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState('');
  const [dueDays, setDueDays] = useState(30);

  // Template search state
  const [templatePage, setTemplatePage] = useState(1);
  const [templateSearch, setTemplateSearch] = useState('');
  const [templateTerm, setTemplateTerm] = useState('');

  // Execution history state
  const [historyId, setHistoryId] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Form inline validation state
  const [titleTouched, setTitleTouched] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setTerm(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setTemplateTerm(templateSearch);
      setTemplatePage(1);
      setSourceId('');
    }, 300);
    return () => clearTimeout(timer);
  }, [templateSearch]);

  const request = <T,>(path: string, signal?: AbortSignal) =>
    customFetch<T>(base + path, {
      responseType: 'json',
      signal,
      headers: branch ? { 'X-Branch-Id': branch } : {},
    });

  const schedules = useQuery({
    queryKey: [...prefix, 'list', page, status, term],
    queryFn: ({ signal }) =>
      request<{ items: Schedule[]; total: number }>(
        `?page=${page}&status=${status}&search=${encodeURIComponent(term)}`,
        signal
      ),
    staleTime: 30000,
    refetchInterval: 30000,
    refetchOnWindowFocus: false,
  });

  const templates = useQuery({
    queryKey: [...prefix, 'templates', templatePage, templateTerm],
    queryFn: ({ signal }) =>
      request<{ items: Template[]; total: number }>(
        `/templates?page=${templatePage}&search=${encodeURIComponent(templateTerm)}`,
        signal
      ),
    enabled: creating,
    staleTime: 60000,
  });

  const history = useQuery({
    queryKey: [...prefix, 'history', historyId, historyPage],
    queryFn: ({ signal }) =>
      request<{
        items: Run[];
        total: number;
        template: {
          items: {
            description: string;
            quantity: string;
            unitPrice: string;
            taxCategory: string;
          }[];
          currency: string;
        };
      }>(`/${historyId}/history?page=${historyPage}`, signal),
    enabled: !!historyId,
    staleTime: 15000,
    refetchInterval: historyId ? 30000 : false,
  });

  const mutate = async (path: string, body: unknown) => {
    if (busy) return false;
    setBusy(true);
    setError('');
    try {
      await customFetch(base + path, {
        method: 'POST',
        responseType: 'json',
        headers: {
          'Content-Type': 'application/json',
          ...(branch ? { 'X-Branch-Id': branch } : {}),
        },
        body: JSON.stringify(body),
      });
      await client.invalidateQueries({ queryKey: prefix });
      return true;
    } catch (e) {
      setError(getErrorMessage(e, t('Schedule operation failed.', 'فشلت العملية على الجدول.')));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleCreateOpen = () => {
    setCreationKey(crypto.randomUUID());
    setTitle('');
    setTitleTouched(false);
    setSourceId('');
    setStart(today());
    setEnd('');
    setFrequency('MONTHLY');
    setDueDays(30);
    setCreating(true);
    setError('');
  };

  // Filter items locally by frequency if set
  const allItems = schedules.data?.items ?? [];
  const filteredItems = useMemo(() => {
    if (frequencyFilter === 'ALL') return allItems;
    return allItems.filter((i) => i.frequency === frequencyFilter);
  }, [allItems, frequencyFilter]);

  // Compute KPI card metrics
  const kpiMetrics = useMemo(() => {
    const total = schedules.data?.total || allItems.length;
    const active = allItems.filter((s) => s.status === 'ACTIVE').length;
    const paused = allItems.filter((s) => s.status === 'PAUSED').length;
    const retrying = allItems.filter((s) => !!s.retryAt).length;
    const activeRunRate = allItems
      .filter((s) => s.status === 'ACTIVE')
      .reduce((sum, s) => sum + (parseFloat(s.totalAmount) || 0), 0);
    return { total, active, paused, retrying, activeRunRate };
  }, [schedules.data?.total, allItems]);

  const selectedTemplate = useMemo(() => {
    if (!sourceId || !templates.data?.items) return null;
    return templates.data.items.find((t) => t.id === sourceId) || null;
  }, [sourceId, templates.data?.items]);

  const getStatusBadge = (statusStr: string, retryAt: string | null) => {
    switch (statusStr) {
      case 'ACTIVE':
        return (
          <div className="flex flex-col gap-1 items-start">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              <CheckCircle2 size={12} />
              {t('Active', 'نشط')}
            </span>
            {retryAt && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-md border border-amber-300">
                <AlertCircle size={11} />
                {t('Retry pending', 'إعادة المحاولة معلقة')}
              </span>
            )}
          </div>
        );
      case 'PAUSED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            <Pause size={12} />
            {t('Paused', 'متوقف مؤقتاً')}
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-300 dark:border-slate-700">
            <XCircle size={12} />
            {t('Cancelled', 'ملغى')}
          </span>
        );
      case 'COMPLETED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            <CheckCircle2 size={12} />
            {t('Completed', 'مكتمل')}
          </span>
        );
      default:
        return <span className="text-xs text-muted-foreground">{statusStr}</span>;
    }
  };

  const getFrequencyBadge = (freq: string) => {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
        <Repeat size={11} />
        {freq}
      </span>
    );
  };

  return (
    <main className="p-4 md:p-6 space-y-4 max-w-7xl mx-auto fade-up">
      {/* 1. Header Toolbar Bar (Matching Invoices & Bills page design) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 px-5 rounded-2xl bg-card border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20 shadow-xs">
            <Repeat className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              {t('Recurring Invoices', 'الفواتير الدورية')}
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t(
                'Automate recurring draft invoices for retainers & subscriptions (Asia/Riyadh).',
                'أتمتة وتوليد مسودات الفواتير الدورية للاشتراكات والعقود (توقيت الرياض).'
              )}
            </p>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 px-3 text-xs gap-1.5 font-semibold rounded-xl cursor-pointer hover:bg-muted whitespace-nowrap"
            title="Refresh schedules"
            aria-label="Refresh schedules"
            disabled={busy || schedules.isFetching}
            onClick={() => void client.invalidateQueries({ queryKey: prefix })}
          >
            <RefreshCw size={14} className={cn(schedules.isFetching && 'animate-spin')} />
            <span>{t('Refresh', 'تحديث')}</span>
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            className="h-9 px-3.5 text-xs gap-1.5 font-semibold rounded-xl shadow-xs cursor-pointer whitespace-nowrap"
            disabled={!canEdit || busy}
            onClick={handleCreateOpen}
          >
            <Plus size={15} />
            <span>New Schedule</span>
          </Button>
        </div>
      </div>

      {/* Global Error Banner */}
      {error && (
        <div
          role="alert"
          className="p-3.5 px-4 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-semibold flex items-center gap-2"
        >
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 2. Executive KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 print:hidden">
        {/* Card 1: Total Schedules */}
        <div
          onClick={() => {
            setStatus('ALL');
            setPage(1);
          }}
          className={`p-3.5 px-4 rounded-xl bg-card border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-primary/50 active:scale-[0.99] ${
            status === 'ALL' ? 'border-primary/40 ring-1 ring-primary/20' : 'border-border'
          }`}
          title={t('Filter: All schedules', 'تصفية: جميع الجداول')}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              {t('Total Schedules', 'إجمالي الجداول')}
            </span>
            <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Calendar className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-foreground font-mono mt-1">
            {kpiMetrics.total}
          </div>
        </div>

        {/* Card 2: Active Retainers */}
        <div
          onClick={() => {
            setStatus('ACTIVE');
            setPage(1);
          }}
          className={`p-3.5 px-4 rounded-xl bg-card border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-emerald-500/50 active:scale-[0.99] ${
            status === 'ACTIVE'
              ? 'border-emerald-500/50 ring-1 ring-emerald-500/20 bg-emerald-500/5'
              : 'border-border'
          }`}
          title={t('Filter: Active only', 'تصفية: النشطة فقط')}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              {t('Active Retainers', 'العقود النشطة')}
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono mt-1">
            {kpiMetrics.active}
          </div>
        </div>

        {/* Card 3: Paused / Retrying */}
        <div
          onClick={() => {
            setStatus('PAUSED');
            setPage(1);
          }}
          className={`p-3.5 px-4 rounded-xl bg-card border shadow-xs transition-all cursor-pointer select-none hover:shadow-md hover:border-amber-500/50 active:scale-[0.99] ${
            status === 'PAUSED'
              ? 'border-amber-500/50 ring-1 ring-amber-500/20 bg-amber-500/5'
              : 'border-border'
          }`}
          title={t('Filter: Paused schedules', 'تصفية: الجداول المتوقفة')}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              {t('Paused / Retrying', 'المتوقفة / قيد الإعادة')}
            </span>
            <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Pause className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 font-mono mt-1">
            {kpiMetrics.paused + kpiMetrics.retrying}
          </div>
        </div>

        {/* Card 4: Scheduled Run-Rate */}
        <div
          className="p-3.5 px-4 rounded-xl bg-card border border-border shadow-xs transition-all select-none hover:shadow-md hover:border-purple-500/50"
          title={t('Active monthly run rate', 'إجمالي القيمة الدورية')}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              {t('Scheduled Volume', 'حجم الفواتير الدورية')}
            </span>
            <div className="w-7 h-7 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <Wallet className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-purple-600 dark:text-purple-400 font-mono mt-1">
            {kpiMetrics.activeRunRate.toLocaleString(undefined, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}{' '}
            <span className="text-xs font-sans font-semibold text-muted-foreground">SAR</span>
          </div>
        </div>
      </div>

      {/* 3. New Schedule Creation Slide-Over Sheet (Opens from Sidebar / Right like Invoices & Bills) */}
      <Sheet open={creating} onOpenChange={setCreating}>
        <SheetContent
          side={isRtl ? 'left' : 'right'}
          className="w-full sm:max-w-xl md:max-w-2xl p-0 flex flex-col bg-background shadow-2xl"
        >
          {/* Sheet Header */}
          <SheetHeader className="p-5 sm:p-6 border-b border-border bg-card/60">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20">
                  <CalendarPlus size={19} />
                </div>
                <div>
                  <SheetTitle className="text-base font-bold text-foreground">
                    {t('New Recurring Schedule', 'جدول فواتير دورية جديد')}
                  </SheetTitle>
                  <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                    {t(
                      'Set up automatic draft generation based on an existing invoice template.',
                      'إعداد توليد مسودات الفواتير تلقائياً استناداً إلى نموذج فاتورة قائمة.'
                    )}
                  </SheetDescription>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0 rounded-xl cursor-pointer shrink-0"
                title="Close schedule form"
                aria-label="Close schedule form"
                disabled={busy}
                onClick={() => setCreating(false)}
              >
                <X size={15} />
              </Button>
            </div>
          </SheetHeader>

          {/* Form Scrollable Content */}
          <form
            className="flex-1 overflow-y-auto flex flex-col"
            onSubmit={async (e) => {
              e.preventDefault();
              setTitleTouched(true);
              if (!title.trim()) {
                setError(t('Schedule name is required.', 'اسم الجدول مطلوب.'));
                return;
              }
              if (!sourceId) {
                setError(t('Please select an invoice template.', 'يرجى اختيار نموذج الفاتورة.'));
                return;
              }
              if (end && start && end < start) {
                setError(
                  t('End date cannot be earlier than start date.', 'تاريخ النهاية لا يمكن أن يكون قبل تاريخ البداية.')
                );
                return;
              }
              const success = await mutate('', {
                creationKey,
                title: title.trim(),
                sourceInvoiceId: sourceId,
                frequency,
                startDate: start,
                endDate: end || null,
                dueDays,
              });
              if (success) {
                setCreating(false);
                showAlert.toast(
                  t('Recurring schedule created successfully!', 'تم إنشاء جدول الفواتير الدورية بنجاح!'),
                  'success'
                );
              }
            }}
          >
            <div className="p-5 sm:p-6 space-y-4 flex-1">
              <div className="space-y-4">
                {/* Schedule Name */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-foreground flex justify-between">
                    <span>{t('Schedule Name / Title', 'اسم الجدول')} *</span>
                    <span className="text-[10px] text-muted-foreground font-mono">{title.length}/150</span>
                  </label>
                  <input
                    required
                    maxLength={150}
                    value={title}
                    onBlur={() => setTitleTouched(true)}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t('e.g., Monthly Retainer - Acme Corp', 'مثال: اشتراك صيانة شهري')}
                    className={cn(
                      'h-9.5 w-full rounded-xl border bg-background px-3 text-xs font-medium focus:ring-2 focus:ring-primary/20 outline-none transition-all',
                      titleTouched && !title.trim() ? 'border-destructive ring-1 ring-destructive/30' : 'border-border'
                    )}
                  />
                  {titleTouched && !title.trim() && (
                    <p className="text-[11px] text-destructive font-semibold">
                      {t('Name is required.', 'اسم الجدول مطلوب.')}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Frequency */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-foreground">
                      {t('Billing Frequency', 'دورية التكرار')} *
                    </label>
                    <select
                      className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-medium cursor-pointer focus:ring-2 focus:ring-primary/20 outline-none"
                      value={frequency}
                      onChange={(e) => setFrequency(e.target.value)}
                    >
                      <option value="DAILY">{t('DAILY (Every day)', 'يومياً')}</option>
                      <option value="WEEKLY">{t('WEEKLY (Every 7 days)', 'أسبوعياً')}</option>
                      <option value="MONTHLY">{t('MONTHLY (Every month)', 'شهرياً')}</option>
                      <option value="QUARTERLY">{t('QUARTERLY (Every 3 months)', 'ربع سنوي (كل 3 أشهر)')}</option>
                      <option value="YEARLY">{t('YEARLY (Every year)', 'سنوياً')}</option>
                    </select>
                  </div>

                  {/* Payment Terms (Due Days) */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-foreground">
                      {t('Payment Terms (Due Days)', 'مدة السداد (بالأيام)')} *
                    </label>
                    <input
                      required
                      type="number"
                      min={0}
                      max={365}
                      step={1}
                      value={dueDays}
                      onChange={(e) => setDueDays(Number(e.target.value))}
                      className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-medium focus:ring-2 focus:ring-primary/20 outline-none font-mono"
                    />
                    <p className="text-[10px] text-muted-foreground">
                      {t('Due date on draft will be Start + N days', 'تاريخ الاستحقاق سيكون بعد N يوم من الإصدار')}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Start Date */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-foreground">
                      {t('Start Date', 'تاريخ البدء')} *
                    </label>
                    <input
                      required
                      type="date"
                      min="2000-01-01"
                      max="2099-12-31"
                      value={start}
                      onChange={(e) => setStart(e.target.value)}
                      className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-medium focus:ring-2 focus:ring-primary/20 outline-none"
                    />
                  </div>

                  {/* End Date */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-foreground flex justify-between">
                      <span>{t('End Date', 'تاريخ الانتهاء')}</span>
                      <span className="text-[10px] text-muted-foreground">{t('Optional', 'اختياري')}</span>
                    </label>
                    <input
                      type="date"
                      min={start || '2000-01-01'}
                      max="2099-12-31"
                      value={end}
                      onChange={(e) => setEnd(e.target.value)}
                      className="h-9.5 w-full rounded-xl border border-border bg-background px-3 text-xs font-medium focus:ring-2 focus:ring-primary/20 outline-none"
                    />
                    <p className="text-[10px] text-muted-foreground">
                      {t('Leave empty for continuous billing', 'اتركه فارغاً للاستمرار بشكل دائم')}
                    </p>
                  </div>
                </div>
              </div>

              {/* Template Selection Box */}
              <div className="p-4 rounded-xl bg-muted/30 border border-border space-y-3">
                <label className="text-xs font-bold text-foreground block">
                  {t('Source Invoice Template', 'نموذج الفاتورة الأساسي')} *
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none rtl:left-auto rtl:right-3"
                    />
                    <input
                      value={templateSearch}
                      onChange={(e) => setTemplateSearch(e.target.value)}
                      placeholder={t('Search templates by number or customer...', 'بحث في النماذج برقم الفاتورة أو العميل...')}
                      className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs font-medium rtl:pl-3 rtl:pr-9 focus:ring-2 focus:ring-primary/20 outline-none"
                    />
                  </div>
                  <div className="sm:w-64">
                    <select
                      required
                      value={sourceId}
                      onChange={(e) => setSourceId(e.target.value)}
                      className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold cursor-pointer focus:ring-2 focus:ring-primary/20 outline-none"
                    >
                      <option value="">
                        {templates.isLoading
                          ? t('Loading templates...', 'جاري تحميل النماذج...')
                          : t('Select invoice template', 'اختر نموذج الفاتورة')}
                      </option>
                      {templates.data?.items.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.invoiceNumber} / {t.customerName} / {t.totalAmount} {t.currency}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Template Error or Empty State */}
                {templates.isError && (
                  <p role="alert" className="text-xs text-destructive font-semibold">
                    {getErrorMessage(templates.error)}
                  </p>
                )}
                {!templates.isLoading && !templates.isError && !templates.data?.items.length && (
                  <p className="text-xs text-muted-foreground">
                    {t('No invoice templates found in this branch.', 'لم يتم العثور على فواتير في هذا الفرع لاستخدامها كنموذج.')}
                  </p>
                )}

                {/* Selected Template Card Preview */}
                {selectedTemplate && (
                  <div className="flex items-center justify-between p-3 rounded-lg bg-card border border-primary/20 shadow-xs">
                    <div className="flex items-center gap-2.5">
                      <FileText size={16} className="text-primary shrink-0" />
                      <div>
                        <span className="font-mono font-bold text-xs text-foreground mr-2">
                          {selectedTemplate.invoiceNumber}
                        </span>
                        <span className="text-xs text-muted-foreground font-medium">
                          &bull; {selectedTemplate.customerName}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-xs text-foreground">
                        {selectedTemplate.totalAmount} {selectedTemplate.currency}
                      </span>
                      <Link
                        href={`/finance/invoices/${selectedTemplate.id}`}
                        className="text-xs text-primary font-semibold hover:underline inline-flex items-center gap-1"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <span>{t('View Invoice', 'عرض الفاتورة')}</span>
                        <ExternalLink size={12} />
                      </Link>
                    </div>
                  </div>
                )}

                {/* Template Pager */}
                <Pager
                  page={templatePage}
                  total={templates.data?.total || 0}
                  setPage={(p) => {
                    setTemplatePage(p);
                    setSourceId('');
                  }}
                  busy={templates.isFetching || busy}
                  pageSize={25}
                />
              </div>
            </div>

            {/* Sticky Sheet Footer */}
            <div className="p-4 sm:px-6 border-t border-border bg-card/80 backdrop-blur-md flex items-center justify-end gap-2.5 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 px-4 text-xs font-semibold rounded-xl cursor-pointer hover:bg-muted"
                disabled={busy}
                onClick={() => setCreating(false)}
              >
                {t('Cancel', 'إلغاء')}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                className="h-9 px-5 text-xs font-bold rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
                disabled={!canEdit || busy || !sourceId || !title.trim()}
              >
                {busy ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" />
                    <span>{t('Saving...', 'جاري الحفظ...')}</span>
                  </>
                ) : (
                  <>
                    <Plus size={14} />
                    <span>Create Schedule</span>
                  </>
                )}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* 4. Main Schedules Table Card with Search & Filters */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
        {/* Search & Filter Toolbar */}
        <div className="p-3.5 sm:px-4 border-b border-border bg-muted/20 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none rtl:left-auto rtl:right-3"
            />
            <input
              aria-label="Search schedules"
              placeholder={t('Search schedules...', 'بحث في الجداول...')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9.5 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-xs font-semibold rtl:pl-3 rtl:pr-9 focus:ring-2 focus:ring-primary/20 outline-none"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto no-scrollbar">
            {/* Status Filter */}
            <select
              aria-label="Schedule status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="h-9.5 w-full sm:w-40 rounded-xl border border-border bg-background px-3 text-xs font-semibold cursor-pointer focus:ring-2 focus:ring-primary/20 outline-none"
            >
              <option value="ALL">{t('All Statuses', 'جميع الحالات')}</option>
              <option value="ACTIVE">{t('Active', 'نشط')}</option>
              <option value="PAUSED">{t('Paused', 'متوقف')}</option>
              <option value="CANCELLED">{t('Cancelled', 'ملغى')}</option>
              <option value="COMPLETED">{t('Completed', 'مكتمل')}</option>
            </select>

            {/* Frequency Filter */}
            <select
              aria-label="Schedule frequency"
              value={frequencyFilter}
              onChange={(e) => setFrequencyFilter(e.target.value)}
              className="h-9.5 w-full sm:w-40 rounded-xl border border-border bg-background px-3 text-xs font-semibold cursor-pointer focus:ring-2 focus:ring-primary/20 outline-none"
            >
              <option value="ALL">{t('All Frequencies', 'جميع الترددات')}</option>
              <option value="DAILY">{t('Daily', 'يومي')}</option>
              <option value="WEEKLY">{t('Weekly', 'أسبوعي')}</option>
              <option value="MONTHLY">{t('Monthly', 'شهري')}</option>
              <option value="QUARTERLY">{t('Quarterly', 'ربع سنوي')}</option>
              <option value="YEARLY">{t('Yearly', 'سنوي')}</option>
            </select>
          </div>
        </div>

        {/* Schedules Table */}
        {schedules.isError ? (
          <div role="alert" className="p-8 text-center text-xs text-destructive font-semibold">
            {getErrorMessage(schedules.error)}
          </div>
        ) : (
          <div className="overflow-x-auto" aria-busy={schedules.isFetching}>
            <table className="w-full min-w-[850px] text-xs">
              <thead className="bg-muted/40 border-b border-border">
                <tr>
                  <th className="py-3 px-4 text-left rtl:text-right font-bold text-muted-foreground uppercase tracking-wider text-[11px]">
                    {t('Schedule / Customer', 'الجدول / العميل')}
                  </th>
                  <th className="py-3 px-4 text-left rtl:text-right font-bold text-muted-foreground uppercase tracking-wider text-[11px]">
                    {t('Frequency', 'الدورية')}
                  </th>
                  <th className="py-3 px-4 text-left rtl:text-right font-bold text-muted-foreground uppercase tracking-wider text-[11px]">
                    {t('Amount', 'المبلغ')}
                  </th>
                  <th className="py-3 px-4 text-left rtl:text-right font-bold text-muted-foreground uppercase tracking-wider text-[11px]">
                    {t('Next run', 'التشغيل القادم')}
                  </th>
                  <th className="py-3 px-4 text-left rtl:text-right font-bold text-muted-foreground uppercase tracking-wider text-[11px]">
                    {t('Status', 'الحالة')}
                  </th>
                  <th className="py-3 px-4 text-center font-bold text-muted-foreground uppercase tracking-wider text-[11px]">
                    {t('Actions', 'الإجراءات')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filteredItems.map((s) => (
                  <tr
                    key={s.id}
                    className="hover:bg-muted/30 transition-colors group"
                  >
                    {/* Schedule / Customer */}
                    <td className="py-3.5 px-4 max-w-72">
                      <div className="font-bold text-foreground text-sm tracking-tight flex items-center gap-1.5">
                        <span>{s.title}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-muted-foreground text-xs font-medium mt-0.5">
                        <Building2 size={13} className="shrink-0 text-muted-foreground/70" />
                        <span>{s.customerName}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground/80 mt-1">
                        <Calendar size={12} className="shrink-0" />
                        <span>
                          {s.startDate} &rarr; {s.endDate || t('No end date', 'مستمر')}
                        </span>
                      </div>
                    </td>

                    {/* Frequency */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {getFrequencyBadge(s.frequency)}
                    </td>

                    {/* Amount */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-mono font-bold text-foreground text-sm">
                        {parseFloat(s.totalAmount).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </div>
                      <span className="text-[10px] font-bold text-muted-foreground uppercase">
                        {s.currency}
                      </span>
                    </td>

                    {/* Next Run */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {s.nextRun ? (
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                          <Clock size={13} className="text-primary shrink-0" />
                          <span>{s.nextRun}</span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {getStatusBadge(s.status, s.retryAt)}
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {/* History Button */}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8.5 px-2.5 rounded-xl border border-border hover:bg-muted text-xs font-semibold cursor-pointer shrink-0"
                          title="Execution history"
                          aria-label={`History for ${s.title}`}
                          onClick={() => {
                            setHistoryId(s.id);
                            setHistoryPage(1);
                          }}
                        >
                          <History size={14} className="text-muted-foreground" />
                        </Button>

                        {/* Pause / Resume Button */}
                        {['ACTIVE', 'PAUSED'].includes(s.status) && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8.5 px-2.5 rounded-xl border border-border hover:bg-muted text-xs font-semibold cursor-pointer shrink-0"
                            title={s.status === 'ACTIVE' ? 'Pause schedule' : 'Resume schedule'}
                            aria-label={s.status === 'ACTIVE' ? 'Pause schedule' : 'Resume schedule'}
                            disabled={!canEdit || busy}
                            onClick={() =>
                              void mutate(`/${s.id}/state`, {
                                action: s.status === 'ACTIVE' ? 'pause' : 'resume',
                              })
                            }
                          >
                            {s.status === 'ACTIVE' ? (
                              <Pause size={14} className="text-amber-600 dark:text-amber-400" />
                            ) : (
                              <Play size={14} className="text-emerald-600 dark:text-emerald-400" />
                            )}
                          </Button>
                        )}

                        {/* Cancel Button */}
                        {['ACTIVE', 'PAUSED'].includes(s.status) && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8.5 px-2.5 rounded-xl border border-border text-destructive hover:bg-destructive/10 text-xs font-semibold cursor-pointer shrink-0"
                            title="Cancel schedule"
                            aria-label="Cancel schedule"
                            disabled={!canEdit || busy}
                            onClick={async () => {
                              const confirmed = await showAlert.confirm(
                                t('Cancel this recurring schedule?', 'هل أنت متأكد من إلغاء جدول الفواتير الدورية هذا؟'),
                                t('Existing generated invoices will remain unchanged.', 'الفواتير التي تم إنشاؤها مسبقاً ستبقى بدون أي تغيير.')
                              );
                              if (confirmed) {
                                await mutate(`/${s.id}/state`, { action: 'cancel' });
                              }
                            }}
                          >
                            <X size={14} />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}

                {/* Empty State */}
                {!filteredItems.length && (
                  <tr>
                    <td colSpan={6} className="py-12 px-4 text-center">
                      <div className="flex flex-col items-center justify-center max-w-sm mx-auto space-y-3">
                        <div className="w-12 h-12 rounded-2xl bg-muted/50 border border-border flex items-center justify-center text-muted-foreground">
                          <Repeat size={24} />
                        </div>
                        <h3 className="font-bold text-foreground text-sm">
                          {schedules.isLoading
                            ? t('Loading schedules...', 'جاري تحميل الجداول...')
                            : t('No recurring schedules found', 'لا توجد جداول فواتير دورية')}
                        </h3>
                        <p className="text-xs text-muted-foreground text-center">
                          {schedules.isLoading
                            ? t('Fetching data from Riyadh servers...', 'جاري جلب البيانات...')
                            : t(
                                'Create a schedule to automate routine billing and retainer invoices effortlessly.',
                                'أنشئ جدولاً لتوليد الفواتير الدورية وعقود الصيانة تلقائياً.'
                              )}
                        </p>
                        {!schedules.isLoading && canEdit && (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={handleCreateOpen}
                            className="h-8.5 px-4 text-xs font-bold rounded-xl mt-2 cursor-pointer"
                          >
                            <Plus size={14} />
                            <span>New Schedule</span>
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Schedules Pagination */}
        <Pager
          page={page}
          total={schedules.data?.total || 0}
          setPage={setPage}
          busy={schedules.isFetching || busy}
          pageSize={25}
        />
      </div>

      {/* 5. Execution History Dialog (Executive & Clean) */}
      <Dialog
        open={!!historyId}
        onOpenChange={(open) => {
          if (!open) setHistoryId('');
        }}
      >
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-hidden flex flex-col p-0 rounded-2xl border border-border shadow-xl">
          <DialogHeader className="p-5 pb-3 border-b border-border bg-card">
            <div className="flex items-center justify-between">
              <div>
                <DialogTitle className="text-base font-bold text-foreground flex items-center gap-2">
                  <History size={17} className="text-primary" />
                  <span>{t('Schedule Execution History', 'سجل تشغيل الجدول')}</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Asia/Riyadh &bull; {t('Historical automated draft invoice generation runs', 'سجل عمليات التوليد التلقائي لمسودات الفواتير')}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto">
            {history.isError ? (
              <div role="alert" className="p-6 text-center text-xs text-destructive font-semibold">
                {getErrorMessage(history.error)}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-xs">
                  <thead className="bg-muted/40 border-b border-border">
                    <tr>
                      <th className="py-2.5 px-4 text-left rtl:text-right font-bold text-muted-foreground uppercase text-[11px]">
                        {t('Scheduled Date', 'التاريخ المجدول')}
                      </th>
                      <th className="py-2.5 px-4 text-left rtl:text-right font-bold text-muted-foreground uppercase text-[11px]">
                        {t('Result', 'النتيجة')}
                      </th>
                      <th className="py-2.5 px-4 text-center font-bold text-muted-foreground uppercase text-[11px]">
                        {t('Attempts', 'المحاولات')}
                      </th>
                      <th className="py-2.5 px-4 text-left rtl:text-right font-bold text-muted-foreground uppercase text-[11px]">
                        {t('Invoice / Error', 'الفاتورة / الخطأ')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {history.data?.items.map((r) => (
                      <tr key={r.id} className="hover:bg-muted/20">
                        {/* Scheduled Date */}
                        <td className="py-3 px-4 font-mono font-bold text-xs text-foreground whitespace-nowrap">
                          {r.scheduledDate}
                        </td>

                        {/* Result */}
                        <td className="py-3 px-4">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border',
                              r.status === 'SUCCEEDED'
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                : r.status === 'FAILED'
                                ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                            )}
                          >
                            {r.status}
                          </span>
                          <p className="text-[10px] text-muted-foreground mt-0.5">
                            {new Date(r.executedAt).toLocaleString('en-GB', {
                              timeZone: 'Asia/Riyadh',
                            })}
                          </p>
                        </td>

                        {/* Attempts */}
                        <td className="py-3 px-4 text-center font-mono font-bold text-xs">
                          {r.attempts}
                        </td>

                        {/* Invoice Link or Error */}
                        <td className="py-3 px-4 max-w-64 break-words">
                          {r.invoiceId ? (
                            <Link
                              className="text-xs text-primary font-bold hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                              href={`/finance/invoices/${r.invoiceId}`}
                              target="_blank"
                            >
                              <Receipt size={13} className="shrink-0" />
                              <span>{r.invoiceNumber || t('View Invoice', 'عرض الفاتورة')}</span>
                              <ExternalLink size={11} className="shrink-0" />
                            </Link>
                          ) : (
                            <span className="text-xs text-destructive font-medium">
                              {r.error || t('No details available', 'لا توجد تفاصيل')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}

                    {!history.data?.items.length && (
                      <tr>
                        <td colSpan={4} className="py-10 text-center text-muted-foreground text-xs">
                          {history.isLoading
                            ? t('Loading history...', 'جاري تحميل السجل...')
                            : t('No execution runs recorded yet.', 'لا توجد عمليات تشغيل مسجلة بعد.')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* History Pagination */}
          <Pager
            page={historyPage}
            total={history.data?.total || 0}
            setPage={setHistoryPage}
            busy={history.isFetching}
            pageSize={20}
          />
        </DialogContent>
      </Dialog>
    </main>
  );
}
