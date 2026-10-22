import {AccountName} from '@/components/accounting/account-name';
import {Sheet,SheetContent,SheetHeader,SheetTitle,SheetDescription} from '@/components/ui/sheet';
import {Select,SelectTrigger,SelectValue,SelectContent,SelectItem} from '@/components/ui/select';
﻿import { useEffect, useMemo, useState } from 'react';
import { customFetch, useGetCurrentSession } from '@workspace/api-client-react';
import { useRef } from 'react';
import { Button, useTranslation } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { Building2, CheckCircle2, Pencil, Plus, RefreshCw, Scale, Trash2, WalletCards } from 'lucide-react';
import { BankStatementWorkspace } from '@/components/accounting/bank-statement-workspace';
import { PlanGate } from '@/components/plan-gate';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';

type BankAccount = {
  id: string;
  accountId: string;
  accountCode: string;
  name: string;
  bankName?: string | null;
  iban?: string | null;
  accountNumber?: string | null;
  accountType?: string | null;
  currency?: string;
  status?: string | null;
  balance?: string | number | null;
};

type BankMovement = {
  id: string;
  journalEntryId: string;
  date?: string | null;
  reference?: string | null;
  source?: string | null;
  description?: string | null;
  debit?: string | number | null;
  credit?: string | number | null;
  reconciledAt?: string | null;
  reconciledByUserId?: string | null;
  reconciliationNote?: string | null;
};

type ReconciliationSummary = {
  ledgerBalance: string;
  reconciledBalance: string;
  unreconciledDifference: string;
  movementCount: number;
  filteredCount: number;
};

type AccountForm = {
  id?: string;
  accountCode: string;
  name: string;
  accountType: 'BANK' | 'CASH';
  currency: string;
  bankName: string;
  iban: string;
  accountNumber: string;
};

const emptyForm: AccountForm = { accountCode: '', name: '', accountType: 'BANK', currency: 'SAR', bankName: '', iban: '', accountNumber: '' };

