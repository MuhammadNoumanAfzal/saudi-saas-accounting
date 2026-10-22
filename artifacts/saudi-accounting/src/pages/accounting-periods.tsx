import { useRef, useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { customFetch, useGetCurrentSession } from '@workspace/api-client-react';
import { Button } from '@/components/ui/button';
import { 
  Sheet, 
  SheetContent, 
  SheetHeader, 
  SheetTitle, 
  SheetDescription 
} from '@/components/ui/sheet';
import { getErrorMessage } from '@/lib/form-errors';
import { exactReportAmount } from '@/lib/report-money';
import { useTranslation, cn } from '@/lib/utils';
import { 
  CalendarRange, 
  Calendar, 
  Building2, 
  CheckCircle2, 
  AlertCircle, 
  ShieldAlert, 
  Clock, 
  LockKeyhole, 
  Unlock, 
  Plus, 
  RefreshCw, 
  X, 
  ChevronLeft, 
  ChevronRight, 
  SlidersHorizontal, 
  Layers, 
  FileText, 
  RotateCcw, 
  ShieldCheck, 
  History, 
  Sparkles,
  Info
} from 'lucide-react';

type Period = { 
  id: string; 
  name: string; 
  start_date: string; 
  end_date: string; 
  status: 'OPEN' | 'REVIEWED' | 'CLOSED'; 
  version: number; 
  branch_id: string | null; 
};

type Event = { 
  id: string; 
  action: string; 
  actor_id: string; 
  actor_role: string; 
  reason: string; 
  created_at: string; 
  version: number; 
};

type Detail = { 
  period: Period; 
  history: { items: Event[]; total: number }; 
  checklist: { 
    unreconciled: { currency: string; count: number; balance: string }[]; 
    failedZatca: number; 
    uncertainZatca: number; 
    failedRecurring: number; 
    draftJournals: number; 
    legacyJournals: number; 
  }; 
};

export function AccountingPeriodsPage() {
  const { data: session } = useGetCurrentSession();
  const org = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';
  const member = session?.organizations?.find((o) => o.organization.id === org);
  const role = member?.role || '';
  const branch = !['owner', 'admin'].includes(role) && member?.branchId 
    ? member.branchId 
    : session?.preferences?.currentBranchId || '';

  return org ? (
    <AccountingPeriodsWorkspace 
      key={`${org}:${branch}`} 
      org={org} 
      branch={branch} 
      role={role} 
      allowAll={['owner', 'admin'].includes(role) || !member?.branchId} 
    />
  ) : (
    <div className="p-12 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-2">
      <RefreshCw size={18} className="animate-spin text-primary" />
      <span>Loading organization...</span>
    </div>
  );
}

export function AccountingPeriodsWorkspace({
  org,
  branch,
  role,
  allowAll,
}: {
  org: string;
  branch: string;
  role: string;
  allowAll: boolean;
}) {
  const { t, isRtl } = useTranslation();
  const client = useQueryClient();
  const [scope, setScope] = useState(branch || 'all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState('');
  const [historyPage, setHistoryPage] = useState(1);

  // Create form modal state
  const [createSheetOpen, setCreateSheetOpen] = useState(false);
  const [name, setName] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [reason, setReason] = useState('');
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const retry = useRef({ signature: '', key: '' });
  const prefix = ['accounting-periods', org, scope];
  const base = `/api/organizations/${org}/accounting/periods`;
  const params = `branchId=${scope}&pageSize=25`;
  const headers: Record<string, string> = scope === 'all' ? {} : { 'X-Branch-Id': scope };

  const request = <T,>(path: string, signal?: AbortSignal) =>
    customFetch<T>(base + path, { responseType: 'json', headers, signal });

  const list = useQuery({
    queryKey: [...prefix, 'list', page],
    queryFn: ({ signal }) => request<{ items: Period[]; total: number }>(`?${params}&page=${page}`, signal),
    staleTime: 15000,
    refetchOnWindowFocus: false,
  });

  const detail = useQuery({
    queryKey: [...prefix, 'detail', selected, historyPage],
    queryFn: ({ signal }) => request<Detail>(`/${selected}?${params}&page=${historyPage}`, signal),
    enabled: !!selected,
    staleTime: 10000,
    refetchOnWindowFocus: false,
  });

  const normalizedRole = role.toLowerCase();
  const createAllowed = ['owner', 'accountant', 'admin'].includes(normalizedRole);

  const action = async (kind: 'create' | 'review' | 'close' | 'reopen') => {
    if (busy) return;
    const body =
      kind === 'create'
        ? { name, startDate: start, endDate: end, reason }
        : { version: detail.data?.period.version, reason, acknowledgeWarnings: ack };

    const signature = JSON.stringify({ org, scope, kind, selected, body });
    if (retry.current.signature !== signature) {
      retry.current = { signature, key: crypto.randomUUID() };
    }

    setBusy(true);
    setError('');
    try {
      const result = await customFetch<Period>(
        base + (kind === 'create' ? '' : `/${selected}/${kind}`) + `?${params}`,
        {
          method: 'POST',
          responseType: 'json',
          headers: {
            ...headers,
            'Content-Type': 'application/json',
            'Idempotency-Key': retry.current.key,
          },
          body: JSON.stringify(body),
        }
      );
      retry.current = { signature: '', key: '' };
      setCreateSheetOpen(false);
      setName('');
      setStart('');
      setEnd('');
      setReason('');
      setAck(false);
      setSelected(result.id);
      setHistoryPage(1);
      await client.invalidateQueries({ queryKey: prefix });
      await client.invalidateQueries({ queryKey: ['journal-period', org] });
    } catch (e) {
      setError(getErrorMessage(e, t('Period action failed. Refresh and retry; no partial changes were saved.', 'فشلت العملية. يرجى التحديث وإعادة المحاولة.')));
    } finally {
      setBusy(false);
    }
  };

  const periods = list.data?.items || [];
  const totalRecords = list.data?.total || 0;

  // KPI Calculations
  const kpis = useMemo(() => {
    const openCount = periods.filter((p) => p.status === 'OPEN').length;
    const reviewedCount = periods.filter((p) => p.status === 'REVIEWED').length;
    const closedCount = periods.filter((p) => p.status === 'CLOSED').length;
    return {
      total: totalRecords || periods.length,
      open: openCount,
      reviewed: reviewedCount,
      closed: closedCount,
    };
  }, [periods, totalRecords]);

  const p = detail.data?.period;
  const c = detail.data?.checklist;
  const isOwnerOrAdmin = ['owner', 'admin'].includes(normalizedRole);
  const isAccountant = normalizedRole === 'accountant' || isOwnerOrAdmin;
  const actionable =
    p &&
    ((p.status === 'OPEN' && isAccountant) ||
      (p.status === 'REVIEWED' && isOwnerOrAdmin) ||
      (p.status === 'CLOSED' && isOwnerOrAdmin));

  const warnings =
    !!c &&
    (c.unreconciled.length > 0 ||
      !!(c.failedZatca || c.uncertainZatca || c.failedRecurring || c.draftJournals || c.legacyJournals));

  return (
    <main className="max-w-7xl mx-auto p-4 md:p-6 space-y-5 fade-up pb-12">
      {/* 1. Executive Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-card border border-border shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20 shadow-xs">
            <CalendarRange className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-foreground">
                {t('Accounting Periods', 'الفترات المحاسبية')}
              </h1>
              <span className="hidden sm:inline-block text-[11px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-md border border-primary/20">
                {isRtl ? 'إقفال الحسابات والرقابة' : 'Period Control & Audit'}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">
              {t(
                'Define, review, lock, and audit financial periods. Postings are only permitted within open periods.',
                'تعريف ومراجعة وإقفال الفترات المالية وتدقيق القيود. يسمح بالترحيل فقط في الفترات المفتوحة.'
              )}
            </p>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={list.isFetching}
            onClick={() => void client.invalidateQueries({ queryKey: prefix })}
            className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-muted text-foreground transition-all text-xs font-semibold cursor-pointer shrink-0 flex items-center gap-1.5 shadow-xs"
            title={t('Refresh', 'تحديث')}
          >
            <RefreshCw className={cn('w-3.5 h-3.5 text-muted-foreground', list.isFetching && 'animate-spin text-primary')} />
            <span>{t('Refresh', 'تحديث')}</span>
          </Button>

          {createAllowed && (
            <Button
              type="button"
              disabled={busy}
              onClick={() => {
                setCreateSheetOpen(true);
                setError('');
                setReason('');
              }}
              className="h-9 px-4 rounded-xl btn-primary shadow-xs hover:shadow-sm transition-all text-xs font-semibold cursor-pointer shrink-0 flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{t('New Period', 'فترة جديدة')}</span>
            </Button>
          )}
        </div>
      </div>

      {/* 2. Executive KPI Cards */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="p-4 rounded-xl bg-card border border-border shadow-xs hover:shadow-sm transition-all">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold">
            <span>{t('Total Periods', 'إجمالي الفترات')}</span>
            <div className="w-7 h-7 rounded-lg bg-muted flex items-center justify-center">
              <Layers className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold font-mono text-foreground mt-2 tabular-nums">
            {kpis.total}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {t('Defined fiscal periods', 'الفترات المالية المعرفة')}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-card border border-emerald-500/20 shadow-xs hover:shadow-sm transition-all">
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
            <span>{t('Open Periods', 'الفترات المفتوحة')}</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-2 tabular-nums">
            {kpis.open}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {t('Accepting posted entries', 'تقبل ترحيل القيود اليومية')}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-card border border-amber-500/20 shadow-xs hover:shadow-sm transition-all">
          <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 text-xs font-semibold">
            <span>{t('Reviewed Periods', 'فترات قيد المراجعة')}</span>
            <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center">
              <Clock className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-2 tabular-nums">
            {kpis.reviewed}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {t('Pending final owner lock', 'بانتظار إقفال المالك النهائي')}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-card border border-slate-500/20 shadow-xs hover:shadow-sm transition-all">
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 text-xs font-semibold">
            <span>{t('Closed Periods', 'الفترات المقفلة')}</span>
            <div className="w-7 h-7 rounded-lg bg-slate-500/10 flex items-center justify-center">
              <LockKeyhole className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-bold font-mono text-slate-600 dark:text-slate-400 mt-2 tabular-nums">
            {kpis.closed}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {t('Locked & audited', 'محكمة ومقفلة بالكامل')}
          </p>
        </div>
      </div>

      {/* 3. Scope & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-card border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center shrink-0 text-muted-foreground">
            <Building2 className="w-4 h-4" />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <span className="text-xs font-semibold text-foreground">
              {t('Accounting Scope:', 'نطاق المحاسبة:')}
            </span>
            <select
              className="h-8.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
              value={scope}
              disabled={busy}
              onChange={(e) => {
                setScope(e.target.value);
                setPage(1);
                setSelected('');
                setCreateSheetOpen(false);
                setError('');
                setReason('');
                setAck(false);
              }}
            >
              {branch && <option value={branch}>{t('Current Branch', 'الفرع الحالي')}</option>}
              {allowAll && <option value="all">{t('Organization-wide (All Branches)', 'على مستوى المنشأة بالكامل')}</option>}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground bg-muted/50 px-3 py-1.5 rounded-lg border border-border/60">
          <Info size={13} className="text-primary shrink-0" />
          <span>{t('Posting to ledger is blocked if no open period matches transaction date.', 'يتم رفض القيود اليومية إذا لم يكن تاريخ القيد ضمن فترة مفتوحة.')}</span>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="p-3.5 px-4 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-semibold flex items-center gap-2.5 shadow-xs"
        >
          <AlertCircle size={16} className="shrink-0" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {/* 4. Main Periods Table Card */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 bg-muted/20">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <CalendarRange size={16} />
            </div>
            <div>
              <h2 className="font-bold text-foreground text-sm">
                {t('Defined Accounting Periods', 'الفترات المحاسبية المعرفة')}
              </h2>
              <p className="text-xs text-muted-foreground">
                {totalRecords} {t('records found', 'سجل متوفر')} &bull; {t('Page', 'صفحة')} {page}
              </p>
            </div>
          </div>
        </div>

        {list.isPending ? (
          <div role="status" className="p-16 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-2">
            <RefreshCw size={20} className="animate-spin text-primary" />
            <span>{t('Loading accounting periods...', 'جاري تحميل الفترات المحاسبية...')}</span>
          </div>
        ) : list.isError ? (
          <div role="alert" className="p-8 text-center text-xs text-destructive flex flex-col items-center justify-center gap-2">
            <AlertCircle size={22} />
            <span>{getErrorMessage(list.error, t('Periods could not be loaded.', 'تعذر تحميل الفترات المحاسبية.'))}</span>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/40 border-b border-border text-left rtl:text-right">
                  <tr>
                    <th className="px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px]">
                      {t('Period Name', 'اسم الفترة')}
                    </th>
                    <th className="px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px]">
                      {t('Date Range', 'نطاق التواريخ')}
                    </th>
                    <th className="px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px]">
                      {t('Scope', 'النطاق')}
                    </th>
                    <th className="px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px]">
                      {t('Status', 'الحالة')}
                    </th>
                    <th className="px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px] text-end">
                      {t('Action', 'الإجراء')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {periods.map((row) => {
                    const isRowSelected = selected === row.id;
                    return (
                      <tr
                        key={row.id}
                        className={cn(
                          'hover:bg-muted/30 transition-colors',
                          isRowSelected && 'bg-primary/5'
                        )}
                      >
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-foreground text-xs bg-muted/60 px-2.5 py-1 rounded-md border border-border">
                              {row.name}
                            </span>
                            <span className="text-[10px] text-muted-foreground font-mono">
                              v{row.version}
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 text-foreground font-mono text-xs">
                            <Calendar size={13} className="text-muted-foreground" />
                            <span>{String(row.start_date).slice(0, 10)}</span>
                            <span className="text-muted-foreground">&rarr;</span>
                            <span>{String(row.end_date).slice(0, 10)}</span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-muted text-foreground border border-border">
                            <Building2 size={11} className="text-muted-foreground" />
                            {row.branch_id ? t('Branch', 'فرع') : t('Organization', 'المنشأة')}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border',
                              row.status === 'OPEN' &&
                                'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
                              row.status === 'REVIEWED' &&
                                'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
                              row.status === 'CLOSED' &&
                                'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                            )}
                          >
                            {row.status === 'OPEN' ? (
                              <CheckCircle2 size={12} />
                            ) : row.status === 'REVIEWED' ? (
                              <Clock size={12} />
                            ) : (
                              <LockKeyhole size={12} />
                            )}
                            <span>{row.status}</span>
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-end whitespace-nowrap">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() => {
                              setSelected(row.id);
                              setHistoryPage(1);
                              setCreateSheetOpen(false);
                              setReason('');
                              setAck(false);
                              setError('');
                            }}
                            className={cn(
                              'h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-all',
                              isRowSelected
                                ? 'bg-primary text-primary-foreground border-primary hover:bg-primary/90'
                                : 'bg-card hover:bg-muted text-foreground border-border'
                            )}
                          >
                            <SlidersHorizontal size={13} />
                            <span>{t('Review & Audit', 'مراجعة وتدقيق')}</span>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}

                  {!periods.length && (
                    <tr>
                      <td colSpan={5} className="py-16 text-center text-xs text-muted-foreground">
                        <div className="flex flex-col items-center justify-center gap-2 max-w-md mx-auto">
                          <CalendarRange className="w-10 h-10 text-muted-foreground/40" />
                          <p className="font-semibold text-foreground text-sm">
                            {t('No accounting periods defined', 'لا توجد فترات محاسبية معرفة')}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t(
                              'Financial journal entries cannot be posted until an open period covering your transaction dates is created.',
                              'لا يمكن ترحيل قيود اليومية حتى يتم إنشاء فترة مفتوحة تغطي تواريخ معاملاتك.'
                            )}
                          </p>
                          {createAllowed && (
                            <Button
                              type="button"
                              onClick={() => {
                                setCreateSheetOpen(true);
                                setError('');
                              }}
                              className="mt-2 h-8.5 px-3.5 rounded-lg btn-primary text-xs font-semibold cursor-pointer"
                            >
                              <Plus className="w-4 h-4 mr-1" />
                              {t('Create First Period', 'تعريف أول فترة')}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalRecords > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-border bg-muted/20 text-xs">
                <span className="text-muted-foreground">
                  {t('Showing page', 'عرض صفحة')} <strong className="text-foreground">{page}</strong> &bull; {totalRecords} {t('total periods', 'فترة')}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page === 1 || list.isFetching}
                    onClick={() => setPage(page - 1)}
                    className="h-8 px-2.5 rounded-lg border border-border bg-card hover:bg-muted text-foreground text-xs cursor-pointer flex items-center gap-1"
                  >
                    <ChevronLeft size={14} />
                    <span>{t('Previous', 'السابق')}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page * 25 >= totalRecords || list.isFetching}
                    onClick={() => setPage(page + 1)}
                    className="h-8 px-2.5 rounded-lg border border-border bg-card hover:bg-muted text-foreground text-xs cursor-pointer flex items-center gap-1"
                  >
                    <span>{t('Next', 'التالي')}</span>
                    <ChevronRight size={14} />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* 5. Create Period Slide-over Sheet */}
      <Sheet open={createSheetOpen} onOpenChange={setCreateSheetOpen}>
        <SheetContent side="right" className="sm:max-w-xl overflow-y-auto p-6">
          <SheetHeader className="pb-4 border-b border-border text-left rtl:text-right">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Plus size={18} />
              </div>
              <div>
                <SheetTitle className="text-lg font-bold text-foreground">
                  {t('New Accounting Period', 'فترة محاسبية جديدة')}
                </SheetTitle>
                <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                  {t(
                    'Define a fiscal year or quarterly period. Journal postings require an active open period.',
                    'حدد السنة المالية أو الفترة الربع سنوية. تتطلب قيود اليومية فترة مفتوحة نشطة.'
                  )}
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          {error && (
            <div className="mt-4 p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-semibold flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form
            className="mt-5 space-y-4 text-left rtl:text-right"
            onSubmit={(e) => {
              e.preventDefault();
              void action('create');
            }}
          >
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1.5">
                {t('Period Name', 'اسم الفترة')} <span className="text-destructive">*</span>
              </label>
              <input
                className="h-9 w-full rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                placeholder={t('e.g. FY-2026 or Q1-2026', 'مثال: السنة المالية 2026 أو الربع الأول')}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={100}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  {t('Start Date', 'تاريخ البدء')} <span className="text-destructive">*</span>
                </label>
                <input
                  className="h-9 w-full rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                  type="date"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  {t('End Date', 'تاريخ الانتهاء')} <span className="text-destructive">*</span>
                </label>
                <input
                  className="h-9 w-full rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                  type="date"
                  min={start}
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1.5">
                {t('Definition Reason & Governance Justification', 'سبب الإنشاء والمسوغ النظامي')} <span className="text-destructive">*</span>
              </label>
              <textarea
                className="w-full rounded-xl border border-border bg-background p-3 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs min-h-[90px]"
                placeholder={t(
                  'State the governance justification (e.g., Annual Board fiscal calendar approval 2026). Minimum 5 characters.',
                  'اذكر المسوغ النظامي لاعتماد الفترة (مثال: اعتماد التقويم المالي من مجلس الإدارة 2026).'
                )}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                minLength={5}
                maxLength={1000}
              />
            </div>

            <div className="pt-3 border-t border-border flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCreateSheetOpen(false)}
                className="h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer"
              >
                {t('Cancel', 'إلغاء')}
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={busy || reason.trim().length < 5 || !name || !start || !end}
                className="h-9 px-5 rounded-xl btn-primary text-xs font-semibold cursor-pointer flex items-center gap-1.5"
              >
                {busy && <RefreshCw size={14} className="animate-spin" />}
                <span>{busy ? t('Creating...', 'جاري الإنشاء...') : t('Create Period', 'إنشاء الفترة')}</span>
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* 6. Period Review & Audit Slide-over Sheet */}
      <Sheet open={!!selected} onOpenChange={(open) => !open && setSelected('')}>
        <SheetContent side="right" className="sm:max-w-2xl overflow-y-auto p-6">
          <SheetHeader className="pb-4 border-b border-border text-left rtl:text-right">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <SlidersHorizontal size={18} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <SheetTitle className="text-lg font-bold text-foreground">
                      {p?.name || t('Period Audit', 'تدقيق الفترة')}
                    </SheetTitle>
                    {p && (
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border',
                          p.status === 'OPEN' &&
                            'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
                          p.status === 'REVIEWED' &&
                            'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
                          p.status === 'CLOSED' &&
                            'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                        )}
                      >
                        {p.status === 'OPEN' ? (
                          <CheckCircle2 size={11} />
                        ) : p.status === 'REVIEWED' ? (
                          <Clock size={11} />
                        ) : (
                          <LockKeyhole size={11} />
                        )}
                        <span>{p.status}</span>
                      </span>
                    )}
                  </div>
                  <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                    {p && (
                      <span className="font-mono">
                        {String(p.start_date).slice(0, 10)} &rarr; {String(p.end_date).slice(0, 10)} &bull; {p.branch_id ? t('Branch Scope', 'نطاق الفرع') : t('Organization Scope', 'نطاق المنشأة')} &bull; v{p.version}
                      </span>
                    )}
                  </SheetDescription>
                </div>
              </div>
            </div>
          </SheetHeader>

          {detail.isPending ? (
            <div className="p-16 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-2">
              <RefreshCw size={20} className="animate-spin text-primary" />
              <span>{t('Loading period checklist and audit history...', 'جاري تحميل قائمة التحقق وسجل التدقيق...')}</span>
            </div>
          ) : detail.isError ? (
            <div className="p-8 text-center text-xs text-destructive flex flex-col items-center justify-center gap-2">
              <AlertCircle size={22} />
              <span>{getErrorMessage(detail.error, t('Checklist could not be loaded.', 'تعذر تحميل قائمة التحقق.'))}</span>
            </div>
          ) : p && c ? (
            <div className="space-y-6 mt-5 text-left rtl:text-right">
              {/* Checklist Section Card */}
              <div className="p-4 rounded-xl bg-card border border-border shadow-xs space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-primary" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                      {t('Close Readiness Checklist', 'قائمة الجاهزية للإقفال')}
                    </h3>
                  </div>
                  <span
                    className={cn(
                      'text-[11px] font-bold px-2 py-0.5 rounded-full border',
                      warnings
                        ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300'
                        : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300'
                    )}
                  >
                    {warnings ? t('Warnings Detected', 'توجد تنبيهات') : t('All Clear', 'جاهز تماماً')}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div className="p-2.5 rounded-lg bg-muted/40 border border-border">
                    <div className="text-[11px] text-muted-foreground">{t('Failed ZATCA', 'فواتير زكاة فاشلة')}</div>
                    <div className={cn('text-base font-bold font-mono mt-0.5', c.failedZatca > 0 ? 'text-destructive' : 'text-foreground')}>
                      {c.failedZatca}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-muted/40 border border-border">
                    <div className="text-[11px] text-muted-foreground">{t('Uncertain ZATCA', 'فواتير غير مؤكدة')}</div>
                    <div className={cn('text-base font-bold font-mono mt-0.5', c.uncertainZatca > 0 ? 'text-amber-600' : 'text-foreground')}>
                      {c.uncertainZatca}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-muted/40 border border-border">
                    <div className="text-[11px] text-muted-foreground">{t('Failed Recurring', 'فواتير متكررة متعثرة')}</div>
                    <div className={cn('text-base font-bold font-mono mt-0.5', c.failedRecurring > 0 ? 'text-destructive' : 'text-foreground')}>
                      {c.failedRecurring}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-muted/40 border border-border">
                    <div className="text-[11px] text-muted-foreground">{t('Draft Journals', 'قيود يومية مسودة')}</div>
                    <div className={cn('text-base font-bold font-mono mt-0.5', c.draftJournals > 0 ? 'text-amber-600' : 'text-foreground')}>
                      {c.draftJournals}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-muted/40 border border-border">
                    <div className="text-[11px] text-muted-foreground">{t('Legacy Journals', 'قيود بحالة قديمة')}</div>
                    <div className={cn('text-base font-bold font-mono mt-0.5', c.legacyJournals > 0 ? 'text-amber-600' : 'text-foreground')}>
                      {c.legacyJournals}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-muted/40 border border-border">
                    <div className="text-[11px] text-muted-foreground">{t('Unreconciled Types', 'حسابات غير مسواة')}</div>
                    <div className={cn('text-base font-bold font-mono mt-0.5', c.unreconciled.length > 0 ? 'text-amber-600' : 'text-foreground')}>
                      {c.unreconciled.length}
                    </div>
                  </div>
                </div>

                {/* Unreconciled details */}
                {c.unreconciled.length > 0 && (
                  <div className="pt-2 border-t border-border/60 space-y-1.5">
                    <p className="text-[11px] font-semibold text-muted-foreground">
                      {t('Unreconciled Bank Movements:', 'حركات بنكية لم تتم تسويتها:')}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {c.unreconciled.map((u) => (
                        <span
                          key={u.currency}
                          className="px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-xs font-mono"
                        >
                          {u.count} {t('moves', 'حركة')} &bull; {exactReportAmount(u.balance)} {u.currency}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Action Form */}
              {actionable && (
                <div className="p-4 rounded-xl bg-card border border-primary/20 shadow-xs space-y-3.5">
                  <div className="flex items-center gap-2">
                    {p.status === 'OPEN' ? (
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                    ) : p.status === 'REVIEWED' ? (
                      <LockKeyhole className="w-4 h-4 text-amber-600" />
                    ) : (
                      <Unlock className="w-4 h-4 text-primary" />
                    )}
                    <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                      {p.status === 'OPEN'
                        ? t('Accountant Period Review', 'مراجعة المحاسب للفترة')
                        : p.status === 'REVIEWED'
                        ? t('Owner Period Closure', 'إقفال الفترة بواسطة المالك')
                        : t('Reopen Accounting Period', 'إعادة فتح الفترة المحاسبية')}
                    </h3>
                  </div>

                  <form
                    className="space-y-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void action(p.status === 'OPEN' ? 'review' : p.status === 'REVIEWED' ? 'close' : 'reopen');
                    }}
                  >
                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1">
                        {t('Mandatory Reason & Audit Log', 'سبب الإجراء وسجل التدقيق')} <span className="text-destructive">*</span>
                      </label>
                      <textarea
                        className="w-full rounded-xl border border-border bg-background p-3 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs min-h-[75px]"
                        placeholder={t('Enter mandatory audit reason (minimum 5 characters)...', 'أدخل سبب الإجراء الإلزامي للتدقيق...')}
                        minLength={5}
                        maxLength={1000}
                        required
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                      />
                    </div>

                    {p.status === 'REVIEWED' && warnings && (
                      <label className="flex gap-2.5 text-xs text-foreground items-start cursor-pointer p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700">
                        <input
                          type="checkbox"
                          className="mt-0.5"
                          checked={ack}
                          onChange={(e) => setAck(e.target.checked)}
                          required
                        />
                        <span>
                          {t(
                            'I acknowledge and accept the advisory checklist warnings above to proceed with period closure.',
                            'أقر وأتحمل مسؤولية التنبيهات الظاهرة في قائمة التحقق للمضي قدماً في إقفال الفترة.'
                          )}
                        </span>
                      </label>
                    )}

                    <Button
                      type="submit"
                      disabled={
                        busy ||
                        detail.isFetching ||
                        reason.trim().length < 5 ||
                        (p.status === 'REVIEWED' && warnings && !ack)
                      }
                      className={cn(
                        'w-full h-9 rounded-xl text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5 shadow-xs',
                        p.status === 'OPEN' && 'btn-primary',
                        p.status === 'REVIEWED' && 'bg-amber-600 hover:bg-amber-700 text-white',
                        p.status === 'CLOSED' && 'btn-primary'
                      )}
                    >
                      {busy ? (
                        <RefreshCw size={14} className="animate-spin" />
                      ) : p.status === 'OPEN' ? (
                        <CheckCircle2 size={15} />
                      ) : p.status === 'REVIEWED' ? (
                        <LockKeyhole size={15} />
                      ) : (
                        <Unlock size={15} />
                      )}
                      <span>
                        {busy
                          ? t('Saving...', 'جاري الحفظ...')
                          : p.status === 'OPEN'
                          ? t('Review Definition & Advance', 'اعتماد المراجعة وتمريرها للمالك')
                          : p.status === 'REVIEWED'
                          ? t('Close & Lock Period', 'إقفال وتأمين الفترة نهائياً')
                          : t('Reopen Period for Adjustments', 'إعادة فتح الفترة لإجراء تعديلات')}
                      </span>
                    </Button>
                  </form>
                </div>
              )}

              {/* Audit History Timeline */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-primary" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    {t('Audit Trail & Event History', 'سجل التدقيق وحركات الفترة')}
                  </h3>
                </div>

                <div className="divide-y divide-border/60 rounded-xl border border-border bg-card overflow-hidden">
                  {detail.data?.history.items.map((event) => (
                    <div key={event.id} className="p-3.5 text-xs space-y-1.5 hover:bg-muted/20 transition-colors">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-foreground bg-muted px-2 py-0.5 rounded text-[11px]">
                            {event.action}
                          </span>
                          <span className="text-muted-foreground text-[11px] font-semibold">
                            {event.actor_role}
                          </span>
                        </div>
                        <time className="text-[11px] text-muted-foreground font-mono">
                          {new Date(event.created_at).toLocaleString('en-GB', { timeZone: 'Asia/Riyadh' })} / Riyadh
                        </time>
                      </div>
                      <p className="text-foreground text-xs break-words">{event.reason}</p>
                      <div className="text-[10px] text-muted-foreground font-mono flex items-center justify-between pt-1">
                        <span>Actor: {event.actor_id}</span>
                        <span>Version {event.version}</span>
                      </div>
                    </div>
                  ))}

                  {!detail.data?.history.items.length && (
                    <div className="p-6 text-center text-xs text-muted-foreground">
                      {t('No history events recorded.', 'لا توجد حركات مسجلة.')}
                    </div>
                  )}
                </div>

                {/* History Pagination */}
                {Number(detail.data?.history.total || 0) > 25 && (
                  <div className="flex items-center justify-end gap-2 text-xs pt-1">
                    <span className="text-muted-foreground text-[11px]">
                      {detail.data?.history.total} {t('events', 'حركة')}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={historyPage === 1 || detail.isFetching}
                      onClick={() => setHistoryPage(historyPage - 1)}
                      className="h-7 w-7 p-0 rounded-lg border border-border"
                    >
                      <ChevronLeft size={13} />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={historyPage * 25 >= (detail.data?.history.total || 0) || detail.isFetching}
                      onClick={() => setHistoryPage(historyPage + 1)}
                      className="h-7 w-7 p-0 rounded-lg border border-border"
                    >
                      <ChevronRight size={13} />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </main>
  );
}
