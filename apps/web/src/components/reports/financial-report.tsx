import { useEffect, useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { customFetch, useGetCurrentSession } from '@workspace/api-client-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { 
  RefreshCw, 
  Download, 
  FileSpreadsheet, 
  FileText, 
  ChevronLeft, 
  ChevronRight, 
  ChevronDown,
  Check,
  Scale, 
  TrendingUp, 
  TrendingDown, 
  CheckCircle2, 
  AlertCircle, 
  Calendar, 
  Filter, 
  Wallet, 
  DollarSign, 
  BookOpen, 
  ShieldCheck,
  Building2,
  Clock,
  Layers
} from 'lucide-react';
import { useTranslation, cn } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { usePlanAccess } from '@/hooks/use-plan-access';
import { exactReportAmount } from '@/lib/report-money';

export type Kind = 'trial-balance' | 'profit-and-loss' | 'balance-sheet' | 'account-ledger' | 'zatca-vat-return';
type Row = Record<string, string>;
type Section = {
  titleEn?: string;
  categoryNameEn?: string;
  totalBalance?: string;
  totalAmount?: string;
  accounts?: Row[];
  items?: Row[];
};

type Report = Record<string, unknown> & {
  currency: string;
  entries?: Row[];
  items?: Row[];
  total?: number;
  warnings?: string[];
  isBalanced?: boolean;
  classificationNotice?: string;
  totalDebit?: string;
  totalCredit?: string;
  difference?: string;
  accountNameEn?: string;
  accountNameAr?: string;
};

const titles: Record<Kind, string> = {
  'trial-balance': 'Trial Balance',
  'profit-and-loss': 'Profit & Loss',
  'balance-sheet': 'Balance Sheet',
  'account-ledger': 'Account Ledger',
  'zatca-vat-return': 'VAT Reconciliation',
};

const arabicTitles: Record<Kind, string> = {
  'trial-balance': 'ميزان المراجعة',
  'profit-and-loss': 'قائمة الدخل',
  'balance-sheet': 'الميزانية العمومية',
  'account-ledger': 'كشف الحساب',
  'zatca-vat-return': 'تسوية ضريبة القيمة المضافة',
};

const subtitles: Record<Kind, { en: string; ar: string }> = {
  'trial-balance': {
    en: 'Verified general ledger accounts summary and trial balance verification (Posted entries).',
    ar: 'ملخص أرصدة حسابات الأستاذ العام والتحقق من توازن ميزان المراجعة (القيود المرحلة فقط).',
  },
  'profit-and-loss': {
    en: 'Comprehensive statement of revenues, cost of sales, operating expenses, and net profit.',
    ar: 'قائمة شاملة بالإيرادات، تكلفة المبيعات، المصروفات التشغيلية، وصافي الربح.',
  },
  'balance-sheet': {
    en: 'Financial snapshot of company assets, liabilities, and shareholder equity.',
    ar: 'بيان مالي يوضح أصول المنشأة، التزاماتها، وحقوق الملكية.',
  },
  'account-ledger': {
    en: 'Detailed chronological transaction audit trail with debit, credit, and running balance.',
    ar: 'سجل تفصيلي تاريخي لحركات الحساب يشمل المدين والدائن والرصيد التراكمي.',
  },
  'zatca-vat-return': {
    en: 'Tax reconciliation for sales and purchase VAT categories matching ZATCA return requirements.',
    ar: 'تسوية وإقرار ضريبة القيمة المضافة للمبيعات والمشتريات وفق متطلبات هيئة الزكاة والضريبة.',
  },
};

const summary: Record<Kind, string[]> = {
  'trial-balance': ['totalDebit', 'totalCredit', 'difference'],
  'profit-and-loss': ['totalRevenue', 'totalCostOfSales', 'grossProfit', 'totalExpenses', 'netProfit'],
  'balance-sheet': ['totalAssets', 'totalLiabilities', 'totalEquity', 'difference'],
  'account-ledger': ['openingBalance', 'totalDebit', 'totalCredit', 'closingBalance'],
  'zatca-vat-return': ['totalOutputVat', 'totalInputVat', 'netVatPayable', 'unclassifiedOutputVat', 'unclassifiedInputVat'],
};

const today = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Riyadh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

const label = (key: string) =>
  key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase());

