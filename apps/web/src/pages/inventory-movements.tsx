import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  useGetCurrentSession,
  useListCatalogItems,
  getListCatalogItemsQueryKey,
  customFetch,
} from '@workspace/api-client-react';
import { useTranslation, cn } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Plus, RefreshCw, Search, Download, ArrowDownLeft, ArrowUpRight, ArrowLeftRight, SlidersHorizontal } from 'lucide-react';

const TYPE_BADGE: Record<string, string> = {
  IN: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  OUT: 'bg-rose-50 text-rose-700 border-rose-200',
  TRANSFER: 'bg-sky-50 text-sky-700 border-sky-200',
  ADJUSTMENT: 'bg-amber-50 text-amber-700 border-amber-200',
};

export function InventoryMovementsPage() {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId =
    session?.preferences?.currentOrganizationId ||
    session?.organizations?.[0]?.organization.id ||
    '';

  const [open, setOpen] = useState(() =>
    typeof window !== 'undefined' && window.location.search.includes('new=1')
  );
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [busy, setBusy] = useState(false);
  const [movementType, setMovementType] = useState<'IN' | 'OUT' | 'TRANSFER' | 'ADJUSTMENT'>('IN');
  const [warehouseId, setWarehouseId] = useState('');
  const [targetWarehouseId, setTargetWarehouseId] = useState('');
  const [itemId, setItemId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');

  const { data: warehouses = [] } = useQuery<any[]>({
    queryKey: ['inventory-warehouses', orgId],
    enabled: !!orgId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/inventory/warehouses`),
  });

  const { data: catalogData } = useListCatalogItems(orgId, undefined, {
    query: { queryKey: getListCatalogItemsQueryKey(orgId), enabled: !!orgId },
  });
  const catalogItems: any[] = Array.isArray(catalogData)
    ? catalogData
    : (catalogData as any)?.items || (catalogData as any)?.data || [];

  const { data: movements = [], isLoading, refetch } = useQuery<any[]>({
    queryKey: ['inventory-movements', orgId],
    enabled: !!orgId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/inventory/movements`),
  });

  const filteredMovements = useMemo(() => {
    return movements.filter((m) => {
      if (typeFilter !== 'ALL' && m.movementType !== typeFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          String(m.itemName || '').toLowerCase().includes(q) ||
          String(m.warehouseName || '').toLowerCase().includes(q) ||
          String(m.targetWarehouseName || '').toLowerCase().includes(q) ||
          String(m.referenceNumber || '').toLowerCase().includes(q) ||
          String(m.notes || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [movements, search, typeFilter]);

  const handleExportCsv = () => {
    if (!filteredMovements.length) return;
    const headers = ['Date', 'Type', 'Item', 'Warehouse', 'Target Warehouse', 'Qty', 'Total Cost (SAR)', 'Reference'];
    const rows = filteredMovements.map((m) => [
      `"=""${new Date(m.createdAt).toISOString().split('T')[0]}"""`,
      `"${m.movementType}"`,
      `"${String(m.itemName || '').replace(/"/g, '""')}"`,
      `"${String(m.warehouseName || '').replace(/"/g, '""')}"`,
      `"${String(m.targetWarehouseName || '').replace(/"/g, '""')}"`,
      `"${Number(m.quantity)}"`,
      `"${Number(m.totalCost || 0).toFixed(2)}"`,
      `"${String(m.referenceNumber || m.notes || '').replace(/"/g, '""')}"`,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stock_movements_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const wh = warehouseId || warehouses[0]?.id;
    if (!wh || !itemId) {
      showAlert.error(t('Missing Fields', 'حقول ناقصة'), t('Select warehouse and item.', 'اختر المستودع والصنف.'));
      return;
    }
    setBusy(true);
    try {
      await customFetch(`/api/organizations/${orgId}/inventory/movements`, {
        method: 'POST',
        body: JSON.stringify({
          warehouseId: wh,
          targetWarehouseId: movementType === 'TRANSFER' ? targetWarehouseId : null,
          itemId,
          movementType,
          quantity: Number(quantity),
          unitCost: Number(unitCost || 0),
          referenceNumber,
          notes,
        }),
      });
      setOpen(false);
      setReferenceNumber('');
      setNotes('');
      await refetch();
      showAlert.success(t('Stock Movement Recorded', 'تم تسجيل حركة المخزون'), t('Stock levels and WAC updated.', 'تم تحديث المخزون ومتوسط التكلفة.'));
    } catch (err) {
      showAlert.error(t('Failed', 'فشل'), getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 fade-up pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
          {t('Stock Movements', 'حركات المخزون')}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="h-9 rounded-xl">
            <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCsv} className="h-9 rounded-xl text-xs gap-1.5">
            <Download className="w-3.5 h-3.5" /> {t('Export CSV', 'تصدير CSV')}
          </Button>
          <Button onClick={() => setOpen(true)} className="h-9 px-3.5 rounded-xl bg-[#027C45] hover:bg-[#026437] text-white text-xs font-bold gap-1.5">
            <Plus className="w-4 h-4" /> {t('Record Movement', 'تسجيل حركة')}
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
              placeholder={t('Search by item, warehouse, or reference...', 'ابحث بالصنف أو المستودع أو المرجع...')}
              className="ps-9 rounded-xl"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-border bg-background text-sm font-medium"
          >
            <option value="ALL">{t('All Types', 'جميع الأنواع')}</option>
            <option value="IN">IN</option>
            <option value="OUT">OUT</option>
            <option value="TRANSFER">TRANSFER</option>
            <option value="ADJUSTMENT">ADJUSTMENT</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground uppercase">
                <th className="py-3 px-3 text-start">{t('Date', 'التاريخ')}</th>
                <th className="py-3 px-3 text-center">{t('Type', 'النوع')}</th>
                <th className="py-3 px-3 text-start">{t('Item', 'الصنف')}</th>
                <th className="py-3 px-3 text-start">{t('Warehouse', 'المستودع')}</th>
                <th className="py-3 px-3 text-end">{t('Qty', 'الكمية')}</th>
                <th className="py-3 px-3 text-end">{t('Total Cost', 'التكلفة')}</th>
                <th className="py-3 px-3 text-start">{t('Ref / Notes', 'المرجع')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filteredMovements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-muted-foreground">
                    {t('No stock movements found.', 'لا توجد حركات مخزون مطابقة.')}
                  </td>
                </tr>
              ) : (
                filteredMovements.map((m) => (
                  <tr key={m.id} className="hover:bg-muted/30">
                    <td className="py-3 px-3 text-xs text-muted-foreground tabular-nums">
                      {new Date(m.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className={cn('inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border', TYPE_BADGE[m.movementType] || TYPE_BADGE.IN)}>
                        {m.movementType === 'IN' && <ArrowDownLeft className="w-3 h-3" />}
                        {m.movementType === 'OUT' && <ArrowUpRight className="w-3 h-3" />}
                        {m.movementType === 'TRANSFER' && <ArrowLeftRight className="w-3 h-3" />}
                        {m.movementType === 'ADJUSTMENT' && <SlidersHorizontal className="w-3 h-3" />}
                        {m.movementType}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-semibold">{m.itemName}</td>
                    <td className="py-3 px-3 text-muted-foreground">
                      {m.warehouseName}
                      {m.targetWarehouseName ? ` → ${m.targetWarehouseName}` : ''}
                    </td>
                    <td className="py-3 px-3 text-end font-black tabular-nums">{Number(m.quantity)}</td>
                    <td className="py-3 px-3 text-end tabular-nums">SAR {Number(m.totalCost || 0).toFixed(2)}</td>
                    <td className="py-3 px-3 text-xs text-muted-foreground">
                      {m.referenceNumber || m.notes || '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side={isRtl ? 'left' : 'right'} className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader className="pb-4 border-b border-border">
            <SheetTitle>{t('Record Stock Movement', 'تسجيل حركة مخزون')}</SheetTitle>
          </SheetHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-4">
            <div className="grid grid-cols-4 gap-1.5">
              {(['IN', 'OUT', 'TRANSFER', 'ADJUSTMENT'] as const).map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => setMovementType(tp)}
                  className={cn(
                    'py-2 px-1 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer truncate',
                    movementType === tp
                      ? 'bg-[#027C45] text-white border-[#027C45]'
                      : 'bg-background text-muted-foreground border-border hover:bg-muted'
                  )}
                >
                  {tp}
                </button>
              ))}
            </div>

            <div>
              <label className="text-xs font-bold mb-1 block">{t('Item', 'الصنف')} *</label>
              <select
                value={itemId}
                onChange={(e) => {
                  setItemId(e.target.value);
                  const found = catalogItems.find((c) => c.id === e.target.value);
                  if (found) setUnitCost(String(found.purchasePrice || found.salesPrice || 0));
                }}
                className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
                required
              >
                <option value="">{t('Select item...', 'اختر الصنف...')}</option>
                {catalogItems.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.code})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold mb-1 block">
                {movementType === 'TRANSFER' ? t('Source Warehouse', 'من مستودع') : t('Warehouse', 'المستودع')} *
              </label>
              <select
                value={warehouseId || warehouses[0]?.id || ''}
                onChange={(e) => setWarehouseId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.nameEn} ({w.code})</option>
                ))}
              </select>
            </div>

            {movementType === 'TRANSFER' && (
              <div>
                <label className="text-xs font-bold mb-1 block">{t('Target Warehouse', 'إلى مستودع')} *</label>
                <select
                  value={targetWarehouseId}
                  onChange={(e) => setTargetWarehouseId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
                  required
                >
                  <option value="">{t('Select target warehouse...', 'اختر المستودع المستهدف...')}</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>{w.nameEn} ({w.code})</option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold mb-1 block">
                  {movementType === 'ADJUSTMENT' ? t('New Exact Qty', 'الكمية الجديدة') : t('Quantity', 'الكمية')} *
                </label>
                <Input type="number" min="0.01" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} required className="rounded-xl" />
              </div>
              <div>
                <label className="text-xs font-bold mb-1 block">{t('Unit Cost (SAR)', 'تكلفة الوحدة')}</label>
                <Input type="number" min="0" step="any" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} className="rounded-xl" />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold mb-1 block">{t('Reference #', 'رقم المرجع')}</label>
              <Input value={referenceNumber} onChange={(e) => setReferenceNumber(e.target.value)} placeholder="OPENING-2026 / PO-00001" className="rounded-xl" />
            </div>

            <div>
              <label className="text-xs font-bold mb-1 block">{t('Notes', 'ملاحظات')}</label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} className="rounded-xl" />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl">{t('Cancel', 'إلغاء')}</Button>
              <Button type="submit" disabled={busy} className="rounded-xl bg-[#027C45] hover:bg-[#026437] text-white font-bold">
                {busy ? t('Saving...', 'جاري الحفظ...') : t('Save Movement', 'حفظ الحركة')}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
