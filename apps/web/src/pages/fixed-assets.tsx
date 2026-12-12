import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useGetCurrentSession, customFetch } from '@workspace/api-client-react';
import { useTranslation, formatCurrency, cn } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Plus, RefreshCw, Search, Download, Trash2, TrendingDown, Eye, CalendarClock } from 'lucide-react';

const STATUS_BADGE: Record<string, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  FULLY_DEPRECIATED: 'bg-slate-100 text-slate-700 border-slate-200',
  DISPOSED: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function FixedAssetsPage() {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId =
    session?.preferences?.currentOrganizationId ||
    session?.organizations?.[0]?.organization.id ||
    '';

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  // Clean empty form state (zero pre-filled values)
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [category, setCategory] = useState('EQUIPMENT');
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [purchaseCost, setPurchaseCost] = useState('');
  const [salvageValue, setSalvageValue] = useState('');
  const [usefulLifeMonths, setUsefulLifeMonths] = useState('');
  const [notes, setNotes] = useState('');

  const { data: assets = [], isLoading, refetch } = useQuery<any[]>({
    queryKey: ['fixed-assets', orgId],
    enabled: !!orgId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/fixed-assets`),
  });

  const { data: depEntries = [], refetch: refetchEntries } = useQuery<any[]>({
    queryKey: ['fixed-asset-entries', orgId, selectedAsset?.id],
    enabled: !!orgId && !!selectedAsset?.id,
    queryFn: () => customFetch(`/api/organizations/${orgId}/fixed-assets/${selectedAsset.id}/entries`),
  });

  const filtered = useMemo(() => {
    return assets.filter((a) => {
      if (catFilter !== 'ALL' && a.category !== catFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          String(a.nameEn || '').toLowerCase().includes(q) ||
          String(a.assetCode || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [assets, search, catFilter]);

  const stats = useMemo(() => ({
    count: filtered.length,
    cost: filtered.reduce((acc, a) => acc + Number(a.purchaseCost || 0), 0),
    accum: filtered.reduce((acc, a) => acc + Number(a.accumulatedDepreciation || 0), 0),
    nbv: filtered.reduce((acc, a) => acc + Number(a.netBookValue || 0), 0),
  }), [filtered]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameEn.trim() || !purchaseCost || !usefulLifeMonths) return;
    setBusy(true);
    try {
      await customFetch(`/api/organizations/${orgId}/fixed-assets`, {
        method: 'POST',
        body: JSON.stringify({
          nameEn,
          nameAr,
          category,
          purchaseDate,
          purchaseCost: Number(purchaseCost),
          salvageValue: Number(salvageValue || 0),
          usefulLifeMonths: Number(usefulLifeMonths),
          notes,
        }),
      });
      setCreateOpen(false);
      setNameEn('');
      setNameAr('');
      setPurchaseCost('');
      setSalvageValue('');
      setUsefulLifeMonths('');
      setNotes('');
      await refetch();
      showAlert.success(t('Fixed Asset Registered', 'تم تسجيل الأصل الثابت'), t('Straight-line depreciation schedule is ready.', 'جدول الإهلاك الشهري جاهز.'));
    } catch (err) {
      showAlert.error(t('Failed', 'فشل'), getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePostDepreciation = async (asset: any) => {
    setSelectedAsset(null);
    const ok = await showAlert.confirm(
      t(`Post Monthly Depreciation for ${asset.assetCode}?`, `ترحيل الإهلاك الشهري للأصل ${asset.assetCode}؟`),
      t(`Posts SAR ${Number(asset.monthlyDepreciation || 0).toFixed(2)} (Dr Depreciation Expense / Cr Accumulated Depreciation).`, `سيتم ترحيل قيد إهلاك بقيمة ${Number(asset.monthlyDepreciation || 0).toFixed(2)} ريال.`),
      t('Post Depreciation', 'ترحيل الإهلاك'),
      t('Cancel', 'إلغاء')
    );
    if (!ok) return;
    setBusy(true);
    try {
      const res: any = await customFetch(
        `/api/organizations/${orgId}/fixed-assets/${asset.id}/post-depreciation`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      await refetch();
      await refetchEntries();
      showAlert.success(
        t('Depreciation Posted!', 'تم ترحيل الإهلاك!'),
        t(`New Net Book Value: SAR ${Number(res.netBookValue || 0).toFixed(2)}`, `القيمة الدفترية الجديدة: ${Number(res.netBookValue || 0).toFixed(2)} ريال`)
      );
    } catch (err) {
      showAlert.error(t('Posting Failed', 'فشل الترحيل'), getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (asset: any) => {
    const ok = await showAlert.confirm(
      t(`Delete ${asset.assetCode}?`, `حذف ${asset.assetCode}؟`),
      t('This action cannot be undone.', 'لا يمكن التراجع عن هذا الإجراء.'),
      t('Delete', 'حذف'),
      t('Cancel', 'إلغاء')
    );
    if (!ok) return;
    try {
      await customFetch(`/api/organizations/${orgId}/fixed-assets/${asset.id}`, { method: 'DELETE' });
      await refetch();
      showAlert.toast(t('Asset deleted', 'تم حذف الأصل'), 'success');
    } catch (err) {
      showAlert.error(t('Delete Failed', 'فشل الحذف'), getErrorMessage(err));
    }
  };

  const handleExportCsv = () => {
    if (!filtered.length) return;
    const headers = ['Code', 'Name', 'Category', 'Purchase Cost', 'Accumulated Dep.', 'Net Book Value', 'Monthly Dep.', 'Status'];
    const rows = filtered.map((a) => [
      `"${a.assetCode}"`,
      `"${String(a.nameEn || '').replace(/"/g, '""')}"`,
      `"${a.category}"`,
      `"${Number(a.purchaseCost).toFixed(2)}"`,
      `"${Number(a.accumulatedDepreciation).toFixed(2)}"`,
      `"${Number(a.netBookValue).toFixed(2)}"`,
      `"${Number(a.monthlyDepreciation).toFixed(2)}"`,
      `"${a.status}"`,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fixed_assets_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 fade-up pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
          {t('Fixed Assets & Depreciation', 'الأصول الثابتة والإهلاك')}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="h-9 rounded-xl">
            <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCsv} className="h-9 rounded-xl text-xs gap-1.5">
            <Download className="w-3.5 h-3.5" /> {t('Export CSV', 'تصدير CSV')}
          </Button>
          <Button onClick={() => setCreateOpen(true)} className="h-9 px-3.5 rounded-xl bg-[#027C45] hover:bg-[#026437] text-white text-xs font-bold gap-1.5">
            <Plus className="w-4 h-4" /> {t('Register Asset', 'تسجيل أصل ثابت')}
          </Button>
        </div>
      </div>

      {/* 2x2 Mobile / 4-col Desktop KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Total Assets', 'إجمالي الأصول')}</p>
          <p className="text-xl sm:text-2xl font-black mt-1 tabular-nums">{stats.count}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Purchase Cost', 'تكلفة الشراء')}</p>
          <p className="text-base sm:text-2xl font-black mt-1 tabular-nums truncate">
            {formatCurrency(stats.cost, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Accumulated Dep.', 'الإهلاك المتراكم')}</p>
          <p className="text-base sm:text-2xl font-black mt-1 text-amber-600 tabular-nums truncate">
            {formatCurrency(stats.accum, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Net Book Value', 'القيمة الدفترية')}</p>
          <p className="text-base sm:text-2xl font-black mt-1 text-[#027C45] tabular-nums truncate">
            {formatCurrency(stats.nbv, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
          </p>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted-foreground absolute top-1/2 -translate-y-1/2 start-3" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search by code or asset name...', 'ابحث برمز أو اسم الأصل...')}
              className="ps-9 rounded-xl"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-border bg-background text-sm font-medium"
          >
            <option value="ALL">{t('All Categories', 'جميع الفئات')}</option>
            <option value="EQUIPMENT">EQUIPMENT</option>
            <option value="VEHICLES">VEHICLES</option>
            <option value="COMPUTERS">COMPUTERS</option>
            <option value="FURNITURE">FURNITURE</option>
            <option value="BUILDINGS">BUILDINGS</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground uppercase">
                <th className="py-3 px-3 text-start">{t('Asset', 'الأصل')}</th>
                <th className="py-3 px-3 text-center">{t('Category', 'الفئة')}</th>
                <th className="py-3 px-3 text-end">{t('Cost', 'التكلفة')}</th>
                <th className="py-3 px-3 text-end">{t('Monthly Dep.', 'الإهلاك الشهري')}</th>
                <th className="py-3 px-3 text-end">{t('Net Book Value', 'القيمة الدفترية')}</th>
                <th className="py-3 px-3 text-center">{t('Status', 'الحالة')}</th>
                <th className="py-3 px-3 text-end">{t('Actions', 'الإجراءات')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-muted-foreground">
                    {t('No fixed assets registered yet.', 'لا توجد أصول ثابتة مسجلة بعد.')}
                  </td>
                </tr>
              ) : (
                filtered.map((a) => (
                  <tr key={a.id} className="hover:bg-muted/30">
                    <td className="py-3 px-3">
                      <p className="font-bold text-foreground">{isRtl ? a.nameAr || a.nameEn : a.nameEn}</p>
                      <p className="text-xs text-muted-foreground font-mono">{a.assetCode} · {a.usefulLifeMonths}m</p>
                    </td>
                    <td className="py-3 px-3 text-center text-xs font-semibold text-muted-foreground">{a.category}</td>
                    <td className="py-3 px-3 text-end tabular-nums">SAR {Number(a.purchaseCost).toFixed(2)}</td>
                    <td className="py-3 px-3 text-end text-amber-700 font-semibold tabular-nums">SAR {Number(a.monthlyDepreciation).toFixed(2)}</td>
                    <td className="py-3 px-3 text-end font-black text-[#027C45] tabular-nums">SAR {Number(a.netBookValue).toFixed(2)}</td>
                    <td className="py-3 px-3 text-center">
                      <span className={cn('px-2.5 py-0.5 rounded-full text-[11px] font-bold border', STATUS_BADGE[a.status] || STATUS_BADGE.ACTIVE)}>
                        {a.status}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button variant="ghost" size="sm" onClick={() => setSelectedAsset(a)} className="h-8 w-8 p-0">
                          <Eye className="w-4 h-4" />
                        </Button>
                        {a.status === 'ACTIVE' && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() => handlePostDepreciation(a)}
                            className="h-8 px-2.5 text-xs font-semibold text-[#027C45] border-[#027C45]/30 gap-1"
                          >
                            <TrendingDown className="w-3.5 h-3.5" />
                            <span className="hidden md:inline">{t('Post Dep.', 'ترحيل')}</span>
                          </Button>
                        )}
                        <Button variant="ghost" size="sm" onClick={() => handleDelete(a)} className="h-8 w-8 p-0 text-rose-600 hover:bg-rose-50">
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

      {/* Register Asset Sheet (Zero pre-filled defaults) */}
      <Sheet open={createOpen} onOpenChange={setCreateOpen}>
        <SheetContent side={isRtl ? 'left' : 'right'} className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader className="pb-4 border-b border-border">
            <SheetTitle>{t('Register Fixed Asset', 'تسجيل أصل ثابت')}</SheetTitle>
          </SheetHeader>
          <form onSubmit={handleCreate} className="space-y-4 mt-4">
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Asset Name (EN)', 'اسم الأصل (إنجليزي)')} *</label>
              <Input value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Toyota Hilux Delivery Van" required className="rounded-xl" />
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Asset Name (AR)', 'اسم الأصل (عربي)')}</label>
              <Input value={nameAr} onChange={(e) => setNameAr(e.target.value)} placeholder="سيارة توصيل تويوتا" className="rounded-xl" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold mb-1 block">{t('Category', 'الفئة')}</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm">
                  <option value="EQUIPMENT">EQUIPMENT</option>
                  <option value="VEHICLES">VEHICLES</option>
                  <option value="COMPUTERS">COMPUTERS</option>
                  <option value="FURNITURE">FURNITURE</option>
                  <option value="BUILDINGS">BUILDINGS</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold mb-1 block">{t('Purchase Date', 'تاريخ الشراء')}</label>
                <Input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} className="rounded-xl" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold mb-1 block">{t('Purchase Cost (SAR)', 'تكلفة الشراء')} *</label>
                <Input type="number" min="0.01" step="any" value={purchaseCost} onChange={(e) => setPurchaseCost(e.target.value)} placeholder="e.g. 60000" required className="rounded-xl" />
              </div>
              <div>
                <label className="text-xs font-bold mb-1 block">{t('Salvage Value (SAR)', 'القيمة التخريدية')}</label>
                <Input type="number" min="0" step="any" value={salvageValue} onChange={(e) => setSalvageValue(e.target.value)} placeholder="e.g. 6000" className="rounded-xl" />
              </div>
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Useful Life (Months)', 'العمر الإنتاجي (أشهر)')} *</label>
              <Input type="number" min="1" value={usefulLifeMonths} onChange={(e) => setUsefulLifeMonths(e.target.value)} placeholder="e.g. 60" required className="rounded-xl" />
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Notes', 'ملاحظات')}</label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Serial # / Plate #" className="rounded-xl" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} className="rounded-xl">{t('Cancel', 'إلغاء')}</Button>
              <Button type="submit" disabled={busy} className="rounded-xl bg-[#027C45] hover:bg-[#026437] text-white font-bold">
                {busy ? t('Saving...', 'جاري الحفظ...') : t('Register Asset', 'حفظ الأصل')}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Asset Depreciation History Dialog */}
      <Dialog open={!!selectedAsset} onOpenChange={(o) => !o && setSelectedAsset(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          {selectedAsset && (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <CalendarClock className="w-5 h-5 text-[#027C45]" />
                  {selectedAsset.assetCode} — {selectedAsset.nameEn}
                </DialogTitle>
              </DialogHeader>
              <div className="grid grid-cols-3 gap-2 text-center bg-muted/30 p-3 rounded-xl text-xs">
                <div>
                  <p className="text-muted-foreground">{t('Cost', 'التكلفة')}</p>
                  <p className="font-bold">SAR {Number(selectedAsset.purchaseCost).toFixed(2)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">{t('Accumulated', 'المتراكم')}</p>
                  <p className="font-bold text-amber-600">SAR {Number(selectedAsset.accumulatedDepreciation).toFixed(2)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">{t('Net Book Value', 'الدفترية')}</p>
                  <p className="font-bold text-[#027C45]">SAR {Number(selectedAsset.netBookValue).toFixed(2)}</p>
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase text-muted-foreground">{t('Posted Depreciation History', 'سجل الإهلاك المرحل')}</p>
                {depEntries.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">{t('No depreciation posted yet.', 'لم يتم ترحيل أي إهلاك بعد.')}</p>
                ) : (
                  depEntries.map((e) => (
                    <div key={e.id} className="flex items-center justify-between p-2.5 rounded-xl border border-border text-xs">
                      <span className="font-mono font-bold">{e.periodLabel}</span>
                      <span className="font-bold text-amber-700">SAR {Number(e.amount).toFixed(2)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
