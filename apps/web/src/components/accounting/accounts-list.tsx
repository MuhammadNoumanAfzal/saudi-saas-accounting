import {AccountTypeSelect} from './account-type-select';
import { useState } from 'react';
import { useTranslation, Button } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { 
  useGetCurrentSession, 
  useListAccounts,
  getListAccountsQueryKey,
  customFetch
} from '@workspace/api-client-react';
import type { Account } from '@workspace/api-client-react';
import { useDebounce } from '@/hooks/use-debounce';
import { useQueryClient } from '@tanstack/react-query';
import { 
  Landmark, Plus, Search, Filter, RefreshCw, ShieldCheck, DownloadCloud, Tag, Calendar, Pencil
} from 'lucide-react';
import { AccountKpiCards } from './account-kpi-cards';
import { AccountTable } from './account-table';
import { AccountCreateSheet } from './account-create-sheet';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function AccountsList() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data: session } = useGetCurrentSession();
  const orgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const debouncedSearch = useDebounce(search, 300);
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editAccount, setEditAccount] = useState<Account | null>(null);
  const [viewAccount, setViewAccount] = useState<Account | null>(null);

  const queryParams = {
    search: debouncedSearch || undefined,
    type: (typeFilter as any) || undefined,
  };

  // Fast React Query caching (10 mins staleTime for 0ms instant load latency)
  const { data, isLoading, refetch } = useListAccounts(orgId, queryParams as any, {
    query: {
      enabled: Boolean(orgId),
      staleTime: 0,
      refetchOnMount: 'always',
      gcTime: 30 * 60 * 1000,
      refetchOnWindowFocus: true,
      queryKey: getListAccountsQueryKey(orgId, queryParams as any),
    },
  });

  const accounts: Account[] = data?.items || [];

  const handleDeleteAccount = async (account: Account) => {
    if (account.isSystemAccount) {
      showAlert.error(
        t('System Account', 'حساب نظامي'),
        t('System accounts cannot be deleted as they are bound to ZATCA & SOCPA standard ledgers.', 'لا يمكن حذف الحسابات النظامية المرتبطة بالسجلات المحاسبية والضريبية المعتمدة.')
      );
      return;
    }

    const confirmed = await showAlert.confirm(
      t(`Delete Account ${account.code}?`, `حذف الحساب ${account.code}؟`),
      t(`Are you sure you want to delete ${account.nameArabic} (${account.nameEnglish})? This action cannot be undone.`, `هل أنت تأكد من رغبتك في حذف ${account.nameArabic}؟ لا يمكن التراجع عن هذا الإجراء.`),
      t('Yes, Delete', 'نعم، حذف'),
      t('Cancel', 'إلغاء')
    );

    if (!confirmed) return;

    // Optimistically remove from React Query cache for 0ms instant UI response
    const queryKey = getListAccountsQueryKey(orgId, queryParams as any);
    queryClient.setQueryData(queryKey, (oldData: any) => {
      if (!oldData || !oldData.items) return oldData;
      return {
        ...oldData,
        items: oldData.items.filter((item: any) => item.id !== account.id),
        total: Math.max(0, (oldData.total || 1) - 1),
      };
    });

    showAlert.toast(
      t('Account Deleted Successfully!', 'تم حذف الحساب بنجاح!'),
      'success'
    );

    try {
      await customFetch(`/api/organizations/${orgId}/accounting/accounts/${account.id}`, {
        method: 'DELETE',
      });
      queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey(orgId) });
    } catch (err: any) {
      console.error(err);
      queryClient.invalidateQueries({ queryKey: getListAccountsQueryKey(orgId) });
      showAlert.error(t('Delete Failed', 'فشل الحذف'), getErrorMessage(err, t('Failed to delete account.', 'تعذر حذف الحساب.')));
    }
  };

  const handleExportCSV = () => {
    if (accounts.length === 0) return;
    const headers = ['Code', 'Arabic Name', 'English Name', 'Type', 'Subtype', 'System Account'];
    const rows = accounts.map(a => [
      `"${a.code}"`,
      `"${a.nameArabic}"`,
      `"${a.nameEnglish}"`,
      `"${a.type}"`,
      `"${a.subtype}"`,
      a.isSystemAccount ? 'System' : 'Custom'
    ]);
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `chart_of_accounts_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showAlert.toast(t('CSV Exported Successfully!', 'تم تصدير الدليل بنجاح!'), 'success');
  };

  return (
    <div className="space-y-3.5 fade-up pb-8">
      {/* Clean Header & Action Toolbar Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 px-5 rounded-xl bg-card border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20 shadow-xs">
            <Landmark className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">{t('Chart of Accounts', 'شجرة الحسابات')}</h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t('Standardized general ledger accounts for assets, liabilities, revenue & expenses.', 'دليل الحسابات الموحد للأصول والالتزامات والإيرادات والمصروفات.')}
            </p>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 shrink-0">
          <Button
            type="button"
            onClick={() => refetch()}
            variant="outline"
            size="sm"
            className="h-8.5 px-3 rounded-lg border border-border bg-card hover:bg-muted text-foreground transition-colors text-xs font-semibold cursor-pointer shrink-0 flex items-center gap-1.5"
            title={t('Refresh Data', 'تحديث')}
          >
            <RefreshCw className="w-3.5 h-3.5 text-muted-foreground" />
            <span>{t('Refresh', 'تحديث')}</span>
          </Button>

          <Button
            type="button"
            onClick={handleExportCSV}
            variant="outline"
            size="sm"
            className="h-8.5 px-3 rounded-lg border border-border bg-card hover:bg-muted text-foreground transition-colors text-xs font-semibold cursor-pointer shrink-0 flex items-center gap-1.5"
          >
            <DownloadCloud className="w-3.5 h-3.5 text-muted-foreground" />
            <span>{t('Export', 'تصدير')}</span>
          </Button>

          <Button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="h-8.5 px-3.5 rounded-lg btn-primary shadow-xs hover:shadow-sm transition-all text-xs font-semibold cursor-pointer shrink-0 flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>{t('New Account', 'إضافة حساب جديد')}</span>
          </Button>
        </div>
      </div>

      {/* Summary KPI Cards Component */}
      <AccountKpiCards 
        accounts={accounts} 
        isLoading={isLoading} 
        selectedType={typeFilter}
        onSelectType={setTypeFilter}
      />

      {/* Main Table Card with Search & Category Filter */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
        <div className="p-4 border-b border-border bg-muted/20 flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="relative flex-1 w-full">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground rtl:left-auto rtl:right-3 pointer-events-none z-10" />
            <input 
              value={search} 
              onChange={e => { setSearch(e.target.value); setPage(1); }} 
              placeholder={t('Search by account code or name...', 'البحث بالرمز أو اسم الحساب...')}
              className="field !pl-10 rtl:!pl-3.5 rtl:!pr-10 bg-background h-10 rounded-xl w-full text-xs font-semibold" 
            />
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <Filter size={15} className="text-muted-foreground shrink-0" />
            <AccountTypeSelect value={typeFilter} onChange={(v) => { setTypeFilter(v); setPage(1); }}/>
          </div>
        </div>

        {/* Account Table Component */}
        {(() => {
          const totalItems = accounts.length;
          const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
          const safePage = Math.min(page, totalPages);
          const startIdx = (safePage - 1) * pageSize;
          const paginatedAccounts = accounts.slice(startIdx, startIdx + pageSize);
          return (
            <>
              <AccountTable 
                accounts={paginatedAccounts}
                isLoading={isLoading}
                search={search}
                typeFilter={typeFilter}
                onViewAccount={setViewAccount}
                onEditAccount={setEditAccount}
                onDeleteAccount={handleDeleteAccount}
                onCreateClick={() => setCreateOpen(true)}
              />

              {/* Pagination Controls */}
              {totalItems > 0 && (
                <div className="px-4 py-3 border-t border-border bg-muted/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <span>{t('Rows per page:', 'صفوف لكل صفحة:')}</span>
                    <select
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setPage(1);
                      }}
                      className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-bold text-foreground cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary"
                    >
                      {[10, 20, 30, 50, 100].map((size) => (
                        <option key={size} value={size}>{size}</option>
                      ))}
                    </select>
                    <span className="ml-2">
                      {t(
                        `Showing ${startIdx + 1}–${Math.min(startIdx + pageSize, totalItems)} of ${totalItems}`,
                        `عرض ${startIdx + 1}–${Math.min(startIdx + pageSize, totalItems)} من ${totalItems}`
                      )}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={safePage <= 1}
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      className="h-8 px-3 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40"
                    >
                      {t('Previous', 'السابق')}
                    </Button>
                    <span className="px-2.5 text-xs font-bold text-foreground">
                      {safePage} / {totalPages}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                      className="h-8 px-3 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40"
                    >
                      {t('Next', 'التالي')}
                    </Button>
                  </div>
                </div>
              )}
            </>
          );
        })()}
      </div>

      {/* Account Create Sheet */}
      <AccountCreateSheet
        open={createOpen}
        onOpenChange={setCreateOpen}
        orgId={orgId}
        onSuccess={() => {
          setCreateOpen(false);
          refetch();
        }}
      />

      {/* Account Edit Sheet */}
      <AccountCreateSheet
        open={Boolean(editAccount)}
        onOpenChange={(nextOpen) => { if (!nextOpen) setEditAccount(null); }}
        orgId={orgId}
        initialAccount={editAccount}
        onSuccess={() => {
          setEditAccount(null);
          refetch();
        }}
      />

      {/* Account Details View Modal */}
      <Dialog open={Boolean(viewAccount)} onOpenChange={(open) => { if (!open) setViewAccount(null); }}>
        <DialogContent className="max-w-md rounded-2xl p-6 bg-card border border-border shadow-xl">
          <DialogHeader className="pb-4 border-b border-border">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center px-3 py-1 rounded-lg bg-primary/10 text-primary font-mono font-extrabold text-xs border border-primary/20">
                {viewAccount?.code}
              </span>
              {viewAccount?.isSystemAccount ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                  <ShieldCheck size={12} /> SOCPA System Account
                </span>
              ) : (
                <span className="inline-flex items-center text-[11px] font-bold bg-muted text-muted-foreground px-2.5 py-0.5 rounded-full border border-border">
                  Custom Account
                </span>
              )}
            </div>
            <DialogTitle className="text-xl font-black tracking-tight text-foreground mt-3">
              {viewAccount?.nameArabic}
            </DialogTitle>
            <div className="text-xs font-medium text-muted-foreground">
              {viewAccount?.nameEnglish}
            </div>
          </DialogHeader>

          {viewAccount && (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-muted/30 border border-border/50">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-muted-foreground mb-1">
                    <Tag size={12} className="text-primary" />
                    <span>{t('Account Type', 'نوع الحساب')}</span>
                  </div>
                  <div className="text-xs font-extrabold text-foreground">
                    {viewAccount.type}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-muted/30 border border-border/50">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-muted-foreground mb-1">
                    <Calendar size={12} className="text-primary" />
                    <span>{t('Subtype', 'التصنيف الفرعي')}</span>
                  </div>
                  <div className="text-xs font-mono font-bold text-foreground truncate">
                    {viewAccount.subtype}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-muted/20 border border-border space-y-2 text-xs text-muted-foreground">
                <div className="flex justify-between items-center">
                  <span>{t('System Account', 'حساب نظامي')}</span>
                  <span className="font-bold text-foreground">{viewAccount.isSystemAccount ? t('Yes', 'نعم') : t('No', 'لا')}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span>{t('Status', 'الحالة')}</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">{t('Active', 'نشط')}</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setViewAccount(null)}
                  className="rounded-xl text-xs font-bold px-4 py-2 cursor-pointer"
                >
                  {t('Close', 'إغلاق')}
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    const acc = viewAccount;
                    setViewAccount(null);
                    setEditAccount(acc);
                  }}
                  className="btn-primary rounded-xl text-xs font-bold px-4 py-2 gap-1.5 cursor-pointer"
                >
                  <Pencil size={14} />
                  <span>{t('Edit Account', 'تعديل الحساب')}</span>
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