export function BankingPage() {
  const { t } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';
  const branchId = session?.preferences?.currentBranchId || '';
  const scopeRef = useRef(`${orgId}:${branchId}`);
  scopeRef.current = `${orgId}:${branchId}`;
  const bankingRequestRef = useRef(0);
  const currentMembership = session?.organizations?.find(item => item.organization.id === orgId);
  const canEditStatements = ['owner', 'admin', 'accountant'].includes(String(currentMembership?.role || '').toLowerCase());
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [summary, setSummary] = useState<ReconciliationSummary | null>(null);
  const [movements, setMovements] = useState<BankMovement[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<AccountForm>(emptyForm);
  const [filter, setFilter] = useState<'all' | 'reconciled' | 'unreconciled'>('all');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [reconciliationTarget, setReconciliationTarget] = useState<BankMovement | null>(null);
  const [reconciliationNote, setReconciliationNote] = useState('');
  const [reconciliationError, setReconciliationError] = useState('');
  const [reconciliationSaving, setReconciliationSaving] = useState(false);
  const reconciliationBusyRef = useRef(false);

  const selectedAccount = useMemo(() => accounts.find((account) => account.id === selectedId) || accounts[0], [accounts, selectedId]);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const money = (value: string | number | null | undefined) => Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const loadAccounts = async (requestId = bankingRequestRef.current) => {
    if (!orgId) return [] as BankAccount[];
    const requestScope = `${orgId}:${branchId}`;
    if (scopeRef.current !== requestScope) return [] as BankAccount[];
    const accountData = await customFetch<{ accounts: BankAccount[] }>(`/api/organizations/${orgId}/banking/accounts`, { responseType: 'json', headers: branchId ? {'X-Branch-Id':branchId} : {} });
    if (scopeRef.current !== requestScope || requestId !== bankingRequestRef.current) return [] as BankAccount[];
    const nextAccounts = accountData?.accounts || [];
    setAccounts(nextAccounts);
    if (nextAccounts.length && !nextAccounts.some((account) => account.id === selectedId)) setSelectedId(nextAccounts[0].id);
    return nextAccounts;
  };

  const loadReconciliation = async (accountId = selectedAccount?.id, nextPage = page, nextFilter = filter, requestId = bankingRequestRef.current) => {
    if (!orgId || !accountId) return;
    const requestScope = `${orgId}:${branchId}`;
    if (scopeRef.current !== requestScope) return;
    const params = new URLSearchParams({ bankAccountId: accountId, page: String(nextPage), pageSize: String(pageSize), filter: nextFilter });
    const reconciliation = await customFetch<{ summary: ReconciliationSummary; movements: BankMovement[]; pagination: { total: number } }>(`/api/organizations/${orgId}/banking/reconciliation?${params.toString()}`, { responseType: 'json', headers: branchId ? {'X-Branch-Id':branchId} : {} });
    if (scopeRef.current !== requestScope || requestId !== bankingRequestRef.current) return;
    setSummary(reconciliation.summary);
    setMovements(reconciliation.movements || []);
    setTotal(reconciliation.pagination?.total ?? reconciliation.summary?.filteredCount ?? 0);
  };

  const loadBanking = async (accountId = selectedAccount?.id, nextPage = page, nextFilter = filter) => {
    if (!orgId) return;
    const requestScope = `${orgId}:${branchId}`;
    if (scopeRef.current !== requestScope) return;
    const requestId = ++bankingRequestRef.current;
    setLoading(true);
    setMovements([]);
    setTotal(0);
    try {
      const nextAccounts = await loadAccounts(requestId);
      if (scopeRef.current !== requestScope || requestId !== bankingRequestRef.current) return;
      const effectiveId = accountId || nextAccounts[0]?.id || '';
      if (effectiveId) {
        setSelectedId(effectiveId);
        await loadReconciliation(effectiveId, nextPage, nextFilter, requestId);
      }
    } catch (error) {
      if (scopeRef.current !== requestScope || requestId !== bankingRequestRef.current) return;
      showAlert.error(t('Could not load banking ledger', 'Could not load banking ledger'), getErrorMessage(error));
    } finally {
      if (scopeRef.current === requestScope && requestId === bankingRequestRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    setReconciliationTarget(null);
    setAccounts([]);
    setSelectedId('');
    setMovements([]);
    setSummary(null);
    setPage(1);
    void loadBanking('', 1, filter);
  }, [orgId, branchId]);

  const selectAccount = (account: BankAccount) => {
    setSelectedId(account.id);
    setPage(1);
    void loadBanking(account.id, 1, filter);
  };

  const changeFilter = (nextFilter: 'all' | 'reconciled' | 'unreconciled') => {
    setFilter(nextFilter);
    setPage(1);
    void loadBanking(selectedAccount?.id, 1, nextFilter);
  };

  const submitAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!orgId) return;
    setSaving(true);
    try {
      const payload = { ...form, accountCode: form.accountCode.trim(), name: form.name.trim() };
      await customFetch(form.id ? `/api/organizations/${orgId}/banking/accounts/${form.id}` : `/api/organizations/${orgId}/banking/accounts`, {
        method: form.id ? 'PATCH' : 'POST',
        responseType: 'json',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      setForm(emptyForm);
      setFormOpen(false);
      await loadBanking(selectedAccount?.id, page, filter);
      showAlert.toast(t('Bank account saved', 'Bank account saved'), 'success');
    } catch (error) {
      showAlert.error(t('Could not save bank account', 'Could not save bank account'), getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const editAccount = (account: BankAccount) => {
    setForm({
      id: account.id,
      accountCode: account.accountCode,
      name: account.name,
      accountType: account.accountType === 'CASH' ? 'CASH' : 'BANK',
      currency: account.currency || 'SAR',
      bankName: account.bankName || '',
      iban: account.iban || '',
      accountNumber: account.accountNumber || '',
    });
    setFormOpen(true);
  };

  const deactivateAccount = async (account: BankAccount) => {
    if (!orgId) return;
    const confirmed = await showAlert.confirm(`Deactivate ${account.name}?`, 'Deactivate bank account');
    if (!confirmed) return;
    try {
      await customFetch(`/api/organizations/${orgId}/banking/accounts/${account.id}`, { method: 'DELETE' });
      await loadBanking('', 1, filter);
      showAlert.toast(t('Bank account deactivated', 'Bank account deactivated'), 'success');
    } catch (error) {
      showAlert.error(t('Could not deactivate bank account', 'Could not deactivate bank account'), getErrorMessage(error));
    }
  };

  const saveReconciliation = async (line: BankMovement, next: boolean, note = '') => {
    if (!orgId || reconciliationBusyRef.current) return;
    reconciliationBusyRef.current = true;
    setReconciliationSaving(true);
    setReconciliationError('');
    const requestScope = `${orgId}:${branchId}`;
    try {
      await customFetch(`/api/organizations/${orgId}/banking/reconciliation/${line.id}`, {
        method: 'PATCH',
        responseType: 'json',
        headers: { 'Content-Type': 'application/json', ...(branchId ? {'X-Branch-Id':branchId} : {}) },
        body: JSON.stringify({ reconciled: next, note: note.trim() || undefined }),
      });
      if (scopeRef.current !== requestScope) return;
      setReconciliationTarget(null);
      await loadBanking(selectedAccount?.id, page, filter);
    } catch (error) {
      if (scopeRef.current !== requestScope) return;
      if (next) setReconciliationError(getErrorMessage(error));
      else showAlert.error(t('Could not update reconciliation', 'تعذر تحديث التسوية'), getErrorMessage(error));
    } finally {
      reconciliationBusyRef.current = false;
      setReconciliationSaving(false);
    }
  };

  const toggleReconciled = (line: BankMovement) => {
    if (reconciliationBusyRef.current || !canEditStatements) return;
    if (line.reconciledAt) { void saveReconciliation(line, false); return; }
    setReconciliationTarget(line);
    setReconciliationNote(line.reconciliationNote || '');
    setReconciliationError('');
  };

  const goToPage = (nextPage: number) => {
    const safePage = Math.min(pageCount, Math.max(1, nextPage));
    setPage(safePage);
    void loadBanking(selectedAccount?.id, safePage, filter);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <Dialog open={!!reconciliationTarget} onOpenChange={open => { if (!open && !reconciliationBusyRef.current) setReconciliationTarget(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('Reconcile bank movement', 'تسوية الحركة البنكية')}</DialogTitle>
            <DialogDescription>{t('Add an optional note and confirm this movement as reconciled.', 'أضف ملاحظة اختيارية وأكد تسوية هذه الحركة.')}</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={event => { event.preventDefault(); if (reconciliationTarget) void saveReconciliation(reconciliationTarget, true, reconciliationNote); }}>
            <p className="text-sm text-muted-foreground">{reconciliationTarget?.reference || reconciliationTarget?.description}</p>
            <label className="block text-sm font-semibold" htmlFor="reconciliation-note">{t('Note', 'ملاحظة')}</label>
            <textarea id="reconciliation-note" autoFocus maxLength={1000} rows={3} value={reconciliationNote} onChange={event => setReconciliationNote(event.target.value)} disabled={reconciliationSaving} className="field w-full resize-y" placeholder={t('Add a reconciliation note…', 'أضف ملاحظة التسوية…')} />
            {reconciliationError && <p role="alert" className="text-sm text-destructive">{reconciliationError}</p>}
            <DialogFooter>
              <Button type="button" variant="secondary" disabled={reconciliationSaving} onClick={() => setReconciliationTarget(null)}>{t('Cancel', 'إلغاء')}</Button>
              <Button type="submit" disabled={reconciliationSaving}>{reconciliationSaving ? t('Saving…', 'جارٍ الحفظ…') : t('Confirm', 'تأكيد')}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase text-primary bg-primary/10 px-3 py-1 rounded-full border border-primary/20 mb-2">
            <WalletCards size={14} /> {t('Banking', 'Banking')}
          </div>
          <h1 className="text-2xl font-black tracking-tight text-foreground">{t('Bank Accounts & Reconciliation', 'Bank Accounts & Reconciliation')}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t('Cash and bank balances are calculated from posted double-entry journals.', 'Cash and bank balances are calculated from posted double-entry journals.')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => { setForm(emptyForm); setFormOpen((open) => !open); }} className="h-10 px-4 rounded-xl cursor-pointer flex items-center gap-2">
            <Plus size={16} /> {t('Bank Account', 'Bank Account')}
          </Button>
          <Button type="button" onClick={() => loadBanking()} disabled={loading} className="h-10 px-4 rounded-xl cursor-pointer disabled:cursor-not-allowed flex items-center gap-2">
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> {t('Refresh', 'Refresh')}
          </Button>
        </div>
      </div>

      <Sheet open={formOpen} onOpenChange={value=>{if(!saving)setFormOpen(value);}}><SheetContent className="w-full overflow-y-auto bg-card p-6 sm:max-w-md"><SheetHeader className="mb-6 border-b border-border pb-4"><SheetTitle>{form.id?'Edit bank / cash account':'New bank / cash account'}</SheetTitle><SheetDescription>Set the account name, ledger code and currency used for payments.</SheetDescription></SheetHeader>
        <form onSubmit={submitAccount} className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <label className="block sm:col-span-1 text-xs font-bold text-muted-foreground uppercase">Code
            <input value={form.accountCode} onChange={(event) => setForm({ ...form, accountCode: event.target.value })} disabled={Boolean(form.id)} className="mt-1 w-full h-10 rounded-xl border border-border bg-background px-3 font-mono disabled:opacity-60" placeholder="10201" />
          </label>
          <label className="block sm:col-span-2 text-xs font-bold text-muted-foreground uppercase">Name
            <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="mt-1 w-full h-10 rounded-xl border border-border bg-background px-3" placeholder="Riyadh Bank Current Account" />
          </label>
          <label className="block text-xs font-bold text-muted-foreground uppercase">Type
            <Select value={form.accountType} onValueChange={value=>setForm({...form,accountType:value as 'BANK'|'CASH'})}><SelectTrigger aria-label="Account type" className="mt-1 h-10 rounded-xl"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="BANK">Bank</SelectItem><SelectItem value="CASH">Cash</SelectItem></SelectContent></Select>
          </label>
          <label className="block text-xs font-bold text-muted-foreground uppercase">Currency
            <Select value={form.currency} onValueChange={currency=>setForm({...form,currency})}><SelectTrigger aria-label="Account currency" className="mt-1 h-10 rounded-xl"><SelectValue/></SelectTrigger><SelectContent>{['SAR','USD','EUR','GBP','AED'].map(currency=><SelectItem key={currency} value={currency}>{currency}</SelectItem>)}</SelectContent></Select>
          </label>
          <label className="block text-xs font-bold text-muted-foreground uppercase">Bank
            <input value={form.bankName} onChange={(event) => setForm({ ...form, bankName: event.target.value })} className="mt-1 w-full h-10 rounded-xl border border-border bg-background px-3" />
          </label>
          <div className="order-last flex justify-end gap-2 border-t border-border pt-4 sm:col-span-2">
            <Button type="submit" disabled={saving} className="h-10 px-4 rounded-xl cursor-pointer disabled:cursor-not-allowed">{saving ? 'Saving...' : 'Save'}</Button>
            <Button type="button" variant="secondary" disabled={saving} onClick={() => setFormOpen(false)} className="h-10 px-4 rounded-xl cursor-pointer">Cancel</Button>
          </div>
          <label className="block sm:col-span-2 text-xs font-bold text-muted-foreground uppercase">IBAN
            <input value={form.iban} onChange={(event) => setForm({ ...form, iban: event.target.value })} className="mt-1 w-full h-10 rounded-xl border border-border bg-background px-3 font-mono" />
          </label>
          <label className="block sm:col-span-2 text-xs font-bold text-muted-foreground uppercase">Account Number
            <input value={form.accountNumber} onChange={(event) => setForm({ ...form, accountNumber: event.target.value })} className="mt-1 w-full h-10 rounded-xl border border-border bg-background px-3 font-mono" />
          </label>
        </form>
      </SheetContent></Sheet>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {accounts.map((account) => (
          <button key={account.id} type="button" onClick={() => selectAccount(account)} className={`text-left rounded-2xl border p-5 shadow-xs transition-all cursor-pointer hover:border-primary/50 ${selectedAccount?.id === account.id ? 'border-primary bg-primary/5' : 'border-border/80 bg-card'}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="p-2 rounded-xl bg-primary/10 text-primary"><Building2 size={18} /></div>
              <span className="font-mono text-[11px] font-bold text-muted-foreground">{account.accountCode}</span>
            </div>
            <div className="mt-4"><AccountName english={account.name}/></div>
            <div className="mt-2 text-2xl font-black text-foreground">{account.currency||'SAR'} {money(account.balance)}</div><p className="text-xs text-muted-foreground">Account currency: {account.currency || 'SAR'}</p>
            <div className="mt-3 flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase">{account.accountType || 'BANK'} · {account.status || 'ACTIVE'}</p>
              <span className="flex gap-1">
                <span onClick={(event) => { event.stopPropagation(); editAccount(account); }} className="p-1.5 rounded-lg hover:bg-primary/10 text-primary" title="Edit"><Pencil size={14} /></span>
                <span onClick={(event) => { event.stopPropagation(); deactivateAccount(account); }} className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-600" title="Deactivate"><Trash2 size={14} /></span>
              </span>
            </div>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs"><p className="text-[11px] font-extrabold uppercase text-muted-foreground">Ledger Balance</p><div className="mt-2 text-xl font-black">SAR {money(summary?.ledgerBalance)}</div></div>
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs"><p className="text-[11px] font-extrabold uppercase text-muted-foreground">Reconciled Balance</p><div className="mt-2 text-xl font-black text-emerald-600">SAR {money(summary?.reconciledBalance)}</div></div>
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs"><p className="text-[11px] font-extrabold uppercase text-muted-foreground">Unreconciled Difference</p><div className="mt-2 text-xl font-black text-amber-600">SAR {money(summary?.unreconciledDifference)}</div></div>
        <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs"><p className="text-[11px] font-extrabold uppercase text-muted-foreground">Movements</p><div className="mt-2 text-xl font-black">{summary?.movementCount || 0}</div></div>
      </div>

      {orgId && selectedAccount?.id && <PlanGate organizationId={orgId} feature="bank_import_matching"><BankStatementWorkspace key={`${orgId}:${branchId}:${selectedAccount.id}`} organizationId={orgId} bankAccountId={selectedAccount.id} branchId={branchId} canEdit={canEditStatements} onChanged={() => void loadBanking(selectedAccount.id, page, filter)} /></PlanGate>}

      <div className="rounded-2xl border border-border/80 bg-card shadow-xs overflow-hidden">
        <div className="p-5 border-b border-border/70 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2"><Scale size={18} className="text-primary" /><h2 className="text-base font-extrabold text-foreground">Basic Bank Reconciliation</h2></div>
          <div className="flex items-center gap-2">
            {(['all', 'unreconciled', 'reconciled'] as const).map((item) => (
              <button key={item} type="button" aria-pressed={filter===item} onClick={() => changeFilter(item)} className={`h-8 px-3 rounded-xl text-xs font-bold cursor-pointer border ${filter === item ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border text-muted-foreground hover:text-foreground'}`}>{item}</button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/60 text-muted-foreground uppercase"><tr><th className="p-3 text-left">Done</th><th className="p-3 text-left">Date</th><th className="p-3 text-left">Reference</th><th className="p-3 text-left">Source</th><th className="p-3 text-left">Description</th><th className="p-3 text-right">Debit</th><th className="p-3 text-right">Credit</th><th className="p-3 text-left">Note</th></tr></thead>
            <tbody className="divide-y divide-border/60">
              {movements.length ? movements.map((line) => (
                <tr key={line.id} className="hover:bg-muted/30">
                  <td className="p-3"><input type="checkbox" checked={Boolean(line.reconciledAt)} disabled={reconciliationSaving||!canEditStatements} onChange={() => toggleReconciled(line)} className="h-4 w-4 cursor-pointer disabled:cursor-not-allowed" title="Reconcile" /></td>
                  <td className="p-3 whitespace-nowrap">{line.date ? new Date(line.date).toLocaleDateString() : '-'}</td>
                  <td className="p-3 font-mono">{line.reference || '-'}</td>
                  <td className="p-3">{line.source || '-'}</td>
                  <td className="p-3 text-muted-foreground">{line.description || '-'}</td>
                  <td className="p-3 text-right font-semibold text-emerald-600">{money(line.debit)}</td>
                  <td className="p-3 text-right font-semibold text-red-600">{money(line.credit)}</td>
                  <td className="p-3 text-muted-foreground">{line.reconciledAt ? <span className="inline-flex items-center gap-1 text-emerald-600 font-bold"><CheckCircle2 size={13} /> {line.reconciliationNote || 'Reconciled'}</span> : '-'}</td>
                </tr>
              )) : <tr><td className="p-6 text-center text-muted-foreground" colSpan={8}>{loading ? 'Loading movements...' : 'No bank movements found.'}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="p-4 border-t border-border/70 flex items-center justify-between gap-3 text-xs">
          <span role="status" className="text-muted-foreground">{loading?'Loading filtered movements…':`Page ${page} of ${pageCount} · ${total} filtered movements`}</span>
          <div className="flex gap-2"><Button type="button" variant="outline" disabled={page <= 1} onClick={() => goToPage(page - 1)} className="h-8 px-3 rounded-xl cursor-pointer disabled:cursor-not-allowed">Previous</Button><Button type="button" variant="outline" disabled={page >= pageCount} onClick={() => goToPage(page + 1)} className="h-8 px-3 rounded-xl cursor-pointer disabled:cursor-not-allowed">Next</Button></div>
        </div>
      </div>
    </div>
  );
}
