import { useState, useMemo } from 'react';
import { useLocation } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import {
  useGetCurrentSession,
  useGetSuppliers,
  getGetSuppliersQueryKey,
  useListCatalogItems,
  getListCatalogItemsQueryKey,
  customFetch,
} from '@workspace/api-client-react';
import { useTranslation, formatCurrency, cn } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ResponsiveDatePicker } from '@/components/ui/responsive-date-picker';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { QuickCreatePartyModal } from '@/components/shared/quick-create-modals';
import {
  Plus,
  Search,
  RefreshCw,
  Download,
  Eye,
  Trash2,
  ArrowRightCircle,
  Printer,
  MessageCircle,
  CheckCircle2,
  Send,
  FileText,
  X,
} from 'lucide-react';

interface POItemInput {
  itemId?: string;
  description: string;
  quantity: string;
  unitPrice: string;
  taxRate: string;
}

const STATUS_BADGE: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  SENT: 'bg-sky-50 text-sky-700 border-sky-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CONVERTED: 'bg-violet-50 text-violet-700 border-violet-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function PurchaseOrdersPage() {
  const { t, isRtl } = useTranslation();
  const [, setLocation] = useLocation();
  const { data: session } = useGetCurrentSession();
  const orgId =
    session?.preferences?.currentOrganizationId ||
    session?.organizations?.[0]?.organization.id ||
    '';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedPoId, setSelectedPoId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Form state
  const [supplierId, setSupplierId] = useState('');
  const [quickSupplierOpen, setQuickSupplierOpen] = useState(false);
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<POItemInput[]>([
    { description: '', quantity: '1', unitPrice: '0', taxRate: '15' },
  ]);

  const { data: orders = [], isLoading, refetch } = useQuery<any[]>({
    queryKey: ['purchase-orders', orgId],
    enabled: !!orgId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/purchase-orders`),
  });

  const { data: selectedPo, refetch: refetchDetail } = useQuery<any>({
    queryKey: ['purchase-order-detail', orgId, selectedPoId],
    enabled: !!orgId && !!selectedPoId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/purchase-orders/${selectedPoId}`),
  });

  const { data: suppliersData } = useGetSuppliers(orgId, undefined, {
    query: { enabled: !!orgId, queryKey: getGetSuppliersQueryKey(orgId) },
  });
  const suppliers: any[] = Array.isArray(suppliersData)
    ? suppliersData
    : (suppliersData as any)?.items || (suppliersData as any)?.data || [];

  const { data: catalogData } = useListCatalogItems(orgId, undefined, {
    query: { enabled: !!orgId, queryKey: getListCatalogItemsQueryKey(orgId) },
  });
  const catalogItems: any[] = Array.isArray(catalogData)
    ? catalogData
    : (catalogData as any)?.items || (catalogData as any)?.data || [];

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          String(o.poNumber || '').toLowerCase().includes(q) ||
          String(o.supplierName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, search, statusFilter]);

  const totals = useMemo(() => {
    const sub = items.reduce(
      (acc, it) => acc + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0),
      0
    );
    const tax = items.reduce(
      (acc, it) =>
        acc +
        (Number(it.quantity) || 0) *
          (Number(it.unitPrice) || 0) *
          ((Number(it.taxRate) || 0) / 100),
      0
    );
    return { subtotal: sub, taxTotal: tax, grandTotal: sub + tax };
  }, [items]);

  const stats = useMemo(() => {
    return {
      total: orders.length,
      open: orders.filter((o) => ['DRAFT', 'SENT', 'APPROVED'].includes(o.status)).length,
      converted: orders.filter((o) => o.status === 'CONVERTED').length,
      value: orders.reduce((acc, o) => acc + Number(o.totalAmount || 0), 0),
    };
  }, [orders]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId) {
      showAlert.error(t('Supplier Required', 'المورد مطلوب'), t('Please select a supplier.', 'يرجى اختيار مورد.'));
      return;
    }
    const validItems = items.filter((i) => i.description.trim());
    if (!validItems.length) {
      showAlert.error(t('Line Item Required', 'البند مطلوب'), t('Add at least one item.', 'أضف بنداً واحداً على الأقل.'));
      return;
    }
    setBusy(true);
    try {
      await customFetch(`/api/organizations/${orgId}/purchase-orders`, {
        method: 'POST',
        body: JSON.stringify({
          supplierId,
          issueDate,
          expectedDeliveryDate: expectedDeliveryDate || null,
          notes,
          items: validItems.map((it) => ({
            itemId: it.itemId || null,
            description: it.description.trim(),
            quantity: Number(it.quantity || 1),
            unitPrice: Number(it.unitPrice || 0),
            taxRate: Number(it.taxRate ?? 15),
          })),
        }),
      });
      setCreateOpen(false);
      setSupplierId('');
      setNotes('');
      setItems([{ description: '', quantity: '1', unitPrice: '0', taxRate: '15' }]);
      await refetch();
      showAlert.success(t('Purchase Order Created', 'تم إنشاء أمر الشراء'), t('Purchase order saved as Draft.', 'تم حفظ أمر الشراء كمسودة.'));
    } catch (err) {
      showAlert.error(t('Failed', 'فشل'), getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleStatus = async (id: string, status: string) => {
    setBusy(true);
    try {
      await customFetch(`/api/organizations/${orgId}/purchase-orders/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await refetch();
      if (selectedPoId === id) await refetchDetail();
      showAlert.toast(t(`Status updated to ${status}`, `تم تحديث الحالة إلى ${status}`), 'success');
    } catch (err) {
      showAlert.error(t('Update Failed', 'فشل التحديث'), getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleConvertToBill = async (po: any) => {
    setSelectedPoId(null);
    const ok = await showAlert.confirm(
      t(`Convert ${po.poNumber} to Purchase Bill?`, `تحويل ${po.poNumber} إلى فاتورة مشتريات؟`),
      t('This will create a Draft Purchase Bill with all supplier items and 15% VAT.', 'سيتم إنشاء فاتورة مشتريات مسودة بجميع البنود وضريبة 15%.'),
      t('Convert to Bill', 'تحويل لفاتورة'),
      t('Cancel', 'إلغاء')
    );
    if (!ok) return;
    setBusy(true);
    try {
      const res: any = await customFetch(
        `/api/organizations/${orgId}/purchase-orders/${po.id}/convert-to-bill`,
        { method: 'POST' }
      );
      await refetch();
      showAlert.success(
        t('Converted to Purchase Bill!', 'تم التحويل إلى فاتورة مشتريات!'),
        t('Opening your new Draft Purchase Bill.', 'جاري فتح فاتورة المشتريات الجديدة.')
      );
      if (res?.billId) setLocation(`/finance/bills/${res.billId}`);
    } catch (err) {
      showAlert.error(t('Conversion Failed', 'فشل التحويل'), getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePrintPo = (po: any) => {
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;
    const rowsHtml = (po.items || [])
      .map(
        (it: any, idx: number) =>
          `<tr><td>${idx + 1}</td><td>${it.description}</td><td style="text-align:right">${Number(it.quantity)}</td><td style="text-align:right">SAR ${Number(it.unitPrice).toFixed(2)}</td><td style="text-align:right"><strong>SAR ${Number(it.lineTotal).toFixed(2)}</strong></td></tr>`
      )
      .join('');
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"/><title>${po.poNumber}</title>
      <style>body{font-family:system-ui,-apple-system,sans-serif;padding:36px;color:#0f172a}
      .hdr{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #027C45;padding-bottom:16px;margin-bottom:24px}
      .title{font-size:24px;font-weight:800;color:#027C45;margin:0}
      .meta{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:24px;font-size:14px}
      table{width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px}
      th{background:#f8fafc;border-bottom:2px solid #e2e8f0;padding:10px;text-align:left;font-size:12px;text-transform:uppercase;color:#475569}
      td{border-bottom:1px solid #e2e8f0;padding:10px}
      .totals{margin-left:auto;width:280px;font-size:14px}
      .totals div{display:flex;justify-content:space-between;padding:6px 0}
      .grand{border-top:2px solid #027C45;margin-top:6px;padding-top:10px!important;font-size:16px;font-weight:800;color:#027C45}
      @media print{body{padding:16px}}</style></head><body>
      <div class="hdr"><div><h1 class="title">PURCHASE ORDER</h1><div style="color:#64748b;margin-top:4px">${po.poNumber} · ${po.status}</div></div>
      <div style="text-align:right"><strong>KB Daftar</strong></div></div>
      <div class="meta"><div><div style="color:#64748b;font-size:12px">SUPPLIER</div><strong>${po.supplierName}</strong></div>
      <div style="text-align:right"><div style="color:#64748b;font-size:12px">ISSUE DATE</div><strong>${po.issueDate ? new Date(po.issueDate).toLocaleDateString() : '-'}</strong></div></div>
      <table><thead><tr><th>#</th><th>Description</th><th style="text-align:right">Qty</th><th style="text-align:right">Unit Price</th><th style="text-align:right">Total</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <div class="totals"><div><span>Subtotal</span><span>SAR ${Number(po.subtotal || 0).toFixed(2)}</span></div>
      <div><span>VAT (15%)</span><span>SAR ${Number(po.taxTotal || 0).toFixed(2)}</span></div>
      <div class="grand"><span>Total</span><span>SAR ${Number(po.totalAmount || 0).toFixed(2)}</span></div></div>
      <script>window.onload=function(){window.print();}</script></body></html>`);
    win.document.close();
  };

  const handleDelete = async (po: any) => {
    const ok = await showAlert.confirm(
      t(`Delete ${po.poNumber}?`, `حذف ${po.poNumber}؟`),
      t('This action cannot be undone.', 'لا يمكن التراجع عن هذا الإجراء.'),
      t('Delete', 'حذف'),
      t('Cancel', 'إلغاء')
    );
    if (!ok) return;
    try {
      await customFetch(`/api/organizations/${orgId}/purchase-orders/${po.id}`, {
        method: 'DELETE',
      });
      if (selectedPoId === po.id) setSelectedPoId(null);
      await refetch();
      showAlert.toast(t('Purchase order deleted', 'تم حذف أمر الشراء'), 'success');
    } catch (err) {
      showAlert.error(t('Delete Failed', 'فشل الحذف'), getErrorMessage(err));
    }
  };

  const handleExportCsv = () => {
    if (!filtered.length) return;
    const headers = ['PO #', 'Supplier', 'Issue Date', 'Expected Delivery', 'Total (SAR)', 'Status'];
    const fmt = (d?: string) => (d ? new Date(d).toISOString().split('T')[0] : '');
    const rows = filtered.map((o) => [
      `"${o.poNumber}"`,
      `"${String(o.supplierName || '').replace(/"/g, '""')}"`,
      `"=""${fmt(o.issueDate)}"""`,
      o.expectedDeliveryDate ? `"=""${fmt(o.expectedDeliveryDate)}"""` : '""',
      `"${Number(o.totalAmount || 0).toFixed(2)}"`,
      `"${o.status}"`,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `purchase_orders_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleWhatsAppShare = (po: any) => {
    const msg = `Purchase Order ${po.poNumber}\nSupplier: ${po.supplierName}\nTotal: SAR ${Number(po.totalAmount || 0).toFixed(2)}\nStatus: ${po.status}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 fade-up pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
          {t('Purchase Orders', 'أوامر الشراء')}
        </h1>
        <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="h-9 w-9 sm:w-auto px-0 sm:px-3 rounded-xl text-xs shrink-0 cursor-pointer">
            <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCsv} className="h-9 px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs gap-1 sm:gap-1.5 shrink-0 whitespace-nowrap cursor-pointer">
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{t('Export CSV', 'تصدير CSV')}</span>
          </Button>
          <Button
            onClick={() => setCreateOpen(true)}
            className="h-9 px-2.5 sm:px-3.5 rounded-xl bg-[#027C45] hover:bg-[#026437] text-white text-[11px] sm:text-xs font-bold gap-1 sm:gap-1.5 flex-1 sm:flex-initial justify-center whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="truncate">{t('New Purchase Order', 'أمر شراء جديد')}</span>
          </Button>
        </div>
      </div>

      {/* 2x2 Mobile / 4-col Desktop KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Total POs', 'إجمالي الأوامر')}</p>
          <p className="text-xl sm:text-2xl font-black mt-1 tabular-nums">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Open Orders', 'أوامر مفتوحة')}</p>
          <p className="text-xl sm:text-2xl font-black mt-1 text-sky-600 tabular-nums">{stats.open}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Converted to Bills', 'محولة لفواتير')}</p>
          <p className="text-xl sm:text-2xl font-black mt-1 text-[#027C45] tabular-nums">{stats.converted}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Total Value', 'القيمة الإجمالية')}</p>
          <p className="text-base sm:text-2xl font-black mt-1 tabular-nums truncate">
            {formatCurrency(stats.value, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
          </p>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted-foreground absolute top-1/2 -translate-y-1/2 start-3" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search by PO # or supplier...', 'ابحث برقم الأمر أو المورد...')}
              className="ps-9 rounded-xl"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-border bg-background text-sm font-medium"
          >
            <option value="ALL">{t('All Statuses', 'جميع الحالات')}</option>
            <option value="DRAFT">DRAFT</option>
            <option value="SENT">SENT</option>
            <option value="APPROVED">APPROVED</option>
            <option value="CONVERTED">CONVERTED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[660px] text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground uppercase whitespace-nowrap">
                <th className="py-3 px-3 text-start">{t('PO #', 'رقم الأمر')}</th>
                <th className="py-3 px-3 text-start">{t('Supplier', 'المورد')}</th>
                <th className="py-3 px-3 text-start">{t('Issue Date', 'تاريخ الإصدار')}</th>
                <th className="py-3 px-3 text-end">{t('Total (SAR)', 'الإجمالي')}</th>
                <th className="py-3 px-3 text-center">{t('Status', 'الحالة')}</th>
                <th className="py-3 px-3 text-end">{t('Actions', 'الإجراءات')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-muted-foreground">
                    {t('No purchase orders yet. Click "New Purchase Order" to create one.', 'لا توجد أوامر شراء بعد.')}
                  </td>
                </tr>
              ) : (
                filtered.map((po) => (
                  <tr key={po.id} className="hover:bg-muted/30 transition-colors">
                    <td className="py-3 px-3 font-bold text-[#027C45] font-mono whitespace-nowrap">{po.poNumber}</td>
                    <td className="py-3 px-3 font-medium whitespace-nowrap">{po.supplierName}</td>
                    <td className="py-3 px-3 text-muted-foreground tabular-nums whitespace-nowrap">
                      {po.issueDate ? new Date(po.issueDate).toLocaleDateString() : '-'}
                    </td>
                    <td className="py-3 px-3 text-end font-bold tabular-nums whitespace-nowrap">
                      {formatCurrency(Number(po.totalAmount || 0), 'SAR', isRtl ? 'ar-SA' : 'en-US')}
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <span className={cn('px-2.5 py-0.5 rounded-full text-[11px] font-bold border', STATUS_BADGE[po.status] || STATUS_BADGE.DRAFT)}>
                        {po.status}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button variant="ghost" size="sm" onClick={() => setSelectedPoId(po.id)} className="h-8 w-8 p-0" title={t('View', 'عرض')}>
                          <Eye className="w-4 h-4" />
                        </Button>
                        {po.status !== 'CONVERTED' && po.status !== 'CANCELLED' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleConvertToBill(po)}
                            className="h-8 px-2.5 text-xs font-semibold text-[#027C45] border-[#027C45]/30 hover:bg-emerald-50 gap-1"
                          >
                            <ArrowRightCircle className="w-3.5 h-3.5" />
                            <span className="hidden md:inline">{t('To Bill', 'لفاتورة')}</span>
                          </Button>
                        )}
                        <Button variant="ghost" size="sm" onClick={() => handleDelete(po)} className="h-8 w-8 p-0 text-rose-600 hover:bg-rose-50">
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

      {/* Create PO Sheet */}
      <Sheet open={createOpen} onOpenChange={setCreateOpen}>
        <SheetContent side={isRtl ? 'left' : 'right'} className="w-full sm:max-w-2xl overflow-y-auto">
          <SheetHeader className="pb-4 border-b border-border">
            <SheetTitle>{t('New Purchase Order', 'أمر شراء جديد')}</SheetTitle>
          </SheetHeader>
          <form onSubmit={handleCreate} className="space-y-4 mt-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-xs font-bold text-foreground block">{t('Supplier', 'المورد')} *</label>
                  <button
                    type="button"
                    onClick={() => setQuickSupplierOpen(true)}
                    className="text-[11px] font-semibold text-[#027C45] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <Plus size={11} /> {t('Add New', 'إضافة جديد')}
                  </button>
                </div>
                <select
                  value={supplierId}
                  onChange={(e) => {
                    if (e.target.value === '__ADD_NEW__') {
                      setQuickSupplierOpen(true);
                      return;
                    }
                    setSupplierId(e.target.value);
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
                  required
                >
                  <option value="">{t('Select supplier...', 'اختر المورد...')}</option>
                  <option value="__ADD_NEW__">+ {t('Add New Supplier...', 'إضافة مورد جديد...')}</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.displayName || s.businessNameEnglish}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-foreground mb-1 block">{t('Issue Date', 'تاريخ الإصدار')}</label>
                <ResponsiveDatePicker
                  value={issueDate}
                  onChange={setIssueDate}
                  todayLabel={t('Today', 'اليوم')}
                />
              </div>
              <div>
                <label className="text-xs font-bold text-foreground mb-1 block">{t('Expected Delivery', 'تاريخ التسليم المتوقع')}</label>
                <ResponsiveDatePicker
                  value={expectedDeliveryDate}
                  onChange={setExpectedDeliveryDate}
                  min={issueDate || undefined}
                  allowClear
                  placeholder={t('Select date (optional)', 'اختر التاريخ (اختياري)')}
                  todayLabel={t('Today', 'اليوم')}
                  clearLabel={t('Clear', 'مسح')}
                />
              </div>
            </div>

            {/* Line Items */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase text-muted-foreground">{t('Order Items', 'بنود الطلب')}</label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setItems([...items, { description: '', quantity: '1', unitPrice: '0', taxRate: '15' }])}
                  className="h-7 text-xs gap-1 rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" /> {t('Add Line', 'إضافة بند')}
                </Button>
              </div>

              {items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 p-3 rounded-xl border border-border bg-muted/20 items-end">
                  <div className="col-span-12 sm:col-span-5">
                    <label className="text-[11px] font-semibold text-muted-foreground">{t('Item / Description', 'الوصف')}</label>
                    <Input
                      value={it.description}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].description = e.target.value;
                        setItems(next);
                      }}
                      placeholder={t('Item name or select catalog...', 'اسم الصنف...')}
                      list="po-catalog-list"
                      onBlur={(e) => {
                        const match = catalogItems.find((c) => c.name === e.target.value);
                        if (match) {
                          const next = [...items];
                          next[idx].itemId = match.id;
                          next[idx].unitPrice = String(match.purchasePrice || match.salesPrice || 0);
                          next[idx].taxRate = String(match.taxRate ?? 15);
                          setItems(next);
                        }
                      }}
                      className="rounded-lg h-9 text-sm"
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <label className="text-[11px] font-semibold text-muted-foreground">{t('Qty', 'الكمية')}</label>
                    <Input
                      type="number"
                      min="0.01"
                      step="any"
                      value={it.quantity}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].quantity = e.target.value;
                        setItems(next);
                      }}
                      className="rounded-lg h-9 text-sm"
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <label className="text-[11px] font-semibold text-muted-foreground">{t('Price', 'السعر')}</label>
                    <Input
                      type="number"
                      min="0"
                      step="any"
                      value={it.unitPrice}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].unitPrice = e.target.value;
                        setItems(next);
                      }}
                      className="rounded-lg h-9 text-sm"
                    />
                  </div>
                  <div className="col-span-3 sm:col-span-2">
                    <label className="text-[11px] font-semibold text-muted-foreground">{t('VAT %', 'الضريبة')}</label>
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      value={it.taxRate}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].taxRate = e.target.value;
                        setItems(next);
                      }}
                      className="rounded-lg h-9 text-sm"
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    {items.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setItems(items.filter((_, i) => i !== idx))}
                        className="h-9 w-8 p-0 text-rose-500"
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              <datalist id="po-catalog-list">
                {catalogItems.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="text-xs font-bold text-foreground mb-1 block">{t('Notes', 'ملاحظات')}</label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('Delivery instructions or payment terms...', 'ملاحظات إضافية...')} className="rounded-xl" />
            </div>

            {/* Totals Summary */}
            <div className="rounded-xl bg-muted/40 border border-border p-4 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t('Subtotal', 'المجموع الفرعي')}</span>
                <span className="font-semibold tabular-nums">SAR {totals.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t('VAT (15%)', 'ضريبة القيمة المضافة')}</span>
                <span className="font-semibold tabular-nums">SAR {totals.taxTotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-border text-base font-black text-[#027C45]">
                <span>{t('Total Amount', 'الإجمالي')}</span>
                <span className="tabular-nums">SAR {totals.grandTotal.toFixed(2)}</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} className="rounded-xl">
                {t('Cancel', 'إلغاء')}
              </Button>
              <Button type="submit" disabled={busy} className="rounded-xl bg-[#027C45] hover:bg-[#026437] text-white font-bold">
                {busy ? t('Saving...', 'جاري الحفظ...') : t('Create Purchase Order', 'إنشاء أمر الشراء')}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* View / Print / Actions Dialog */}
      <Dialog open={!!selectedPoId} onOpenChange={(o) => !o && setSelectedPoId(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          {selectedPo && (
            <div className="space-y-5">
              <DialogHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    {session?.organizations?.find((o: any) => o.organization.id === orgId)?.organization?.logoUrl ? (
                      <img
                        src={session.organizations.find((o: any) => o.organization.id === orgId)!.organization.logoUrl!}
                        alt="Company Logo"
                        className="max-h-12 max-w-[120px] object-contain rounded-lg border border-border/60 bg-white p-1"
                      />
                    ) : null}
                    <DialogTitle className="flex items-center gap-2 text-lg font-black">
                      <FileText className="w-5 h-5 text-[#027C45]" />
                      {selectedPo.poNumber}
                      <span className={cn('px-2.5 py-0.5 rounded-full text-[11px] font-bold border', STATUS_BADGE[selectedPo.status] || STATUS_BADGE.DRAFT)}>
                        {selectedPo.status}
                      </span>
                    </DialogTitle>
                  </div>
                </div>
              </DialogHeader>

              <div className="flex flex-wrap gap-2 print:hidden">
                <Button variant="outline" size="sm" onClick={() => handlePrintPo(selectedPo)} className="rounded-xl text-xs gap-1.5">
                  <Printer className="w-3.5 h-3.5" /> {t('Print / PDF', 'طباعة')}
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleWhatsAppShare(selectedPo)} className="rounded-xl text-xs gap-1.5 text-emerald-700">
                  <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                </Button>
                {selectedPo.status === 'DRAFT' && (
                  <Button variant="outline" size="sm" onClick={() => handleStatus(selectedPo.id, 'SENT')} className="rounded-xl text-xs gap-1.5">
                    <Send className="w-3.5 h-3.5" /> {t('Mark Sent', 'تم الإرسال')}
                  </Button>
                )}
                {(selectedPo.status === 'DRAFT' || selectedPo.status === 'SENT') && (
                  <Button variant="outline" size="sm" onClick={() => handleStatus(selectedPo.id, 'APPROVED')} className="rounded-xl text-xs gap-1.5 text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {t('Approve', 'اعتماد')}
                  </Button>
                )}
                {selectedPo.status !== 'CONVERTED' && (
                  <Button
                    size="sm"
                    onClick={() => handleConvertToBill(selectedPo)}
                    className="rounded-xl text-xs gap-1.5 bg-[#027C45] hover:bg-[#026437] text-white font-bold"
                  >
                    <ArrowRightCircle className="w-3.5 h-3.5" /> {t('Convert to Purchase Bill', 'تحويل إلى فاتورة مشتريات')}
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm border-y border-border py-4">
                <div>
                  <p className="text-xs text-muted-foreground">{t('Supplier', 'المورد')}</p>
                  <p className="font-bold text-foreground">{selectedPo.supplierName}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">{t('Issue Date', 'تاريخ الإصدار')}</p>
                  <p className="font-semibold">{selectedPo.issueDate ? new Date(selectedPo.issueDate).toLocaleDateString() : '-'}</p>
                </div>
              </div>

              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2 text-start">{t('Description', 'الوصف')}</th>
                    <th className="py-2 text-end">{t('Qty', 'الكمية')}</th>
                    <th className="py-2 text-end">{t('Unit Price', 'السعر')}</th>
                    <th className="py-2 text-end">{t('Total', 'الإجمالي')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {(selectedPo.items || []).map((it: any) => (
                    <tr key={it.id}>
                      <td className="py-2 font-medium">{it.description}</td>
                      <td className="py-2 text-end tabular-nums">{Number(it.quantity)}</td>
                      <td className="py-2 text-end tabular-nums">SAR {Number(it.unitPrice).toFixed(2)}</td>
                      <td className="py-2 text-end font-bold tabular-nums">SAR {Number(it.lineTotal).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="rounded-xl bg-muted/30 p-4 space-y-1 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t('Subtotal', 'المجموع الفرعي')}</span>
                  <span className="tabular-nums">SAR {Number(selectedPo.subtotal || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t('VAT', 'الضريبة')}</span>
                  <span className="tabular-nums">SAR {Number(selectedPo.taxTotal || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-black text-base text-[#027C45] pt-1 border-t border-border">
                  <span>{t('Total', 'الإجمالي')}</span>
                  <span className="tabular-nums">SAR {Number(selectedPo.totalAmount || 0).toFixed(2)}</span>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <QuickCreatePartyModal
        open={quickSupplierOpen}
        onOpenChange={setQuickSupplierOpen}
        orgId={orgId}
        role="supplier"
        onCreated={(created) => {
          if (created?.id) setSupplierId(created.id);
        }}
      />
    </div>
  );
}
