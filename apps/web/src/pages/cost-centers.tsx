import { useState, useMemo } from 'react';
import { Link } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { useGetCurrentSession, customFetch } from '@workspace/api-client-react';
import { useTranslation, formatCurrency, cn } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Plus, RefreshCw, Search, Trash2, BarChart3, FolderKanban, DollarSign } from 'lucide-react';

const TYPE_BADGE: Record<string, string> = {
  PROJECT: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  DEPARTMENT: 'bg-sky-50 text-sky-700 border-sky-200',
  BRANCH: 'bg-violet-50 text-violet-700 border-violet-200',
};

export function CostCentersPage() {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId =
    session?.preferences?.currentOrganizationId ||
    session?.organizations?.[0]?.organization.id ||
    '';

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [allocTarget, setAllocTarget] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  // Create form
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [type, setType] = useState<'PROJECT' | 'DEPARTMENT' | 'BRANCH'>('PROJECT');
  const [budget, setBudget] = useState('50000');
  const [description, setDescription] = useState('');

  // Allocation form
  const [entryType, setEntryType] = useState<'REVENUE' | 'DIRECT_COST' | 'EXPENSE'>('REVENUE');
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  const { data: centers = [], isLoading, refetch } = useQuery<any[]>({
    queryKey: ['cost-centers', orgId],
    enabled: !!orgId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/cost-centers`),
  });

  const filtered = useMemo(() => {
    return centers.filter((c) => {
      if (typeFilter !== 'ALL' && c.type !== typeFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          String(c.nameEn || '').toLowerCase().includes(q) ||
          String(c.code || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [centers, search, typeFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameEn.trim()) return;
    setBusy(true);
    try {
      await customFetch(`/api/organizations/${orgId}/cost-centers`, {
        method: 'POST',
        body: JSON.stringify({ nameEn, nameAr, type, budget: Number(budget || 0), description }),
      });
      setCreateOpen(false);
      setNameEn('');
      setNameAr('');
      setDescription('');
      await refetch();
      showAlert.success(t('Cost Center Created', 'تم إنشاء مركز التكلفة'), t('Ready for budget and profitability tracking.', 'جاهز لتتبع الميزانية والربحية.'));
    } catch (err) {
      showAlert.error(t('Failed', 'فشل'), getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocTarget || !amount) return;
    setBusy(true);
    try {
      await customFetch(`/api/organizations/${orgId}/cost-centers/${allocTarget.id}/allocations`, {
        method: 'POST',
        body: JSON.stringify({ entryType, amount: Number(amount), reference, notes }),
      });
      setAllocTarget(null);
      setAmount('');
      setReference('');
      setNotes('');
      showAlert.success(t('Entry Recorded', 'تم تسجيل القيد'), t('Project profitability report updated.', 'تم تحديث تقرير ربحية المشاريع.'));
    } catch (err) {
      showAlert.error(t('Failed', 'فشل'), getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (cc: any) => {
    const ok = await showAlert.confirm(
      t(`Delete ${cc.nameEn}?`, `حذف ${cc.nameEn}؟`),
      t('This action cannot be undone.', 'لا يمكن التراجع عن هذا الإجراء.'),
      t('Delete', 'حذف'),
      t('Cancel', 'إلغاء')
    );
    if (!ok) return;
    try {
      await customFetch(`/api/organizations/${orgId}/cost-centers/${cc.id}`, { method: 'DELETE' });
      await refetch();
      showAlert.toast(t('Cost center deleted', 'تم الحذف'), 'success');
    } catch (err) {
      showAlert.error(t('Delete Failed', 'فشل الحذف'), getErrorMessage(err));
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 fade-up pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
          {t('Cost Centers & Projects', 'مراكز التكلفة والمشاريع')}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="h-9 rounded-xl">
            <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
          </Button>
          <Link href="/reports/project-profitability">
            <Button variant="outline" size="sm" className="h-9 rounded-xl text-xs font-semibold text-[#027C45] border-[#027C45]/30 gap-1.5">
              <BarChart3 className="w-3.5 h-3.5" /> {t('Profitability Report', 'تقرير الربحية')}
            </Button>
          </Link>
          <Button onClick={() => setCreateOpen(true)} className="h-9 px-3.5 rounded-xl bg-[#027C45] hover:bg-[#026437] text-white text-xs font-bold gap-1.5">
            <Plus className="w-4 h-4" /> {t('New Cost Center', 'مركز تكلفة جديد')}
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted-foreground absolute top-1/2 -translate-y-1/2 start-3" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search by code or name...', 'ابحث بالرمز أو الاسم...')}
              className="ps-9 rounded-xl"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-border bg-background text-sm font-medium"
          >
            <option value="ALL">{t('All Types', 'جميع الأنواع')}</option>
            <option value="PROJECT">PROJECT</option>
            <option value="DEPARTMENT">DEPARTMENT</option>
            <option value="BRANCH">BRANCH</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground uppercase">
                <th className="py-3 px-3 text-start">{t('Code', 'الرمز')}</th>
                <th className="py-3 px-3 text-start">{t('Name', 'الاسم')}</th>
                <th className="py-3 px-3 text-center">{t('Type', 'النوع')}</th>
                <th className="py-3 px-3 text-end">{t('Budget (SAR)', 'الميزانية')}</th>
                <th className="py-3 px-3 text-center">{t('Status', 'الحالة')}</th>
                <th className="py-3 px-3 text-end">{t('Actions', 'الإجراءات')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-muted-foreground">
                    {t('No cost centers yet. Create a Project, Department, or Branch to track profitability.', 'لا توجد مراكز تكلفة بعد.')}
                  </td>
                </tr>
              ) : (
                filtered.map((cc) => (
                  <tr key={cc.id} className="hover:bg-muted/30">
                    <td className="py-3 px-3 font-mono font-bold text-[#027C45]">{cc.code}</td>
                    <td className="py-3 px-3">
                      <p className="font-bold text-foreground">{isRtl ? cc.nameAr || cc.nameEn : cc.nameEn}</p>
                      {cc.description && <p className="text-xs text-muted-foreground">{cc.description}</p>}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className={cn('px-2.5 py-0.5 rounded-full text-[11px] font-bold border', TYPE_BADGE[cc.type] || TYPE_BADGE.PROJECT)}>
                        {cc.type}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-end font-bold tabular-nums">
                      {formatCurrency(Number(cc.budget || 0), 'SAR', isRtl ? 'ar-SA' : 'en-US')}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {cc.status}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setAllocTarget(cc)}
                          className="h-8 px-2.5 text-xs font-semibold text-[#027C45] border-[#027C45]/30 gap-1"
                        >
                          <DollarSign className="w-3.5 h-3.5" /> {t('Log Entry', 'تسجيل قيد')}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleDelete(cc)} className="h-8 w-8 p-0 text-rose-600 hover:bg-rose-50">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Cost Center Sheet */}
      <Sheet open={createOpen} onOpenChange={setCreateOpen}>
        <SheetContent side={isRtl ? 'left' : 'right'} className="w-full sm:max-w-md">
          <SheetHeader className="pb-4 border-b border-border">
            <SheetTitle className="flex items-center gap-2">
              <FolderKanban className="w-5 h-5 text-[#027C45]" />
              {t('New Cost Center', 'مركز تكلفة جديد')}
            </SheetTitle>
          </SheetHeader>
          <form onSubmit={handleCreate} className="space-y-4 mt-4">
            <div className="grid grid-cols-3 gap-1.5">
              {(['PROJECT', 'DEPARTMENT', 'BRANCH'] as const).map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => setType(tp)}
                  className={cn(
                    'py-2 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer',
                    type === tp ? 'bg-[#027C45] text-white border-[#027C45]' : 'bg-background text-muted-foreground border-border'
                  )}
                >
                  {tp}
                </button>
              ))}
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Name (English)', 'الاسم (إنجليزي)')} *</label>
              <Input value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Riyadh Metro ERP Rollout" required className="rounded-xl" />
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Name (Arabic)', 'الاسم (عربي)')}</label>
              <Input value={nameAr} onChange={(e) => setNameAr(e.target.value)} placeholder="مشروع مترو الرياض" className="rounded-xl" />
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Budget (SAR)', 'الميزانية')}</label>
              <Input type="number" min="0" step="any" value={budget} onChange={(e) => setBudget(e.target.value)} className="rounded-xl" />
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Description', 'الوصف')}</label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} className="rounded-xl" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} className="rounded-xl">{t('Cancel', 'إلغاء')}</Button>
              <Button type="submit" disabled={busy} className="rounded-xl bg-[#027C45] hover:bg-[#026437] text-white font-bold">
                {busy ? t('Saving...', 'جاري الحفظ...') : t('Create Cost Center', 'إنشاء')}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Log Revenue / Direct Cost / Expense Allocation Sheet */}
      <Sheet open={!!allocTarget} onOpenChange={(o) => !o && setAllocTarget(null)}>
        <SheetContent side={isRtl ? 'left' : 'right'} className="w-full sm:max-w-md">
          <SheetHeader className="pb-4 border-b border-border">
            <SheetTitle>{t('Log Project Entry', 'تسجيل قيد مشروع')} — {allocTarget?.code}</SheetTitle>
          </SheetHeader>
          <form onSubmit={handleAllocation} className="space-y-4 mt-4">
            <div className="grid grid-cols-3 gap-1.5">
              {(['REVENUE', 'DIRECT_COST', 'EXPENSE'] as const).map((et) => (
                <button
                  key={et}
                  type="button"
                  onClick={() => setEntryType(et)}
                  className={cn(
                    'py-2 px-1 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer truncate',
                    entryType === et ? 'bg-[#027C45] text-white border-[#027C45]' : 'bg-background text-muted-foreground border-border'
                  )}
                >
                  {et.replace('_', ' ')}
                </button>
              ))}
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Amount (SAR)', 'المبلغ')} *</label>
              <Input type="number" min="0.01" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} required className="rounded-xl" />
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Reference', 'المرجع')}</label>
              <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="INV-00001 / BILL-00002" className="rounded-xl" />
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Notes', 'ملاحظات')}</label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} className="rounded-xl" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAllocTarget(null)} className="rounded-xl">{t('Cancel', 'إلغاء')}</Button>
              <Button type="submit" disabled={busy} className="rounded-xl bg-[#027C45] hover:bg-[#026437] text-white font-bold">
                {busy ? t('Saving...', 'جاري الحفظ...') : t('Save Entry', 'حفظ')}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
