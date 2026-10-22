import { useEffect, useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'wouter';
import { customFetch, useGetCurrentSession } from '@workspace/api-client-react';
import { Button } from '@/components/ui/button';
import { 
  Sheet, 
  SheetContent, 
  SheetHeader, 
  SheetTitle, 
  SheetDescription 
} from '@/components/ui/sheet';
import { PlanGate } from '@/components/plan-gate';
import { ApprovalPanel } from '@/components/accounting/approval-panel';
import { getErrorMessage } from '@/lib/form-errors';
import { exactReportAmount } from '@/lib/report-money';
import { useTranslation, cn } from '@/lib/utils';
import { 
  CheckCheck, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  XCircle, 
  ShieldCheck, 
  Settings, 
  Inbox, 
  ChevronLeft, 
  ChevronRight, 
  RefreshCw, 
  Search, 
  SlidersHorizontal, 
  FileText, 
  BookOpen, 
  Layers, 
  Plus, 
  X, 
  Check, 
  Building2, 
  DollarSign, 
  Users, 
  ShieldAlert,
  Lock,
  ArrowRight
} from 'lucide-react';

type Policy = { 
  kind: 'BILL' | 'JOURNAL'; 
  currency: string; 
  threshold: string; 
  approver_ids: string[]; 
  prevent_self: boolean; 
  enabled: boolean; 
  version: number; 
};

type Item = { 
  id: string; 
  document_id: string; 
  kind: 'BILL' | 'JOURNAL'; 
  number: string; 
  amount: string; 
  currency: string; 
  status: string; 
  created_at: string; 
};

export function ApprovalsPage() {
  const { data: session } = useGetCurrentSession();
  const org = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';
  const member = session?.organizations?.find((o) => o.organization.id === org);
  const role = member?.role || '';
  const branch = !['owner', 'admin'].includes(role) && member?.branchId 
    ? member.branchId 
    : session?.preferences?.currentBranchId || '';

  return org ? (
    <PlanGate organizationId={org} moduleKey="accounting" feature="approval_workflows">
      <ApprovalsWorkspace 
        key={`${org}:${branch}`} 
        org={org} 
        branch={branch} 
        actor={session?.user?.id || ''} 
        role={role} 
      />
    </PlanGate>
  ) : (
    <div className="p-12 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-2">
      <RefreshCw size={18} className="animate-spin text-primary" />
      <span>Loading organization...</span>
    </div>
  );
}

export function ApprovalsWorkspace({
  org,
  branch,
  actor,
  role,
}: {
  org: string;
  branch: string;
  actor: string;
  role: string;
}) {
  const { t, isRtl } = useTranslation();
  const client = useQueryClient();
  const prefix = ['approvals', org, branch];
  const base = `/api/organizations/${org}/approvals`;
  const headers: Record<string, string> = branch ? { 'X-Branch-Id': branch } : {};

  const [tab, setTab] = useState<'inbox' | 'rules'>('inbox');
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [selected, setSelected] = useState<Item | null>(null);

  // Policy configuration form state
  const [kind, setKind] = useState<'BILL' | 'JOURNAL'>('BILL');
  const [currency, setCurrency] = useState('SAR');
  const [threshold, setThreshold] = useState('0.00');
  const [ids, setIds] = useState<string[]>([]);
  const [self, setSelf] = useState(true);
  const [enabled, setEnabled] = useState(true);
  const [approverPage, setApproverPage] = useState(1);
  const [rulePage, setRulePage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canConfigure = ['owner', 'admin'].includes(role.toLowerCase());

  useEffect(() => {
    const timer = setTimeout(() => {
      setTerm(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const request = <T,>(path: string, signal?: AbortSignal) =>
    customFetch<T>(base + path, { responseType: 'json', headers, signal });

  const list = useQuery({
    queryKey: [...prefix, 'inbox', status, page, term],
    queryFn: ({ signal }) =>
      request<{ items: Item[]; total: number }>(`?status=${status}&page=${page}&search=${encodeURIComponent(term)}`, signal),
    enabled: tab === 'inbox',
    staleTime: 15000,
    refetchOnWindowFocus: false,
  });

  const policies = useQuery({
    queryKey: [...prefix, 'policies', rulePage],
    queryFn: ({ signal }) => request<{ items: Policy[]; total: number }>(`/policies?page=${rulePage}`, signal),
    enabled: tab === 'rules',
    staleTime: 30000,
  });

  const approvers = useQuery({
    queryKey: [...prefix, 'approvers', approverPage],
    queryFn: ({ signal }) =>
      request<{ items: { id: string; display_name: string; email: string; role: string }[]; total: number }>(
        `/approvers?page=${approverPage}`,
        signal
      ),
    enabled: tab === 'rules' && canConfigure,
    staleTime: 30000,
  });

  const savePolicy = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await customFetch(base + '/policies', {
        method: 'PUT',
        responseType: 'json',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, currency, threshold, approverIds: ids, preventSelf: self, enabled }),
      });
      await client.invalidateQueries({ queryKey: prefix });
      await client.invalidateQueries({ queryKey: ['document-approval', org, branch] });
    } catch (e) {
      setError(getErrorMessage(e, t('Approval rule could not be saved.', 'تعذر حفظ قاعدة الاعتماد.')));
    } finally {
      setBusy(false);
    }
  };

  const inboxItems = list.data?.items || [];
  const totalInbox = list.data?.total || 0;

  return (
    <main className="max-w-7xl mx-auto p-4 md:p-6 space-y-5 fade-up pb-12">
      {/* 1. Executive Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-card border border-border shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20 shadow-xs">
            <CheckCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-foreground">
                {t('Approvals & Governance', 'الموافقات والحوكمة')}
              </h1>
              <span className="hidden sm:inline-block text-[11px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-md border border-primary/20">
                {isRtl ? 'الرقابة الثنائية' : 'Dual-Control'}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">
              {t(
                'Review and authorize purchase bills and manual journal entries exceeding governance thresholds.',
                'مراجعة واعتماد فواتير الشراء وقيود اليومية اليدوية التي تتجاوز السقوف المالية المحددة.'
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
            disabled={list.isFetching || policies.isFetching}
            onClick={() => void client.invalidateQueries({ queryKey: prefix })}
            className="h-9 px-3 rounded-xl border border-border bg-card hover:bg-muted text-foreground transition-all text-xs font-semibold cursor-pointer shrink-0 flex items-center gap-1.5 shadow-xs"
            title={t('Refresh', 'تحديث')}
          >
            <RefreshCw
              className={cn(
                'w-3.5 h-3.5 text-muted-foreground',
                (list.isFetching || policies.isFetching) && 'animate-spin text-primary'
              )}
            />
            <span>{t('Refresh', 'تحديث')}</span>
          </Button>
        </div>
      </div>

      {/* 2. Executive View Tabs */}
      <div className="flex items-center justify-between border-b border-border/80 pb-3">
        <div className="inline-flex p-1 rounded-xl bg-muted/60 border border-border/60">
          <button
            type="button"
            onClick={() => {
              setTab('inbox');
              setSelected(null);
            }}
            className={cn(
              'flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer select-none',
              tab === 'inbox'
                ? 'bg-card text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Inbox size={15} />
            <span>{t('Approval Inbox', 'صندوق الموافقات')}</span>
            {totalInbox > 0 && status === 'PENDING' && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500/10 text-amber-600 dark:text-amber-400 font-mono font-bold">
                {totalInbox}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setTab('rules');
              setSelected(null);
            }}
            className={cn(
              'flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer select-none',
              tab === 'rules'
                ? 'bg-card text-foreground shadow-xs border border-border/50'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Settings size={15} />
            <span>{t('Governance Rules', 'قواعد الحوكمة')}</span>
          </button>
        </div>
      </div>

      {/* Global Error Banner */}
      {error && (
        <div
          role="alert"
          className="p-3.5 px-4 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-semibold flex items-center gap-2.5 shadow-xs"
        >
          <AlertCircle size={16} className="shrink-0" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {/* TAB 1: INBOX */}
      {tab === 'inbox' && (
        <div className="space-y-4">
          {/* Filters Bar Card */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-card border border-border shadow-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <input
                className="h-9 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                placeholder={t('Search document number...', 'البحث برقم المستند...')}
                value={search}
                maxLength={100}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-semibold text-muted-foreground">
                {t('Status:', 'الحالة:')}
              </span>
              <select
                className="h-9 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                {['PENDING', 'APPROVED', 'REJECTED', 'INVALIDATED', 'ALL'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Inbox Table Card */}
          <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 bg-muted/20">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Inbox size={16} />
                </div>
                <div>
                  <h2 className="font-bold text-foreground text-sm">
                    {t('Approval Requests', 'طلبات الاعتماد')}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {totalInbox} {t('documents', 'مستند')} &bull; {status}
                  </p>
                </div>
              </div>
            </div>

            {list.isPending ? (
              <div
                role="status"
                className="p-16 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-2"
              >
                <RefreshCw size={20} className="animate-spin text-primary" />
                <span>{t('Loading approval requests...', 'جاري تحميل طلبات الاعتماد...')}</span>
              </div>
            ) : list.isError ? (
              <div
                role="alert"
                className="p-8 text-center text-xs text-destructive flex flex-col items-center justify-center gap-2"
              >
                <AlertCircle size={22} />
                <span>{getErrorMessage(list.error, t('Inbox could not be loaded.', 'تعذر تحميل الصندوق.'))}</span>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/40 border-b border-border text-left rtl:text-right">
                      <tr>
                        <th className="px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px]">
                          {t('Document', 'المستند')}
                        </th>
                        <th className="px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px]">
                          {t('Type', 'النوع')}
                        </th>
                        <th className="px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px] text-end">
                          {t('Amount', 'المبلغ')}
                        </th>
                        <th className="px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px]">
                          {t('Status', 'حالة الاعتماد')}
                        </th>
                        <th className="px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px]">
                          {t('Submitted', 'تاريخ التقديم')}
                        </th>
                        <th className="px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px] text-end">
                          {t('Action', 'الإجراء')}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {inboxItems.map((item) => {
                        const isBill = item.kind === 'BILL';
                        const linkHref = isBill
                          ? `/finance/bills/${item.document_id}`
                          : `/accounting/journal-entries/${item.document_id}`;
                        const isItemSelected = selected?.id === item.id;

                        return (
                          <tr
                            key={item.id}
                            className={cn(
                              'hover:bg-muted/30 transition-colors',
                              isItemSelected && 'bg-primary/5'
                            )}
                          >
                            <td className="px-5 py-3.5 whitespace-nowrap">
                              <Link
                                href={linkHref}
                                className="font-mono font-bold text-primary hover:underline flex items-center gap-1.5"
                              >
                                {isBill ? <FileText size={13} /> : <BookOpen size={13} />}
                                <span>{item.number}</span>
                              </Link>
                            </td>
                            <td className="px-5 py-3.5 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-muted text-foreground border border-border">
                                {isBill ? t('Purchase Bill', 'فاتورة مشتريات') : t('Journal Entry', 'قيد يومية')}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 text-end font-mono font-bold text-foreground tabular-nums whitespace-nowrap">
                              {exactReportAmount(item.amount)}{' '}
                              <span className="text-[10px] font-sans text-muted-foreground font-normal">
                                {item.currency}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 whitespace-nowrap">
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border',
                                  item.status === 'PENDING' &&
                                    'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
                                  item.status === 'APPROVED' &&
                                    'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
                                  item.status === 'REJECTED' &&
                                    'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
                                  item.status === 'INVALIDATED' &&
                                    'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                                )}
                              >
                                {item.status === 'PENDING' ? (
                                  <Clock size={11} />
                                ) : item.status === 'APPROVED' ? (
                                  <CheckCircle2 size={11} />
                                ) : item.status === 'REJECTED' ? (
                                  <XCircle size={11} />
                                ) : (
                                  <AlertCircle size={11} />
                                )}
                                <span>{item.status}</span>
                              </span>
                            </td>
                            <td className="px-5 py-3.5 whitespace-nowrap text-muted-foreground font-mono text-[11px]">
                              {new Date(item.created_at).toLocaleDateString()}
                            </td>
                            <td className="px-5 py-3.5 text-end whitespace-nowrap">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setSelected(item)}
                                className={cn(
                                  'h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-all',
                                  isItemSelected
                                    ? 'bg-primary text-primary-foreground border-primary hover:bg-primary/90'
                                    : 'bg-card hover:bg-muted text-foreground border-border'
                                )}
                              >
                                <SlidersHorizontal size={13} />
                                <span>{t('Review', 'مراجعة')}</span>
                              </Button>
                            </td>
                          </tr>
                        );
                      })}

                      {!inboxItems.length && (
                        <tr>
                          <td colSpan={6} className="py-16 text-center text-xs text-muted-foreground">
                            <div className="flex flex-col items-center justify-center gap-2 max-w-sm mx-auto">
                              <CheckCheck className="w-10 h-10 text-muted-foreground/40" />
                              <p className="font-semibold text-foreground text-sm">
                                {t('No approvals found', 'لا توجد طلبات اعتماد')}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {status === 'PENDING'
                                  ? t('All documents have been authorized or do not exceed governance thresholds.', 'جميع المستندات معتمدة ولا توجد مستندات معلقة.')
                                  : t('No documents matched the selected status and search criteria.', 'لا توجد مستندات تطابق معايير التصفية والبحث.')}
                              </p>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Controls */}
                {totalInbox > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-border bg-muted/20 text-xs">
                    <span className="text-muted-foreground">
                      {t('Showing page', 'عرض صفحة')} <strong className="text-foreground">{page}</strong> &bull; {totalInbox} {t('total records', 'سجل')}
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
                        disabled={page * 25 >= totalInbox || list.isFetching}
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

          {/* Slide-over Sheet for Reviewing Document Approval */}
          <Sheet open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
            <SheetContent side="right" className="sm:max-w-xl overflow-y-auto p-6">
              <SheetHeader className="pb-4 border-b border-border text-left rtl:text-right">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    {selected?.kind === 'BILL' ? <FileText size={18} /> : <BookOpen size={18} />}
                  </div>
                  <div>
                    <SheetTitle className="text-lg font-bold text-foreground">
                      {selected?.number}
                    </SheetTitle>
                    <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                      {selected?.kind === 'BILL' ? t('Purchase Bill', 'فاتورة مشتريات') : t('Journal Entry', 'قيد محاسبي')} &bull;{' '}
                      <span className="font-mono font-semibold text-foreground">
                        {selected?.amount} {selected?.currency}
                      </span>
                    </SheetDescription>
                  </div>
                </div>
              </SheetHeader>

              {selected && (
                <div className="mt-5">
                  <ApprovalPanel
                    key={selected.document_id}
                    org={org}
                    branch={branch}
                    actor={actor}
                    canApprove={['owner', 'admin', 'accountant'].includes(role.toLowerCase())}
                    kind={selected.kind}
                    id={selected.document_id}
                  />
                </div>
              )}
            </SheetContent>
          </Sheet>
        </div>
      )}

      {/* TAB 2: RULES */}
      {tab === 'rules' && (
        <div className="space-y-5">
          {/* Active Policies Cards */}
          <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 bg-muted/20">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <ShieldCheck size={16} />
                </div>
                <div>
                  <h2 className="font-bold text-foreground text-sm">
                    {t('Active Governance Policies', 'سياسات الحوكمة النشطة')}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {t('Thresholds and approver rosters enforcing dual authorization.', 'السقوف المالية وقوائم المعتمدين لتطبيق الرقابة الثنائية.')}
                  </p>
                </div>
              </div>
            </div>

            {policies.isPending ? (
              <div className="p-12 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-2">
                <RefreshCw size={20} className="animate-spin text-primary" />
                <span>{t('Loading policies...', 'جاري تحميل السياسات...')}</span>
              </div>
            ) : policies.isError ? (
              <div className="p-6 text-center text-xs text-destructive flex items-center justify-center gap-2">
                <AlertCircle size={16} />
                <span>{getErrorMessage(policies.error, t('Rules could not be loaded.', 'تعذر تحميل القواعد.'))}</span>
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {policies.data?.items.map((p) => (
                  <div
                    key={p.kind + p.currency}
                    className="p-4 px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-muted/20 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center shrink-0">
                        {p.kind === 'BILL' ? <FileText size={16} /> : <BookOpen size={16} />}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-foreground text-xs">
                            {p.kind === 'BILL' ? t('Purchase Bills', 'فواتير المشتريات') : t('Manual Journals', 'القيود اليدوية')}
                          </span>
                          <span
                            className={cn(
                              'text-[10px] font-bold px-2 py-0.5 rounded-full border',
                              p.enabled
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200'
                                : 'bg-muted text-muted-foreground border-border'
                            )}
                          >
                            {p.enabled ? t('Enabled', 'مفعل') : t('Disabled', 'معطل')}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {t('Threshold:', 'السقف المالي:')}{' '}
                          <span className="font-mono font-bold text-foreground">
                            {exactReportAmount(p.threshold)} {p.currency}
                          </span>{' '}
                          &bull; {p.approver_ids.length} {t('assigned approvers', 'معتمدين')} &bull;{' '}
                          {p.prevent_self ? t('Self-approval blocked', 'منع الاعتماد الذاتي') : t('Self-approval allowed', 'السماح بالاعتماد الذاتي')}
                        </p>
                      </div>
                    </div>

                    {canConfigure && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setKind(p.kind);
                          setCurrency(p.currency);
                          setThreshold(p.threshold);
                          setIds(p.approver_ids);
                          setSelf(p.prevent_self);
                          setEnabled(p.enabled);
                        }}
                        className="h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer shrink-0"
                      >
                        {t('Edit Rule', 'تعديل القاعدة')}
                      </Button>
                    )}
                  </div>
                ))}

                {!policies.data?.items.length && (
                  <div className="p-8 text-center text-xs text-muted-foreground">
                    {t('No approval rules configured yet.', 'لم يتم تكوين أي قواعد اعتماد بعد.')}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Policy Editor Form Card */}
          {canConfigure && (
            <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 bg-muted/20">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Settings size={16} />
                  </div>
                  <div>
                    <h2 className="font-bold text-foreground text-sm">
                      {t('Configure Approval Policy', 'تكوين سياسة الاعتماد')}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {t('Define the approval threshold and designate verified authorized users.', 'حدد السقف المالي وعيّن المستخدمين المخولين بالاعتماد.')}
                    </p>
                  </div>
                </div>
              </div>

              <form
                className="p-5 space-y-4 text-left rtl:text-right"
                onSubmit={(e) => {
                  e.preventDefault();
                  void savePolicy();
                }}
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1.5">
                      {t('Document Kind', 'نوع المستند')}
                    </label>
                    <select
                      className="h-9 w-full rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                      value={kind}
                      onChange={(e) => setKind(e.target.value as 'BILL' | 'JOURNAL')}
                    >
                      <option value="BILL">{t('Purchase Bills', 'فواتير المشتريات')}</option>
                      <option value="JOURNAL">{t('Manual Journals', 'القيود اليومية اليدوية')}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1.5">
                      {t('Currency', 'العملة')}
                    </label>
                    <input
                      className="h-9 w-full rounded-xl border border-border bg-background px-3 text-xs font-mono font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs uppercase"
                      required
                      pattern="[A-Z]{3}"
                      maxLength={3}
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1.5">
                      {t('Approval Threshold', 'سقف طلب الاعتماد')}
                    </label>
                    <input
                      className="h-9 w-full rounded-xl border border-border bg-background px-3 text-xs font-mono font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                      required
                      inputMode="decimal"
                      pattern="[0-9]+(\.[0-9]{1,2})?"
                      value={threshold}
                      onChange={(e) => setThreshold(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-5 text-xs font-semibold p-3 rounded-xl bg-muted/40 border border-border">
                  <label className="flex gap-2 items-center cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={self}
                      onChange={(e) => setSelf(e.target.checked)}
                      className="rounded"
                    />
                    <span>{t('Prevent Self-Approval (Enforce Maker-Checker)', 'منع الاعتماد الذاتي (فصل المُنشئ عن المُعتمد)')}</span>
                  </label>

                  <label className="flex gap-2 items-center cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) => setEnabled(e.target.checked)}
                      className="rounded"
                    />
                    <span>{t('Rule Enabled', 'تفعيل السياسة')}</span>
                  </label>
                </div>

                {/* Approvers Roster */}
                <fieldset className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <legend className="text-xs font-bold uppercase tracking-wider text-foreground">
                      {t('Authorized Approver Roster', 'قائمة المعتمدين المصرح لهم')} ({ids.length})
                    </legend>
                    <span className="text-[11px] text-muted-foreground">
                      {t('Select between 1 to 20 authorized reviewers', 'اختر من 1 إلى 20 معتمداً مصرحاً')}
                    </span>
                  </div>

                  {approvers.isError ? (
                    <p role="alert" className="text-xs text-destructive">
                      {getErrorMessage(approvers.error, t('Approvers could not be loaded.', 'تعذر تحميل المعتمدين.'))}
                    </p>
                  ) : approvers.isPending ? (
                    <div className="p-6 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                      <RefreshCw size={16} className="animate-spin" />
                      <span>{t('Loading approver users...', 'جاري تحميل المستخدمين...')}</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {approvers.data?.items.map((a) => {
                        const isChecked = ids.includes(a.id);
                        return (
                          <label
                            key={a.id}
                            className={cn(
                              'flex items-center gap-3 p-3 rounded-xl border text-xs cursor-pointer transition-all select-none',
                              isChecked
                                ? 'bg-primary/5 border-primary/40 shadow-xs'
                                : 'bg-background border-border hover:bg-muted/40'
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) =>
                                setIds(
                                  e.target.checked
                                    ? [...ids, a.id]
                                    : ids.filter((id) => id !== a.id)
                                )
                              }
                              className="rounded"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-foreground truncate">
                                {a.display_name}
                              </p>
                              <p className="text-[10px] text-muted-foreground truncate">
                                {a.email} &bull; <strong className="uppercase">{a.role}</strong>
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {Number(approvers.data?.total || 0) > 25 && (
                    <div className="flex items-center justify-end gap-2 text-xs pt-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={approverPage === 1}
                        onClick={() => setApproverPage(approverPage - 1)}
                        className="h-7 px-2 text-xs"
                      >
                        <ChevronLeft size={13} />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={approverPage * 25 >= (approvers.data?.total || 0)}
                        onClick={() => setApproverPage(approverPage + 1)}
                        className="h-7 px-2 text-xs"
                      >
                        <ChevronRight size={13} />
                      </Button>
                    </div>
                  )}
                </fieldset>

                <div className="pt-3 border-t border-border flex items-center justify-end">
                  <Button
                    type="submit"
                    disabled={busy || ids.length < 1 || ids.length > 20 || approvers.isError}
                    className="h-9 px-5 rounded-xl btn-primary text-xs font-semibold cursor-pointer flex items-center gap-1.5 shadow-xs"
                  >
                    {busy ? <RefreshCw size={14} className="animate-spin" /> : <Check size={15} />}
                    <span>{busy ? t('Saving Rule...', 'جاري الحفظ...') : t('Save Rule', 'حفظ القاعدة')}</span>
                  </Button>
                </div>
              </form>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
