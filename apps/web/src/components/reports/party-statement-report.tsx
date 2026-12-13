import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation, cn } from '@/lib/utils';
import { exactReportAmount } from '@/lib/report-money';
import { customFetch, useGetCurrentSession, useGetCustomers, useGetSuppliers } from '@workspace/api-client-react';
import { 
  Download, 
  FileSpreadsheet, 
  FileText, 
  RefreshCw, 
  ChevronLeft, 
  ChevronRight, 
  ChevronDown,
  Check,
  Search,
  Calendar,
  DollarSign,
  Wallet,
  TrendingUp,
  TrendingDown,
  CheckCircle2,
  AlertCircle,
  Clock,
  Receipt,
  UserCheck,
  Building2,
  Layers,
  ArrowRight
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ResponsiveDatePicker } from '@/components/ui/responsive-date-picker';
import { SkeletonTable } from '@/components/ui/platform-loader';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { usePlanAccess } from '@/hooks/use-plan-access';
import { PlanLocked } from '@/components/plan-gate';

type StatementType = 'customer' | 'supplier';

type Entry = { 
  id: string; 
  date: string; 
  type: string; 
  reference: string; 
  description: string; 
  debit: string; 
  credit: string; 
  balance: string; 
};

type Statement = {
  partyName: string; 
  currency: string; 
  openingBalance: string; 
  closingBalance: string; 
  totalDebit: string; 
  totalCredit: string;
  aging: { 
    current: string; 
    days1to30: string; 
    days31to60: string; 
    days61to90: string; 
    days90plus: string; 
  };
  overdueAmount: string; 
  unappliedAmount: string; 
  total: number; 
  overdueCount: number; 
  unappliedCount: number;
  unpostedDocumentCount: number; 
  entries: Entry[]; 
  warnings?: string[];
  overdue: { 
    id: string; 
    reference: string; 
    dueDate: string | null; 
    outstanding: string; 
    daysOverdue: number; 
  }[];
  unapplied: { 
    id: string; 
    reference: string; 
    amount: string; 
    type: string; 
  }[];
};

const today = () =>
  new Intl.DateTimeFormat('en-CA', { 
    timeZone: 'Asia/Riyadh', 
    year: 'numeric', 
    month: '2-digit', 
    day: '2-digit' 
  }).format(new Date());

