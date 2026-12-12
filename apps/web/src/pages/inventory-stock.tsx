import { useState, useMemo } from 'react';
import { Link } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { useGetCurrentSession, customFetch } from '@workspace/api-client-react';
import { useTranslation, formatCurrency, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RefreshCw, Download, Search, AlertTriangle, ArrowLeftRight } from 'lucide-react';

export function InventoryStockPage() {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId =
    session?.preferences?.currentOrganizationId ||
    session?.organizations?.[0]?.organization.id ||
    '';

  const [warehouseId, setWarehouseId] = useState('ALL');
  const [search, setSearch] = useState('');

  const { data: warehouses = [] } = useQuery<any[]>({
    queryKey: ['inventory-warehouses', orgId],
    enabled: !!orgId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/inventory/warehouses`),
  });

  const { data: stock = [], isLoading, refetch } = useQuery<any[]>({
    queryKey: ['inventory-stock', orgId, warehouseId],
    enabled: !!orgId,
    queryFn: () =>
      customFetch(
        `/api/organizations/${orgId}/inventory/stock-levels${warehouseId !== 'ALL' ? `?warehouseId=${warehouseId}` : ''}`
      ),
  });

  const filtered = useMemo(() => {
    if (!search.trim()) return stock;
    const q = search.toLowerCase();
    return stock.filter(
      (s) =>
        String(s.itemName || '').toLowerCase().includes(q) ||
        String(s.itemCode || '').toLowerCase().includes(q) ||
        String(s.sku || '').toLowerCase().includes(q)
    );
  }, [stock, search]);

  const stats = useMemo(() => {
    return {
      skus: filtered.length,
      units: filtered.reduce((acc, s) => acc + Number(s.quantityOnHand || 0), 0),
      lowStock: filtered.filter((s) => s.isLowStock).length,
      value: filtered.reduce((acc, s) => acc + Number(s.stockValue || 0), 0),
    };
  }, [filtered]);

  const handleExportCsv = () => {
    if (!filtered.length) return;
    const headers = ['Item Code', 'Item Name', 'Warehouse', 'Qty On Hand', 'Reorder Level', 'Avg Cost (SAR)', 'Stock Value (SAR)', 'Status'];
    const rows = filtered.map((s) => [
      `"${s.itemCode || ''}"`,
      `"${String(s.itemName || '').replace(/"/g, '""')}"`,
      `"${s.warehouseName || ''}"`,
      `"${Number(s.quantityOnHand || 0)}"`,
      `"${Number(s.reorderLevel || 0)}"`,
      `"${Number(s.avgUnitCost || 0).toFixed(2)}"`,
      `"${Number(s.stockValue || 0).toFixed(2)}"`,
      `"${s.isLowStock ? 'LOW STOCK' : 'IN STOCK'}"`,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stock_levels_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 fade-up pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
          {t('Stock Levels', 'مستويات المخزون')}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="h-9 rounded-xl">
            <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCsv} className="h-9 rounded-xl text-xs gap-1.5">
            <Download className="w-3.5 h-3.5" /> {t('Export CSV', 'تصدير CSV')}
          </Button>
          <Link href="/inventory/movements?new=1">
            <Button className="h-9 px-3.5 rounded-xl bg-[#027C45] hover:bg-[#026437] text-white text-xs font-bold gap-1.5">
              <ArrowLeftRight className="w-3.5 h-3.5" /> {t('Record Stock Movement', 'تسجيل حركة مخزون')}
            </Button>
          </Link>
        </div>
      </div>

      {/* 2x2 Mobile / 4-col Desktop KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Tracked SKUs', 'الأصناف')}</p>
          <p className="text-xl sm:text-2xl font-black mt-1 tabular-nums">{stats.skus}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Total Units', 'إجمالي الوحدات')}</p>
          <p className="text-xl sm:text-2xl font-black mt-1 tabular-nums">{stats.units}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Low Stock Alerts', 'تنبيهات النقص')}</p>
          <p className="text-xl sm:text-2xl font-black mt-1 text-amber-600 tabular-nums">{stats.lowStock}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Inventory Value (WAC)', 'قيمة المخزون')}</p>
          <p className="text-base sm:text-2xl font-black mt-1 text-[#027C45] tabular-nums truncate">
            {formatCurrency(stats.value, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted-foreground absolute top-1/2 -translate-y-1/2 start-3" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search by item name, code, or SKU...', 'ابحث باسم الصنف أو الرمز...')}
              className="ps-9 rounded-xl"
            />
          </div>
          <select
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
            className="h-10 px-3 rounded-xl border border-border bg-background text-sm font-medium"
          >
            <option value="ALL">{t('All Warehouses', 'جميع المستودعات')}</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>{w.nameEn} ({w.code})</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground uppercase">
                <th className="py-3 px-3 text-start">{t('Item', 'الصنف')}</th>
                <th className="py-3 px-3 text-start">{t('Warehouse', 'المستودع')}</th>
                <th className="py-3 px-3 text-end">{t('On Hand', 'المتوفر')}</th>
                <th className="py-3 px-3 text-end">{t('Avg Cost (WAC)', 'متوسط التكلفة')}</th>
                <th className="py-3 px-3 text-end">{t('Total Value', 'القيمة')}</th>
                <th className="py-3 px-3 text-center">{t('Status', 'الحالة')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-muted-foreground">
                    {t('No stock recorded yet. Go to Stock Movements to add opening stock (Stock IN).', 'لا يوجد مخزون مسجل بعد. استخدم حركات المخزون لإضافة رصيد افتتاحي.')}
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-muted/30">
                    <td className="py-3 px-3">
                      <p className="font-bold text-foreground">{s.itemName}</p>
                      <p className="text-xs text-muted-foreground font-mono">{s.itemCode}{s.sku ? ` · ${s.sku}` : ''}</p>
                    </td>
                    <td className="py-3 px-3 text-muted-foreground">{s.warehouseName}</td>
                    <td className="py-3 px-3 text-end font-black tabular-nums">{Number(s.quantityOnHand)}</td>
                    <td className="py-3 px-3 text-end tabular-nums">SAR {Number(s.avgUnitCost || 0).toFixed(2)}</td>
                    <td className="py-3 px-3 text-end font-bold text-[#027C45] tabular-nums">
                      SAR {Number(s.stockValue || 0).toFixed(2)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {s.isLowStock ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          <AlertTriangle className="w-3 h-3" /> {t('Low Stock', 'مخزون منخفض')}
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {t('In Stock', 'متوفر')}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