function parseIsoDate(iso: string): Date | undefined {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDisplayDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split('-');
  return `${m}/${d}/${y}`;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function ReportDateField({
  value,
  onChange,
  min,
  max,
  todayLabel,
}: {
  value: string;
  onChange: (next: string) => void;
  min?: string;
  max?: string;
  todayLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = parseIsoDate(value) ?? new Date();
  const [viewYear, setViewYear] = useState(selected.getFullYear());
  const [viewMonth, setViewMonth] = useState(selected.getMonth());

  useEffect(() => {
    if (open) {
      const d = parseIsoDate(value) ?? new Date();
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth());
    }
  }, [open, value]);

  const minDate = min ? parseIsoDate(min) : undefined;
  const maxDate = max ? parseIsoDate(max) : undefined;
  const todayIso = today();

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

  const cells: { date: Date; iso: string; outside: boolean }[] = [];
  for (let i = firstDayOfMonth - 1; i >= 0; i--) {
    const d = new Date(viewYear, viewMonth - 1, daysInPrevMonth - i);
    cells.push({ date: d, iso: formatIsoDate(d), outside: true });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(viewYear, viewMonth, day);
    cells.push({ date: d, iso: formatIsoDate(d), outside: false });
  }
  while (cells.length % 7 !== 0) {
    const nextDay = cells.length - firstDayOfMonth - daysInMonth + 1;
    const d = new Date(viewYear, viewMonth + 1, nextDay);
    cells.push({ date: d, iso: formatIsoDate(d), outside: true });
  }

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => Math.max(2020, y - 1));
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => Math.min(2035, y + 1));
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const years = Array.from({ length: 16 }, (_, i) => 2020 + i);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="h-9 w-full rounded-xl border border-border bg-background px-3 text-xs font-semibold focus:ring-2 focus:ring-primary/20 outline-none flex items-center justify-between gap-2 text-foreground hover:border-primary/40 transition-colors cursor-pointer"
        >
          <span className="tabular-nums truncate">{formatDisplayDate(value)}</span>
          <Calendar size={14} className="text-muted-foreground shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="center"
        sideOffset={8}
        collisionPadding={12}
        className="w-[310px] sm:w-[324px] max-w-[calc(100vw-1.5rem)] p-0 rounded-2xl border border-border bg-card shadow-[0_20px_50px_-14px_rgba(11,19,32,0.28)] overflow-hidden"
      >
        {/* Header: Prev / Month & Year Selectors / Next */}
        <div className="flex items-center justify-between gap-2 px-3.5 pt-3.5 pb-2.5 border-b border-border/60 bg-muted/20">
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label="Previous month"
            className="h-8 w-8 shrink-0 rounded-xl border border-border bg-background hover:bg-emerald-50 hover:text-[#027C45] hover:border-[#027C45]/40 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft size={16} />
          </button>

          <div className="flex items-center gap-1.5">
            <select
              value={viewMonth}
              onChange={(e) => setViewMonth(Number(e.target.value))}
              className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-bold text-foreground focus:border-[#027C45] focus:outline-none cursor-pointer"
            >
              {MONTHS_SHORT.map((m, idx) => (
                <option key={m} value={idx}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={viewYear}
              onChange={(e) => setViewYear(Number(e.target.value))}
              className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-bold text-foreground focus:border-[#027C45] focus:outline-none cursor-pointer"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={goNextMonth}
            aria-label="Next month"
            className="h-8 w-8 shrink-0 rounded-xl border border-border bg-background hover:bg-emerald-50 hover:text-[#027C45] hover:border-[#027C45]/40 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        {/* Days Grid */}
        <div className="p-3">
          <div className="grid grid-cols-7 gap-1 mb-1.5">
            {WEEKDAYS_SHORT.map((wd) => (
              <div
                key={wd}
                className="text-center text-[11px] font-extrabold text-muted-foreground uppercase py-1 select-none"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell) => {
              const isSelected = cell.iso === value;
              const isToday = cell.iso === todayIso;
              const isDisabled =
                (minDate && cell.date < minDate) || (maxDate && cell.date > maxDate);

              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={Boolean(isDisabled)}
                  onClick={() => {
                    onChange(cell.iso);
                    setOpen(false);
                  }}
                  className={cn(
                    'h-9 w-full rounded-xl text-[13.5px] font-semibold tabular-nums flex items-center justify-center transition-all select-none',
                    isDisabled
                      ? 'opacity-30 cursor-not-allowed'
                      : 'cursor-pointer hover:bg-emerald-50 hover:text-[#027C45]',
                    cell.outside && !isSelected && 'text-muted-foreground/45 font-normal',
                    isToday && !isSelected && 'ring-1 ring-[#027C45]/50 bg-emerald-50/70 text-[#027C45] font-bold',
                    isSelected &&
                      'bg-[#027C45] text-white font-extrabold shadow-[0_4px_12px_-2px_rgba(2,124,69,0.55)] hover:bg-[#02693a] hover:text-white'
                  )}
                >
                  {cell.date.getDate()}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-border px-3.5 py-2.5 bg-muted/20">
          <span className="text-xs font-bold text-foreground tabular-nums">
            {formatDisplayDate(value)}
          </span>
          <button
            type="button"
            onClick={() => {
              if ((!min || todayIso >= min) && (!max || todayIso <= max)) {
                onChange(todayIso);
              }
              setOpen(false);
            }}
            className="rounded-lg bg-[#027C45]/10 hover:bg-[#027C45] text-[#027C45] hover:text-white px-3 py-1 text-xs font-bold transition-colors cursor-pointer"
          >
            {todayLabel}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function FinancialReport({ kind }: { kind: Kind }) {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const org =
    session?.preferences?.currentOrganizationId ||
    session?.organizations?.[0]?.organization.id ||
    '';
  const branch = session?.preferences?.currentBranchId || '';
  const access = usePlanAccess(org);

  const initial = {
    startDate: today().slice(0, 4) + '-01-01',
    endDate: today(),
    currency: 'SAR',
  };

  const [draft, setDraft] = useState(initial);
  const [filters, setFilters] = useState(initial);
  const [page, setPage] = useState(1);
  const [account, setAccount] = useState('');
  const [accountPage, setAccountPage] = useState(1);
  const [accountPickerOpen, setAccountPickerOpen] = useState(false);
  const [exporting, setExporting] = useState('');

  useEffect(() => {
    setPage(1);
    setAccount('');
    setAccountPage(1);
  }, [org, branch, kind]);

  const accountUrl =
    '/api/organizations/' +
    org +
    '/reports/ledger-accounts?' +
    new URLSearchParams({ page: String(accountPage), pageSize: '25' });

  const accounts = useQuery({
    queryKey: ['report-accounts', org, branch, accountPage],
    queryFn: () => customFetch<{ items: Row[]; total: number }>(accountUrl),
    enabled: !!org && kind === 'account-ledger',
    staleTime: 300000,
  });

  const accountId = account || accounts.data?.items[0]?.accountId || '';

  const params = new URLSearchParams({
    ...filters,
    branchId: branch,
    page: String(page),
    pageSize: '25',
    ...(kind === 'account-ledger' ? { accountId } : {}),
    ...(kind === 'balance-sheet' || kind === 'trial-balance'
      ? { asOfDate: filters.endDate }
      : {}),
  });

  const endpoint =
    '/api/organizations/' +
    org +
    (kind === 'trial-balance' ? '/accounting/' : '/reports/') +
    kind;
  const url = endpoint + '?' + params;

  const query = useQuery({
    queryKey: [endpoint, org, branch, filters, accountId, page],
    queryFn: () => customFetch<Report>(url),
    enabled: !!org && (kind !== 'account-ledger' || !!accountId),
    staleTime: 60000,
    refetchOnWindowFocus: false,
  });

  const report = query.data;

  const download = async (format: 'csv' | 'xlsx' | 'pdf') => {
    setExporting(format);
    try {
      const blob = await customFetch<Blob>(url + '&format=' + format, {
        responseType: 'blob',
      });
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = `${kind}-${filters.endDate}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      showAlert.toast(
        t(`Report exported to ${format.toUpperCase()}!`, `تم تصدير التقرير بصيغة ${format.toUpperCase()}!`),
        'success'
      );
    } catch (error) {
      showAlert.error(
        t('Export failed', 'فشل التصدير'),
        getErrorMessage(error, t('Please retry.', 'يرجى إعادة المحاولة.'))
      );
    } finally {
      setExporting('');
    }
  };

  const getMetricCardVisual = (key: string, value: string | undefined, isBalanced?: boolean) => {
    const valNum = parseFloat(value || '0');
    if (key === 'difference') {
      const balanced = isBalanced !== undefined ? isBalanced : Math.abs(valNum) < 0.001;
      return {
        icon: balanced ? CheckCircle2 : AlertCircle,
        iconClass: balanced
          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
          : 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
        valClass: balanced
          ? 'text-emerald-600 dark:text-emerald-400'
          : 'text-rose-600 dark:text-rose-400',
        borderClass: balanced ? 'hover:border-emerald-500/50' : 'border-rose-500/40 ring-1 ring-rose-500/20',
        labelExtra: balanced ? t('(Balanced)', '(متوازن)') : t('(Out of Balance)', '(غير متوازن)'),
      };
    }
    if (key === 'totalDebit' || key === 'totalRevenue' || key === 'totalAssets' || key === 'openingBalance' || key === 'totalOutputVat') {
      return {
        icon: TrendingDown,
        iconClass: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
        valClass: 'text-foreground',
        borderClass: 'hover:border-blue-500/50',
        labelExtra: '',
      };
    }
    if (key === 'totalCredit' || key === 'netProfit' || key === 'totalEquity' || key === 'closingBalance' || key === 'totalInputVat') {
      return {
        icon: TrendingUp,
        iconClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
        valClass: 'text-emerald-600 dark:text-emerald-400',
        borderClass: 'hover:border-emerald-500/50',
        labelExtra: '',
      };
    }
    return {
      icon: Wallet,
      iconClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
      valClass: 'text-foreground',
      borderClass: 'hover:border-amber-500/50',
      labelExtra: '',
    };
  };

  const getReportHeaderIcon = () => {
    switch (kind) {
      case 'trial-balance':
        return <Scale className="w-5 h-5 text-primary" />;
      case 'account-ledger':
        return <BookOpen className="w-5 h-5 text-primary" />;
      case 'zatca-vat-return':
        return <ShieldCheck className="w-5 h-5 text-primary" />;
      case 'balance-sheet':
        return <Layers className="w-5 h-5 text-primary" />;
      default:
        return <TrendingUp className="w-5 h-5 text-primary" />;
    }
  };

  const table = (rows: Row[], columns: string[]) => (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="bg-muted/40 border-b border-border text-left rtl:text-right">
          <tr>
            {columns.map((key) => (
              <th
                key={key}
                className="px-4 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px] whitespace-nowrap"
              >
                {label(key)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {rows.map((row, index) => (
            <tr
              key={row.id || row.accountId || String(index)}
              className="hover:bg-muted/30 transition-colors"
            >
              {columns.map((key) => (
                <td
                  key={key}
                  className="px-4 py-3 tabular-nums align-top whitespace-nowrap"
                >
                  <span
                    className={
                      key === 'description'
                        ? 'block min-w-44 max-w-sm whitespace-normal break-words font-medium'
                        : key === 'code'
                        ? 'font-mono font-bold text-primary bg-primary/5 px-2 py-0.5 rounded-md border border-primary/20'
                        : 'font-medium'
                    }
                  >
                    {exactReportAmount(
                      isRtl && key === 'nameEnglish'
                        ? row.nameArabic || row.nameEnglish
                        : row[key]
                    )}
                  </span>
                </td>
              ))}
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td
                colSpan={columns.length}
                className="py-12 text-center text-xs text-muted-foreground"
              >
                {t('No posted movements found.', 'لا توجد حركات مرحلة.')}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-4 pb-12 fade-up max-w-7xl mx-auto">
      {/* 1. Clean Header Toolbar Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 px-5 rounded-2xl bg-card border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20 shadow-xs">
            {getReportHeaderIcon()}
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              {isRtl ? arabicTitles[kind] : titles[kind]}
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              {isRtl ? subtitles[kind].ar : subtitles[kind].en}
            </p>
          </div>
        </div>

        {/* Action Controls — Single Row on Mobile, Unchanged on Desktop */}
        <div className="grid grid-cols-4 sm:flex sm:flex-nowrap items-center gap-1.5 sm:gap-2 py-0.5 sm:shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 sm:h-8.5 px-1.5 sm:px-3 rounded-lg border border-border bg-card hover:bg-muted text-foreground transition-colors text-[11px] sm:text-xs font-semibold cursor-pointer shrink-0 flex items-center justify-center gap-1 sm:gap-1.5"
            title={t('Refresh Report', 'تحديث التقرير')}
            disabled={query.isFetching || !org}
            onClick={() => void query.refetch()}
          >
            <RefreshCw
              size={12}
              className={cn(query.isFetching && 'animate-spin', 'text-muted-foreground shrink-0')}
            />
            <span className="truncate">{t('Refresh', 'تحديث')}</span>
          </Button>

          {(['csv', 'xlsx', 'pdf'] as const)
            .filter((f) => f !== 'pdf' || access.data?.features.includes('server_pdfs'))
            .map((format) => (
              <Button
                key={format}
                type="button"
                variant="outline"
                size="sm"
                className="h-8 sm:h-8.5 px-1.5 sm:px-3 rounded-lg border border-border bg-card hover:bg-muted text-foreground transition-colors text-[11px] sm:text-xs font-semibold cursor-pointer shrink-0 flex items-center justify-center gap-1 sm:gap-1.5"
                disabled={!report || query.isFetching || !!exporting}
                onClick={() => void download(format)}
              >
                {format === 'csv' ? (
                  <Download size={13} className="text-muted-foreground" />
                ) : format === 'xlsx' ? (
                  <FileSpreadsheet size={13} className="text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <FileText size={13} className="text-blue-600 dark:text-blue-400" />
                )}
                <span>{exporting === format ? '...' : format.toUpperCase()}</span>
              </Button>
            ))}
        </div>
      </div>

      {/* 2. Modern Filter Card */}
      <div className="p-4 px-5 rounded-2xl bg-card border border-border shadow-xs">
        <form
          className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            setFilters({ ...draft });
            setPage(1);
          }}
        >
          {kind !== 'balance-sheet' && kind !== 'trial-balance' && (
            <div className="space-y-1 flex-1">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Calendar size={12} />
                <span>{t('From Date', 'من تاريخ')}</span>
              </label>
              <ReportDateField
                value={draft.startDate}
                max={draft.endDate}
                todayLabel={t('Today', 'اليوم')}
                onChange={(val) => setDraft({ ...draft, startDate: val })}
              />
            </div>
          )}

          <div className="space-y-1 flex-1">
            <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Calendar size={12} />
              <span>
                {kind === 'balance-sheet' || kind === 'trial-balance'
                  ? t('As of / To Date', 'كما في تاريخ')
                  : t('To Date', 'إلى تاريخ')}
              </span>
            </label>
            <ReportDateField
              value={draft.endDate}
              min={
                kind === 'balance-sheet' || kind === 'trial-balance'
                  ? undefined
                  : draft.startDate
              }
              todayLabel={t('Today', 'اليوم')}
              onChange={(val) =>
                setDraft({
                  ...draft,
                  endDate: val,
                  startDate:
                    kind === 'balance-sheet' || kind === 'trial-balance'
                      ? val.slice(0, 4) + '-01-01'
                      : draft.startDate,
                })
              }
            />
          </div>

          <div className="space-y-1 sm:w-36">
            <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <DollarSign size={12} />
              <span>{t('Currency', 'العملة')}</span>
            </label>
            <input
              pattern="[A-Za-z]{3}"
              maxLength={3}
              required
              value={draft.currency}
              onChange={(e) =>
                setDraft({ ...draft, currency: e.target.value.toUpperCase() })
              }
              className="h-9 w-full rounded-xl border border-border bg-background px-3 text-xs font-mono font-bold uppercase focus:ring-2 focus:ring-primary/20 outline-none"
            />
          </div>

          <Button
            type="submit"
            className="h-9 px-5 rounded-xl btn-primary text-xs font-bold gap-1.5 cursor-pointer shadow-xs shrink-0"
          >
            <Filter size={14} />
            <span>{t('Apply', 'تطبيق')}</span>
          </Button>
        </form>
      </div>

      {/* Account Ledger Account Selector Card */}
      {kind === 'account-ledger' && (() => {
        const matchedAccount = accounts.data?.items.find((a) => a.accountId === accountId);
        const selectedAccountLabel = matchedAccount
          ? `${matchedAccount.code} - ${isRtl ? matchedAccount.nameArabic : matchedAccount.nameEnglish}`
          : account
            ? String(report?.accountNameEn || account)
            : t('Select account', 'اختر الحساب');

        return (
          <div className="p-3.5 sm:p-4 sm:px-5 rounded-2xl bg-card border border-border shadow-xs space-y-1.5">
            <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <BookOpen size={12} />
              <span>{t('Select Ledger Account', 'اختر حساب الأستاذ')}</span>
            </label>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <Popover open={accountPickerOpen} onOpenChange={setAccountPickerOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label={t('Select Ledger Account', 'اختر حساب الأستاذ')}
                      className="h-9 w-full rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground cursor-pointer hover:border-[#027C45]/50 focus:ring-2 focus:ring-primary/20 outline-none flex items-center justify-between gap-2 transition-colors"
                    >
                      <span className="truncate text-start">{selectedAccountLabel}</span>
                      <ChevronDown
                        size={14}
                        className={cn(
                          'text-muted-foreground shrink-0 transition-transform duration-150',
                          accountPickerOpen && 'rotate-180',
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
                      {account &&
                        !accounts.data?.items.some((a) => a.accountId === account) && (
                          <button
                            type="button"
                            onClick={() => {
                              setAccount(account);
                              setPage(1);
                              setAccountPickerOpen(false);
                            }}
                            className={cn(
                              'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-start text-xs font-medium transition-colors cursor-pointer',
                              accountId === account
                                ? 'bg-[#027C45]/10 text-[#027C45] font-semibold'
                                : 'text-foreground hover:bg-muted',
                            )}
                          >
                            <span className="truncate">
                              {String(report?.accountNameEn || account)}
                            </span>
                            {accountId === account && (
                              <Check size={14} className="shrink-0 text-[#027C45]" />
                            )}
                          </button>
                        )}
                      {accounts.data?.items.map((a) => {
                        const isSelected = a.accountId === accountId;
                        return (
                          <button
                            key={a.accountId}
                            type="button"
                            onClick={() => {
                              setAccount(a.accountId);
                              setPage(1);
                              setAccountPickerOpen(false);
                            }}
                            className={cn(
                              'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-start text-xs font-medium transition-colors cursor-pointer',
                              isSelected
                                ? 'bg-[#027C45]/10 text-[#027C45] font-semibold'
                                : 'text-foreground hover:bg-muted',
                            )}
                          >
                            <span className="truncate">
                              <span className="font-mono font-bold">{a.code}</span>
                              {' - '}
                              {isRtl ? a.nameArabic : a.nameEnglish}
                            </span>
                            {isSelected && (
                              <Check size={14} className="shrink-0 text-[#027C45]" />
                            )}
                          </button>
                        );
                      })}
                      {!accounts.data?.items.length && !account && (
                        <div className="px-2.5 py-3 text-center text-xs text-muted-foreground">
                          {t('No accounts available', 'لا توجد حسابات متاحة')}
                        </div>
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 w-9 p-0 rounded-xl cursor-pointer"
                  aria-label="Previous account page"
                  title="Previous account page"
                  disabled={accountPage === 1 || accounts.isFetching}
                  onClick={() => setAccountPage((p) => p - 1)}
                >
                  <ChevronLeft size={16} />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 w-9 p-0 rounded-xl cursor-pointer"
                  aria-label="Next account page"
                  title="Next account page"
                  disabled={
                    accountPage * 25 >= (accounts.data?.total || 0) || accounts.isFetching
                  }
                  onClick={() => setAccountPage((p) => p + 1)}
                >
                  <ChevronRight size={16} />
                </Button>
              </div>
            </div>
          </div>
        );
      })()}

      {accounts.isError && kind === 'account-ledger' && (
        <div
          role="alert"
          className="p-3.5 px-4 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-semibold flex items-center gap-2"
        >
          <AlertCircle size={15} />
          <span>{getErrorMessage(accounts.error, t('Account list could not be loaded.', 'تعذر تحميل قائمة الحسابات.'))}</span>
        </div>
      )}

      {query.isLoading && (
        <div role="status" className="p-12 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-2">
          <RefreshCw size={20} className="animate-spin text-primary" />
          <span>{t('Calculating financial balances from Riyadh general ledger...', 'جاري احتساب أرصدة الأستاذ العام...')}</span>
        </div>
      )}

      {query.isError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-semibold flex items-center gap-2"
        >
          <AlertCircle size={16} className="shrink-0" />
          <span>{getErrorMessage(query.error, t('Report could not be loaded.', 'تعذر جلب التقرير.'))}</span>
        </div>
      )}

      {report && (
        <>
          {/* Period Range & Verification Pill */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground font-semibold">
              <span className="bg-muted px-2.5 py-1 rounded-lg border border-border font-mono text-foreground text-[11px]">
                {filters.startDate} &rarr; {filters.endDate}
              </span>
              <span className="bg-muted px-2.5 py-1 rounded-lg border border-border font-mono text-primary font-bold text-[11px]">
                {report.currency}
              </span>
            </div>

            {report.isBalanced !== undefined && (
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border',
                  report.isBalanced
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                )}
              >
                {report.isBalanced ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                <span>
                  {report.isBalanced
                    ? t('Balanced Ledger', 'الميزان متطابق')
                    : t('Out of Balance', 'غير متطابق')}
                </span>
              </span>
            )}
          </div>

          {/* 3. Executive KPI Summary Cards */}
          <div className={cn('grid gap-2.5 sm:gap-3 grid-cols-2', summary[kind].length >= 5 ? 'lg:grid-cols-5' : summary[kind].length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4')}>
            {summary[kind].map((key, idx) => {
              const visual = getMetricCardVisual(key, String(report[key]), report.isBalanced);
              const VisualIcon = visual.icon;
              const isOddLast = summary[kind].length % 2 === 1 && idx === summary[kind].length - 1;
              return (
                <div
                  key={key}
                  className={cn(
                    'p-4 rounded-xl bg-card border border-border hover:border-primary/40 shadow-xs transition-all select-none hover:shadow-sm min-w-0',
                    isOddLast && 'col-span-2 lg:col-span-1'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] sm:text-[11px] font-bold sm:font-semibold text-muted-foreground truncate">
                      {label(key)} {visual.labelExtra}
                    </span>
                    <div className={cn('w-8 h-8 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center shrink-0', visual.iconClass)}>
                      <VisualIcon className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    </div>
                  </div>
                  <div className={cn('text-xl font-extrabold mt-2.5 sm:mt-2 tabular-nums break-words leading-tight', visual.valClass)}>
                    {exactReportAmount(report[key])}
                    <span className="text-xs sm:text-[11px] font-sans font-semibold text-muted-foreground ml-1.5">
                      {report.currency}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Warnings and Classification Notices */}
          {report.warnings?.map((w) => (
            <div
              key={w}
              role="status"
              className="p-3 px-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center gap-2"
            >
              <AlertCircle size={15} className="shrink-0 text-amber-600" />
              <span>{w}</span>
            </div>
          ))}

          {report.classificationNotice && (
            <div className="p-3 px-4 rounded-xl bg-muted/40 border border-border text-xs text-muted-foreground">
              {report.classificationNotice}
            </div>
          )}

          {/* 4. Trial Balance Detailed Table Card */}
          {kind === 'trial-balance' && (
            <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 bg-muted/20">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Scale size={16} />
                  </div>
                  <div>
                    <h2 className="font-bold text-foreground text-sm">
                      {isRtl ? 'أرصدة حسابات الأستاذ العام' : 'General Ledger Account Balances'}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {(report.items || []).length} {t('accounts', 'حساب')} &bull; {report.currency} &bull; {t('Posted entries only', 'القيود المرحلة فقط')}
                    </p>
                  </div>
                </div>

                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border',
                    report.isBalanced
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                  )}
                >
                  {report.isBalanced ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                  <span>
                    {report.isBalanced
                      ? t('Balanced', 'متطابق')
                      : t('Out of balance', 'غير متطابق')}
                  </span>
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-xs">
                  <thead className="bg-muted/40 border-b border-border text-left rtl:text-right">
                    <tr>
                      <th className="px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px]">
                        {t('Account code', 'رمز الحساب')}
                      </th>
                      <th className="px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px]">
                        {t('Account name', 'اسم الحساب')}
                      </th>
                      <th className="px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px] text-end">
                        {t('Debit', 'مدين')} ({report.currency})
                      </th>
                      <th className="px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px] text-end">
                        {t('Credit', 'دائن')} ({report.currency})
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {(report.items || []).map((row) => (
                      <tr
                        key={row.accountId}
                        className="hover:bg-muted/30 transition-colors"
                      >
                        <td className="px-5 py-3 whitespace-nowrap">
                          <span className="font-mono font-bold text-foreground text-xs bg-muted/60 px-2 py-0.5 rounded-md border border-border">
                            {row.code}
                          </span>
                        </td>
                        <td className="px-5 py-3 font-medium text-foreground">
                          {isRtl ? row.nameArabic || row.nameEnglish : row.nameEnglish}
                        </td>
                        <td className="px-5 py-3 text-end font-mono font-bold text-foreground tabular-nums">
                          {exactReportAmount(row.debit)}
                        </td>
                        <td className="px-5 py-3 text-end font-mono font-bold text-foreground tabular-nums">
                          {exactReportAmount(row.credit)}
                        </td>
                      </tr>
                    ))}

                    {!report.items?.length && (
                      <tr>
                        <td
                          colSpan={4}
                          className="py-12 text-center text-xs text-muted-foreground"
                        >
                          {t('No account balances found in this period.', 'لا توجد أرصدة حسابات في هذه الفترة.')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot className="border-t-2 border-border bg-muted/40 font-bold text-xs">
                    <tr>
                      <td colSpan={2} className="px-5 py-3.5 text-foreground text-sm uppercase tracking-wide">
                        {t('Total Summary', 'المجموع الكلي')}
                      </td>
                      <td className="px-5 py-3.5 text-end font-mono font-bold text-sm text-foreground tabular-nums">
                        {exactReportAmount(report.totalDebit)}
                      </td>
                      <td className="px-5 py-3.5 text-end font-mono font-bold text-sm text-foreground tabular-nums">
                        {exactReportAmount(report.totalCredit)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          )}

          {/* Account Ledger Specific Layout */}
          {kind === 'account-ledger' && (
            <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
              <div className="p-4 px-5 border-b border-border bg-muted/20 flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-foreground text-sm">
                    {t('Account Transactions', 'حركات الحساب')}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {report.total || 0} {t('movements', 'حركة')} &bull; Page {page} of{' '}
                    {Math.max(1, Math.ceil((report.total || 0) / 25))}
                  </p>
                </div>
              </div>
              {table(report.entries || [], [
                'date',
                'reference',
                'source',
                'description',
                'debit',
                'credit',
                'runningBalance',
              ])}
              <div className="flex items-center justify-between border-t border-border px-4 py-3 bg-muted/20 text-xs">
                <span className="text-muted-foreground font-medium">
                  {report.total || 0} {t('movements', 'حركة')} &bull; Page {page} of{' '}
                  {Math.max(1, Math.ceil((report.total || 0) / 25))}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 w-8 p-0 rounded-lg cursor-pointer"
                    aria-label="Previous ledger page"
                    title="Previous page"
                    disabled={page === 1 || query.isFetching}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    {isRtl ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
                  </Button>
                  <span className="px-2 font-mono font-bold text-foreground text-xs">
                    {page} / {Math.max(1, Math.ceil((report.total || 0) / 25))}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 w-8 p-0 rounded-lg cursor-pointer"
                    aria-label="Next ledger page"
                    title="Next page"
                    disabled={page * 25 >= (report.total || 0) || query.isFetching}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    {isRtl ? <ChevronLeft size={15} /> : <ChevronRight size={15} />}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Categorized Balance Sections (Profit & Loss / Balance Sheet) */}
          {[
            'revenueCategories',
            'costOfSalesCategories',
            'expenseCategories',
            'assetsSections',
            'liabilitiesSections',
            'equitySections',
          ].map((key) =>
            (report[key] as Section[] | undefined)?.map((s, index) => (
              <section
                key={key + index}
                className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
              >
                <div className="flex items-center justify-between border-b border-border px-5 py-3.5 bg-muted/20">
                  <h2 className="font-bold text-foreground text-sm">
                    {s.titleEn || s.categoryNameEn}
                  </h2>
                  <div className="font-mono font-bold text-foreground text-sm">
                    {exactReportAmount(s.totalBalance || s.totalAmount)}{' '}
                    <span className="text-xs text-muted-foreground font-sans">{report.currency}</span>
                  </div>
                </div>
                {table(
                  (s.accounts || s.items || []).map((r) => ({
                    ...r,
                    amount: r.amount || r.balance,
                  })),
                  ['code', 'nameEnglish', 'amount']
                )}
              </section>
            ))
          )}

          {/* VAT Return Boxes */}
          {['salesBoxes', 'purchaseBoxes'].map(
            (key) =>
              Boolean(report[key]) && (
                <section
                  key={key}
                  className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
                >
                  <div className="border-b border-border px-5 py-3.5 bg-muted/20">
                    <h2 className="font-bold text-foreground text-sm">{label(key)}</h2>
                  </div>
                  {table(report[key] as Row[], ['titleEn', 'taxableAmount', 'vatAmount'])}
                </section>
              )
          )}
        </>
      )}
    </div>
  );
}