export function PartyStatementReport({ type }: { type: StatementType }) {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';
  const branchId = session?.preferences?.currentBranchId || '';
  const access = usePlanAccess(orgId);
  const canAge = access.data?.features.includes('advanced_aging') ?? false;

  const [partyId, setPartyId] = useState('');
  const [partyPickerOpen, setPartyPickerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [partySearch, setPartySearch] = useState('');
  const [partyPage, setPartyPage] = useState(1);
  const [draft, setDraft] = useState({ 
    startDate: today().slice(0, 4) + '-01-01', 
    endDate: today(), 
    currency: 'SAR' 
  });
  const [filters, setFilters] = useState(draft);
  const [pages, setPages] = useState({ page: 1, overduePage: 1, unappliedPage: 1 });
  const [tab, setTab] = useState<'transactions' | 'overdue' | 'unapplied'>('transactions');
  const [exporting, setExporting] = useState('');

  useEffect(() => {
    const timeout = setTimeout(() => {
      setPartySearch(search);
      setPartyPage(1);
    }, 300);
    return () => clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    setPartyId('');
    setPartyPage(1);
    setPages({ page: 1, overduePage: 1, unappliedPage: 1 });
  }, [orgId, branchId, type]);

  const partyParams = { page: partyPage, pageSize: 25, search: partySearch };
  const customers = useGetCustomers(orgId, partyParams, {
    query: {
      queryKey: ['statement-parties', orgId, branchId, type, partyParams],
      enabled: !!orgId && type === 'customer',
      staleTime: 60000,
    },
  });
  const suppliers = useGetSuppliers(orgId, partyParams, {
    query: {
      queryKey: ['statement-parties', orgId, branchId, type, partyParams],
      enabled: !!orgId && type === 'supplier',
      staleTime: 60000,
    },
  });

  const partyQuery = type === 'customer' ? customers : suppliers;
  const parties = partyQuery.data?.items || [];
  const partyCount = Number(partyQuery.data?.total || 0);

  const endpoint = `${type}-statement`;
  const idKey = `${type}Id`;
  const params = new URLSearchParams({
    [idKey]: partyId,
    ...filters,
    pageSize: '25',
    page: String(pages.page),
    overduePage: String(pages.overduePage),
    unappliedPage: String(pages.unappliedPage),
  });
  const url = `/api/organizations/${orgId}/reports/${endpoint}?${params.toString()}`;

  const query = useQuery<Statement>({
    queryKey: ['party-statement', orgId, branchId, type, partyId, filters, pages, canAge],
    queryFn: ({ signal }) =>
      customFetch<Statement>(url + (canAge ? '&includeAging=true' : ''), { responseType: 'json', signal }),
    enabled: !!orgId && !!partyId,
    staleTime: 30000,
    gcTime: 300000,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const statement = query.data;
  const amount = (value: string | undefined) =>
    exactReportAmount(value || '0.00');

  const changeParty = (id: string) => {
    setPartyId(id);
    setPages({ page: 1, overduePage: 1, unappliedPage: 1 });
  };

  const exportFile = async (format: 'csv' | 'xlsx' | 'pdf') => {
    if (!partyId || exporting) return;
    setExporting(format);
    try {
      const blob = await customFetch<Blob>(url + '&format=' + format, { responseType: 'blob' });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `${endpoint}-${filters.endDate}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (error) {
      showAlert.error(
        t('Statement export failed', 'فشل تصدير كشف الحساب'),
        getErrorMessage(error, t('Please retry the export.', 'يرجى إعادة المحاولة.'))
      );
    } finally {
      setExporting('');
    }
  };

  const pageKey = tab === 'transactions' ? 'page' : tab === 'overdue' ? 'overduePage' : 'unappliedPage';
  const count =
    tab === 'transactions'
      ? statement?.total || 0
      : tab === 'overdue'
      ? statement?.overdueCount || 0
      : statement?.unappliedCount || 0;
  const selectedInList = parties.some((p) => p.id === partyId);

  const isCustomer = type === 'customer';
  const titleText = isCustomer ? t('Customer Statement', 'كشف حساب العميل') : t('Supplier Statement', 'كشف حساب المورد');
  const subtitleText = isCustomer
    ? t('Chronological statement of customer billings, receipts, and aging balances.', 'كشف تفصيلي لحركات العميل من فواتير وسندات قبض ورصيد متبقي.')
    : t('Chronological statement of supplier purchase bills, payment vouchers, and liabilities.', 'كشف تفصيلي لحركات المورد من فواتير شراء وسندات صرف والالتزامات المستحقة.');

  return (
    <div className="max-w-7xl mx-auto space-y-5 fade-up pb-12">
      {/* 1. Executive Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 p-4 sm:p-5 rounded-2xl bg-card border border-border shadow-xs">
        <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20 shadow-xs">
            <Receipt className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground truncate">{titleText}</h1>
              <span className="hidden sm:inline-block text-[11px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-md border border-primary/20">
                {statement?.currency || filters.currency}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">{subtitleText}</p>
          </div>
        </div>

        {/* Action Toolbar — Single Row on Mobile, Unchanged on Desktop */}
        <div className="grid grid-cols-4 sm:flex sm:flex-nowrap items-center gap-1.5 sm:gap-2 py-0.5 sm:shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!partyId || query.isFetching}
            onClick={() => void query.refetch()}
            className="h-8 sm:h-9 px-1.5 sm:px-3 rounded-lg sm:rounded-xl border border-border bg-card hover:bg-muted text-foreground transition-all text-[11px] sm:text-xs font-semibold cursor-pointer shrink-0 flex items-center justify-center gap-1 sm:gap-1.5 shadow-xs"
            title={t('Refresh', 'تحديث')}
          >
            <RefreshCw className={cn('w-3.5 h-3.5 text-muted-foreground shrink-0', query.isFetching && 'animate-spin text-primary')} />
            <span className="truncate">{t('Refresh', 'تحديث')}</span>
          </Button>

          {(['csv', 'xlsx', 'pdf'] as const)
            .filter((format) => format !== 'pdf' || access.data?.features.includes('server_pdfs'))
            .map((format) => (
              <Button
                key={format}
                type="button"
                variant="outline"
                size="sm"
                disabled={!statement || query.isFetching || !!exporting}
                onClick={() => void exportFile(format)}
                className="h-8 sm:h-9 px-1.5 sm:px-3 rounded-lg sm:rounded-xl border border-border bg-card hover:bg-muted text-foreground transition-all text-[11px] sm:text-xs font-semibold cursor-pointer shrink-0 flex items-center justify-center gap-1 sm:gap-1.5 shadow-xs"
              >
                {format === 'xlsx' ? (
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : format === 'pdf' ? (
                  <FileText className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                ) : (
                  <Download className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                )}
                <span>{exporting === format ? '...' : format.toUpperCase()}</span>
              </Button>
            ))}
        </div>
      </div>

      {/* 2. Filter & Selection Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-card border border-border shadow-xs space-y-4">
        {/* Party Search and Dropdown Row */}
        <div className="grid gap-3 grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-4 min-w-0">
            <label className="block text-xs font-semibold text-foreground mb-1.5">
              {t(`Search ${isCustomer ? 'Customer' : 'Supplier'}`, `البحث عن ${isCustomer ? 'العميل' : 'المورد'}`)}
            </label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <input
                className="h-9 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                placeholder={t('Type name or phone...', 'اكتب الاسم أو الهاتف...')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="md:col-span-8 min-w-0">
            <label className="block text-xs font-semibold text-foreground mb-1.5">
              {isCustomer ? t('Select Customer', 'اختر العميل') : t('Select Supplier', 'اختر المورد')} <span className="text-destructive">*</span>
            </label>
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <div className="flex-1 min-w-0">
                <Popover open={partyPickerOpen} onOpenChange={setPartyPickerOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="h-9 w-full rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground cursor-pointer hover:border-primary/50 focus:outline-none focus:ring-1 focus:ring-primary shadow-xs flex items-center justify-between gap-2 transition-colors"
                    >
                      <span className="truncate text-start">
                        {(() => {
                          if (!partyId) {
                            return `-- ${t(`Choose a ${type}`, `اختر ${isCustomer ? 'عميلاً' : 'مورداً'}`)} --`;
                          }
                          const matched = parties.find((p) => p.id === partyId);
                          if (matched) {
                            return `${matched.displayName}${matched.vatNumber ? ` (${matched.vatNumber})` : ''}`;
                          }
                          return statement?.partyName || `${type} #${partyId.slice(0, 8)}`;
                        })()}
                      </span>
                      <ChevronDown
                        size={14}
                        className={cn(
                          'text-muted-foreground shrink-0 transition-transform duration-150',
                          partyPickerOpen && 'rotate-180',
                        )}
                      />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    sideOffset={6}
                    collisionPadding={12}
                    className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] p-1.5 rounded-xl border border-border bg-card shadow-xl max-h-64 overflow-y-auto z-50"
                  >
                    <div className="space-y-0.5">
                      {partyId && !selectedInList && (
                        <button
                          type="button"
                          onClick={() => {
                            changeParty(partyId);
                            setPartyPickerOpen(false);
                          }}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-start text-xs font-semibold bg-[#027C45]/10 text-[#027C45] cursor-pointer"
                        >
                          <span className="truncate">{statement?.partyName || `${type} #${partyId.slice(0, 8)}`}</span>
                          <Check size={14} className="shrink-0 text-[#027C45]" />
                        </button>
                      )}
                      {parties.map((p) => {
                        const isSelected = p.id === partyId;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              changeParty(p.id);
                              setPartyPickerOpen(false);
                            }}
                            className={cn(
                              'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-start text-xs font-medium transition-colors cursor-pointer',
                              isSelected ? 'bg-[#027C45]/10 text-[#027C45] font-semibold' : 'text-foreground hover:bg-muted',
                            )}
                          >
                            <span className="truncate">
                              {p.displayName} {p.vatNumber ? <span className="font-mono text-muted-foreground">({p.vatNumber})</span> : ''}
                            </span>
                            {isSelected && <Check size={14} className="shrink-0 text-[#027C45]" />}
                          </button>
                        );
                      })}
                      {parties.length === 0 && (
                        <div className="px-2.5 py-3 text-center text-xs text-muted-foreground">
                          {isCustomer ? t('No customers found', 'لا يوجد عملاء') : t('No suppliers found', 'لا يوجد موردون')}
                        </div>
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={partyPage === 1 || partyQuery.isFetching}
                onClick={() => setPartyPage((p) => p - 1)}
                className="h-9 w-9 p-0 rounded-xl shrink-0 cursor-pointer"
                title={t('Previous page', 'السابق')}
              >
                <ChevronLeft size={15} />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={partyPage * 25 >= partyCount || partyQuery.isFetching}
                onClick={() => setPartyPage((p) => p + 1)}
                className="h-9 w-9 p-0 rounded-xl shrink-0 cursor-pointer"
                title={t('Next page', 'التالي')}
              >
                <ChevronRight size={15} />
              </Button>
            </div>
          </div>
        </div>

        {/* Date and Currency Filter Form */}
        <form
          className="pt-3 border-t border-border grid grid-cols-2 sm:flex sm:flex-wrap items-end gap-2.5 sm:gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setFilters(draft);
            setPages({ page: 1, overduePage: 1, unappliedPage: 1 });
          }}
        >
          <div className="min-w-0 sm:min-w-[165px]">
            <label className="block text-xs font-semibold text-foreground mb-1">
              {t('Start Date', 'من تاريخ')}
            </label>
            <ResponsiveDatePicker
              value={draft.startDate}
              max={draft.endDate}
              todayLabel={t('Today', 'اليوم')}
              onChange={(val) => setDraft({ ...draft, startDate: val })}
              className="h-9 text-xs"
            />
          </div>

          <div className="min-w-0 sm:min-w-[165px]">
            <label className="block text-xs font-semibold text-foreground mb-1">
              {t('End Date', 'إلى تاريخ')}
            </label>
            <ResponsiveDatePicker
              value={draft.endDate}
              min={draft.startDate}
              todayLabel={t('Today', 'اليوم')}
              onChange={(val) => setDraft({ ...draft, endDate: val })}
              className="h-9 text-xs"
            />
          </div>

          <div className="min-w-0 sm:w-24">
            <label className="block text-xs font-semibold text-foreground mb-1">
              {t('Currency', 'العملة')}
            </label>
            <div className="relative">
              <DollarSign className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <input
                required
                pattern="[A-Z]{3}"
                maxLength={3}
                className="h-9 w-full rounded-xl border border-border bg-background pl-7 pr-2 text-xs font-mono font-bold uppercase text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
                value={draft.currency}
                onChange={(e) => setDraft({ ...draft, currency: e.target.value.toUpperCase() })}
              />
            </div>
          </div>

          <Button
            type="submit"
            className="h-9 px-4 rounded-xl btn-primary text-xs font-semibold cursor-pointer shadow-xs w-full sm:w-auto"
          >
            {t('Apply Filters', 'تطبيق الفلترة')}
          </Button>
        </form>
      </div>

      {/* 3. Empty Selection State */}
      {!partyId ? (
        <div className="p-16 rounded-2xl border border-dashed border-border bg-card text-center flex flex-col items-center justify-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center text-muted-foreground">
            <UserCheck className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-foreground text-sm">
              {isCustomer ? t('Select a Customer to Generate Statement', 'اختر عميلاً لعرض كشف الحساب') : t('Select a Supplier to Generate Statement', 'اختر مورداً لعرض كشف الحساب')}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5 max-w-sm">
              {t('Choose an account above to inspect posted ledger entries, aging balances, and outstanding invoices.', 'حدد الحساب من القائمة أعلاه لمعاينة القيود المرحلة وأرصدة الفواتير المعلقة.')}
            </p>
          </div>
        </div>
      ) : query.isLoading ? (
        <div className="p-12 bg-card rounded-2xl border border-border">
          <SkeletonTable rows={6} />
        </div>
      ) : query.isError ? (
        <div role="alert" className="p-8 rounded-2xl bg-card border border-destructive/30 text-center flex flex-col items-center justify-center gap-2">
          <AlertCircle size={22} className="text-destructive" />
          <span className="text-xs font-semibold text-destructive">
            {getErrorMessage(query.error, t('Statement could not be loaded.', 'تعذر تحميل كشف الحساب.'))}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()} className="mt-2 text-xs">
            {t('Retry', 'إعادة المحاولة')}
          </Button>
        </div>
      ) : statement ? (
        <>
          {/* Header Info & Pill */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2.5">
              <span className="text-base font-bold text-foreground">{statement.partyName}</span>
              <span className="font-mono text-xs bg-muted px-2.5 py-0.5 rounded-md border border-border text-foreground">
                {filters.startDate} &rarr; {filters.endDate}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground font-semibold">
                {t('Overdue:', 'المستحق المتأخر:')}{' '}
                <strong className="text-rose-600 font-mono">
                  {amount(statement.overdueAmount)} {statement.currency}
                </strong>
              </span>
              <span className="text-muted-foreground/30">|</span>
              <span className="text-xs text-muted-foreground font-semibold">
                {t('Unallocated credits:', 'مبالغ غير مسواة:')}{' '}
                <strong className="text-foreground font-mono">
                  {amount(statement.unappliedAmount)} {statement.currency}
                </strong>
              </span>
            </div>
          </div>

          {/* Warnings */}
          {statement.warnings?.map((warning) => (
            <div
              key={warning}
              role="status"
              className="p-3 px-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center gap-2"
            >
              <AlertCircle size={15} className="shrink-0" />
              <span>{warning}</span>
            </div>
          ))}

          {statement.unpostedDocumentCount > 0 && (
            <div
              role="alert"
              className="p-3 px-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center gap-2"
            >
              <Clock size={15} className="shrink-0" />
              <span>
                {statement.unpostedDocumentCount} {t('issued documents have no posted control-account movements. Review their journal posting.', 'مستندات مصدرة ليس لها قيود مرحلة بحساب الرقابة.')}
              </span>
            </div>
          )}

          {/* 4. Executive KPI Summary Cards */}
          <div className="grid gap-2.5 sm:gap-3 grid-cols-2 lg:grid-cols-4">
            <div className="p-3.5 sm:p-4 rounded-xl bg-card border border-border shadow-xs hover:shadow-sm transition-all min-w-0">
              <div className="flex items-center justify-between gap-1 text-muted-foreground text-[11px] sm:text-xs font-semibold">
                <span className="truncate">{t('Opening Balance', 'الرصيد الافتتاحي')}</span>
                <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-muted flex items-center justify-center shrink-0">
                  <Wallet className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="text-lg sm:text-2xl font-bold font-mono text-foreground mt-2 tabular-nums truncate">
                {amount(statement.openingBalance)}
                <span className="text-[10px] sm:text-[11px] font-sans font-medium text-muted-foreground ml-1">{statement.currency}</span>
              </div>
            </div>

            <div className="p-3.5 sm:p-4 rounded-xl bg-card border border-border shadow-xs hover:shadow-sm transition-all min-w-0">
              <div className="flex items-center justify-between gap-1 text-muted-foreground text-[11px] sm:text-xs font-semibold">
                <span className="truncate">{t('Period Debit', 'مدين الفترة')}</span>
                <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <TrendingUp className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="text-lg sm:text-2xl font-bold font-mono text-foreground mt-2 tabular-nums truncate">
                {amount(statement.totalDebit)}
                <span className="text-[10px] sm:text-[11px] font-sans font-medium text-muted-foreground ml-1">{statement.currency}</span>
              </div>
            </div>

            <div className="p-3.5 sm:p-4 rounded-xl bg-card border border-border shadow-xs hover:shadow-sm transition-all min-w-0">
              <div className="flex items-center justify-between gap-1 text-muted-foreground text-[11px] sm:text-xs font-semibold">
                <span className="truncate">{t('Period Credit', 'دائن الفترة')}</span>
                <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-muted flex items-center justify-center shrink-0">
                  <TrendingDown className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="text-lg sm:text-2xl font-bold font-mono text-foreground mt-2 tabular-nums truncate">
                {amount(statement.totalCredit)}
                <span className="text-[10px] sm:text-[11px] font-sans font-medium text-muted-foreground ml-1">{statement.currency}</span>
              </div>
            </div>

            <div className="p-3.5 sm:p-4 rounded-xl bg-card border border-primary/30 shadow-xs hover:shadow-sm transition-all min-w-0">
              <div className="flex items-center justify-between gap-1 text-primary text-[11px] sm:text-xs font-semibold">
                <span className="truncate">{t('Closing Balance', 'الرصيد الختامي')}</span>
                <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="text-lg sm:text-2xl font-bold font-mono text-primary mt-2 tabular-nums truncate">
                {amount(statement.closingBalance)}
                <span className="text-[10px] sm:text-[11px] font-sans font-medium text-muted-foreground ml-1">{statement.currency}</span>
              </div>
            </div>
          </div>

          {/* 5. Aging Analysis Card */}
          {statement.aging ? (
            <div className="p-4 sm:p-5 rounded-2xl bg-card border border-border shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-primary shrink-0" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    {t('Aging Breakdown as of', 'تحليل أعمار الديون حتى')} {filters.endDate}
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-muted-foreground">{statement.currency}</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {[
                  ['Current', statement.aging.current, 'text-foreground'],
                  ['1-30 days', statement.aging.days1to30, 'text-foreground'],
                  ['31-60 days', statement.aging.days31to60, 'text-amber-600'],
                  ['61-90 days', statement.aging.days61to90, 'text-amber-700'],
                  ['90+ days', statement.aging.days90plus, 'text-rose-600'],
                ].map(([lbl, val, col], idx) => (
                  <div key={lbl} className={cn('p-3 rounded-xl bg-muted/40 border border-border', idx === 4 && 'col-span-2 sm:col-span-1')}>
                    <span className="text-[11px] text-muted-foreground font-semibold block">{lbl}</span>
                    <span className={cn('text-base font-bold font-mono mt-1 block tabular-nums', col)}>
                      {amount(val)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <PlanLocked feature="advanced_aging" />
          )}

          {/* 6. Section Tabs and Detailed Table Card */}
          <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 border-b border-border px-3.5 sm:px-5 py-3 bg-muted/20">
              <div className="grid grid-cols-3 sm:inline-flex w-full sm:w-auto p-1 rounded-xl bg-muted/60 border border-border/60">
                <button
                  type="button"
                  onClick={() => setTab('transactions')}
                  className={cn(
                    'px-1.5 sm:px-3.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center justify-center',
                    tab === 'transactions'
                      ? 'bg-card text-foreground shadow-xs border border-border/50'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {t('Transactions', 'الحركات')} ({statement.total})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('overdue')}
                  className={cn(
                    'px-1.5 sm:px-3.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center justify-center',
                    tab === 'overdue'
                      ? 'bg-card text-foreground shadow-xs border border-border/50'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {isRtl ? (
                    <>المستحقة ({statement.overdueCount})</>
                  ) : (
                    <>Overdue<span className="hidden sm:inline"> Invoices</span> ({statement.overdueCount})</>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('unapplied')}
                  className={cn(
                    'px-1.5 sm:px-3.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center justify-center',
                    tab === 'unapplied'
                      ? 'bg-card text-foreground shadow-xs border border-border/50'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {isRtl ? (
                    <>غير مسواة ({statement.unappliedCount})</>
                  ) : (
                    <>Unapplied<span className="hidden sm:inline"> Credits</span> ({statement.unappliedCount})</>
                  )}
                </button>
              </div>

              <span className="text-xs text-muted-foreground">
                {count} {t('records', 'سجل')}
              </span>
            </div>

            <div className={cn('overflow-x-auto', query.isFetching && 'opacity-60')}>
              <table className="w-full min-w-[700px] text-xs">
                <thead className="bg-muted/40 border-b border-border text-left rtl:text-right">
                  <tr>
                    {(tab === 'transactions'
                      ? [
                          t('Date', 'التاريخ'),
                          t('Type / Ref', 'النوع / المرجع'),
                          t('Description', 'الوصف'),
                          t('Debit', 'مدين'),
                          t('Credit', 'دائن'),
                          t('Running Balance', 'الرصيد التراكمي'),
                        ]
                      : tab === 'overdue'
                      ? [
                          t('Reference', 'المرجع'),
                          t('Due Date', 'تاريخ الاستحقاق'),
                          t('Days Overdue', 'أيام التأخير'),
                          t('Outstanding Amount', 'المبلغ المستحق'),
                        ]
                      : [
                          t('Reference', 'المرجع'),
                          t('Document Type', 'نوع المستند'),
                          t('Unallocated Amount', 'المبلغ غير المخصص'),
                        ]
                    ).map((h, i) => (
                      <th
                        key={i}
                        className={cn(
                          'px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px]',
                          i >= 3 && tab === 'transactions' && 'text-end',
                          i === 3 && tab === 'overdue' && 'text-end',
                          i === 2 && tab === 'unapplied' && 'text-end'
                        )}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {tab === 'transactions' &&
                    statement.entries.map((r) => (
                      <tr key={r.id} className="hover:bg-muted/30 transition-colors">
                        <td className="px-5 py-3 font-mono text-muted-foreground whitespace-nowrap">
                          {r.date.slice(0, 10)}
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap">
                          <div className="font-bold text-foreground">{r.reference}</div>
                          <div className="text-[10px] text-muted-foreground uppercase tracking-wide">
                            {r.type.replaceAll('_', ' ')}
                          </div>
                        </td>
                        <td className="px-5 py-3 max-w-xs break-words text-foreground">
                          {r.description || '-'}
                        </td>
                        <td className="px-5 py-3 text-end font-mono font-bold text-foreground tabular-nums whitespace-nowrap">
                          {amount(r.debit)}
                        </td>
                        <td className="px-5 py-3 text-end font-mono font-bold text-foreground tabular-nums whitespace-nowrap">
                          {amount(r.credit)}
                        </td>
                        <td className="px-5 py-3 text-end font-mono font-bold text-primary tabular-nums whitespace-nowrap">
                          {amount(r.balance)}
                        </td>
                      </tr>
                    ))}

                  {tab === 'overdue' &&
                    statement.overdue.map((r) => (
                      <tr key={r.id} className="hover:bg-muted/30 transition-colors">
                        <td className="px-5 py-3 font-bold text-foreground font-mono">
                          {r.reference}
                        </td>
                        <td className="px-5 py-3 font-mono text-muted-foreground">
                          {r.dueDate?.slice(0, 10) || '-'}
                        </td>
                        <td className="px-5 py-3">
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200">
                            {r.daysOverdue} {t('days', 'يوم')}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-end font-mono font-bold text-rose-600 tabular-nums">
                          {amount(r.outstanding)} {statement.currency}
                        </td>
                      </tr>
                    ))}

                  {tab === 'unapplied' &&
                    statement.unapplied.map((r) => (
                      <tr key={r.id} className="hover:bg-muted/30 transition-colors">
                        <td className="px-5 py-3 font-bold text-foreground font-mono">
                          {r.reference}
                        </td>
                        <td className="px-5 py-3">
                          <span className="px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-muted text-foreground border border-border">
                            {r.type.replaceAll('_', ' ')}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-end font-mono font-bold text-foreground tabular-nums">
                          {amount(r.amount)} {statement.currency}
                        </td>
                      </tr>
                    ))}

                  {(tab === 'transactions'
                    ? statement.entries.length
                    : tab === 'overdue'
                    ? statement.overdue.length
                    : statement.unapplied.length) === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-xs text-muted-foreground">
                        {t('No entries recorded in this section.', 'لا توجد حركات مسجلة في هذا القسم.')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {count > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-border bg-muted/20 text-xs">
                <span className="text-muted-foreground">
                  {t('Showing page', 'عرض صفحة')}{' '}
                  <strong className="text-foreground">{pages[pageKey]}</strong> of{' '}
                  <strong className="text-foreground">{Math.max(1, Math.ceil(count / 25))}</strong> &bull; {count} {t('records', 'سجل')}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pages[pageKey] === 1 || query.isFetching}
                    onClick={() => setPages({ ...pages, [pageKey]: pages[pageKey] - 1 })}
                    className="h-8 px-2.5 rounded-lg border border-border bg-card hover:bg-muted text-foreground text-xs cursor-pointer flex items-center gap-1"
                  >
                    <ChevronLeft size={14} />
                    <span>{t('Previous', 'السابق')}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pages[pageKey] * 25 >= count || query.isFetching}
                    onClick={() => setPages({ ...pages, [pageKey]: pages[pageKey] + 1 })}
                    className="h-8 px-2.5 rounded-lg border border-border bg-card hover:bg-muted text-foreground text-xs cursor-pointer flex items-center gap-1"
                  >
                    <span>{t('Next', 'التالي')}</span>
                    <ChevronRight size={14} />
                  </Button>
                </div>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
