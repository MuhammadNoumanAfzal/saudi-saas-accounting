import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  useGetCurrentSession,
  useGetCustomers,
  useListInvoices,
  getGetCustomersQueryKey,
  getListInvoicesQueryKey,
  customFetch,
} from '@workspace/api-client-react';
import { useTranslation, cn } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  Printer,
  Truck,
  CheckCircle2,
  FileCheck2,
  X,
} from 'lucide-react';

interface DNItemInput {
  description: string;
  quantity: string;
  unit: string;
}

const STATUS_BADGE: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  DISPATCHED: 'bg-amber-50 text-amber-700 border-amber-200',
  DELIVERED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export function DeliveryNotesPage() {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId =
    session?.preferences?.currentOrganizationId ||
    session?.organizations?.[0]?.organization.id ||
    '';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [fromInvoiceOpen, setFromInvoiceOpen] = useState(false);
  const [selectedDnId, setSelectedDnId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Form state
  const [customerId, setCustomerId] = useState('');
  const [quickCustomerOpen, setQuickCustomerOpen] = useState(false);
  const [deliveryDate, setDeliveryDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [driverName, setDriverName] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<DNItemInput[]>([
    { description: '', quantity: '1', unit: 'PCS' },
  ]);

  const { data: notesList = [], isLoading, refetch } = useQuery<any[]>({
    queryKey: ['delivery-notes', orgId],
    enabled: !!orgId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/delivery-notes`),
  });

  const { data: selectedDn, refetch: refetchDetail } = useQuery<any>({
    queryKey: ['delivery-note-detail', orgId, selectedDnId],
    enabled: !!orgId && !!selectedDnId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/delivery-notes/${selectedDnId}`),
  });

  const { data: customersData } = useGetCustomers(orgId, undefined, {
    query: { queryKey: getGetCustomersQueryKey(orgId), enabled: !!orgId },
  });
  const customers: any[] = Array.isArray(customersData)
    ? customersData
    : (customersData as any)?.items || (customersData as any)?.data || [];

  const { data: invoicesData } = useListInvoices(orgId, undefined, {
    query: { queryKey: getListInvoicesQueryKey(orgId), enabled: !!orgId && fromInvoiceOpen },
  });
  const invoices: any[] = Array.isArray(invoicesData)
    ? invoicesData
    : (invoicesData as any)?.items || (invoicesData as any)?.data || [];

  const filtered = useMemo(() => {
    return notesList.filter((dn) => {
      if (statusFilter !== 'ALL' && dn.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          String(dn.dnNumber || '').toLowerCase().includes(q) ||
          String(dn.customerName || '').toLowerCase().includes(q) ||
          String(dn.sourceReference || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [notesList, search, statusFilter]);

  const stats = useMemo(
    () => ({
      total: notesList.length,
      draft: notesList.filter((n) => n.status === 'DRAFT').length,
      dispatched: notesList.filter((n) => n.status === 'DISPATCHED').length,
      delivered: notesList.filter((n) => n.status === 'DELIVERED').length,
    }),
    [notesList]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      showAlert.error(t('Customer Required', 'العميل مطلوب'), t('Please select a customer.', 'يرجى اختيار عميل.'));
      return;
    }
    const validItems = items.filter((i) => i.description.trim());
    if (!validItems.length) {
      showAlert.error(t('Item Required', 'الصنف مطلوب'), t('Add at least one item to deliver.', 'أضف صنفاً واحداً على الأقل.'));
      return;
    }
    setBusy(true);
    try {
      await customFetch(`/api/organizations/${orgId}/delivery-notes`, {
        method: 'POST',
        body: JSON.stringify({
          customerId,
          deliveryDate,
          deliveryAddress,
          driverName,
          vehicleNumber,
          receiverName,
          notes,
          items: validItems.map((it) => ({
            description: it.description.trim(),
            quantity: Number(it.quantity || 1),
            unit: it.unit || 'PCS',
          })),
        }),
      });
      setCreateOpen(false);
      setCustomerId('');
      setDeliveryAddress('');
      setDriverName('');
      setVehicleNumber('');
      setReceiverName('');
      setNotes('');
      setItems([{ description: '', quantity: '1', unit: 'PCS' }]);
      await refetch();
      showAlert.success(t('Delivery Note Created', 'تم إنشاء سند التسليم'), t('Ready for warehouse dispatch.', 'جاهز للتجهيز والشحن.'));
    } catch (err) {
      showAlert.error(t('Failed', 'فشل'), getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateFromInvoice = async (invoiceId: string) => {
    setBusy(true);
    try {
      const created: any = await customFetch(
        `/api/organizations/${orgId}/delivery-notes/from-invoice/${invoiceId}`,
        { method: 'POST' }
      );
      setFromInvoiceOpen(false);
      await refetch();
      if (created?.id) setSelectedDnId(created.id);
      showAlert.success(
        t('Delivery Note Generated!', 'تم إنشاء سند التسليم!'),
        t(`${created?.dnNumber || 'Delivery Note'} created from invoice.`, `تم إنشاء ${created?.dnNumber || 'سند التسليم'} من الفاتورة.`)
      );
    } catch (err) {
      showAlert.error(t('Failed', 'فشل'), getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleStatus = async (id: string, status: string) => {
    setBusy(true);
    try {
      await customFetch(`/api/organizations/${orgId}/delivery-notes/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await refetch();
      if (selectedDnId === id) await refetchDetail();
      showAlert.toast(t(`Status updated to ${status}`, `تم تحديث الحالة إلى ${status}`), 'success');
    } catch (err) {
      showAlert.error(t('Update Failed', 'فشل التحديث'), getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (dn: any) => {
    const ok = await showAlert.confirm(
      t(`Delete ${dn.dnNumber}?`, `حذف ${dn.dnNumber}؟`),
      t('This action cannot be undone.', 'لا يمكن التراجع عن هذا الإجراء.'),
      t('Delete', 'حذف'),
      t('Cancel', 'إلغاء')
    );
    if (!ok) return;
    try {
      await customFetch(`/api/organizations/${orgId}/delivery-notes/${dn.id}`, {
        method: 'DELETE',
      });
      if (selectedDnId === dn.id) setSelectedDnId(null);
      await refetch();
      showAlert.toast(t('Delivery note deleted', 'تم حذف سند التسليم'), 'success');
    } catch (err) {
      showAlert.error(t('Delete Failed', 'فشل الحذف'), getErrorMessage(err));
    }
  };

  const handleExportCsv = () => {
    if (!filtered.length) return;
    const headers = ['DN #', 'Customer', 'Source Ref', 'Delivery Date', 'Address', 'Status'];
    const fmt = (d?: string) => (d ? new Date(d).toISOString().split('T')[0] : '');
    const rows = filtered.map((n) => [
      `"${n.dnNumber}"`,
      `"${String(n.customerName || '').replace(/"/g, '""')}"`,
      `"${n.sourceReference || ''}"`,
      `"=""${fmt(n.deliveryDate)}"""`,
      `"${String(n.deliveryAddress || '').replace(/"/g, '""')}"`,
      `"${n.status}"`,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `delivery_notes_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintDn = (dn: any) => {
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;
    const rowsHtml = (dn.items || [])
      .map(
        (it: any, idx: number) =>
          `<tr><td>${idx + 1}</td><td>${it.description}</td><td style="text-align:right"><strong>${Number(it.quantity)}</strong></td><td style="text-align:right">${it.unit || 'PCS'}</td></tr>`
      )
      .join('');
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"/><title>${dn.dnNumber}</title>
      <style>body{font-family:system-ui,-apple-system,sans-serif;padding:36px;color:#0f172a}
      .hdr{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #027C45;padding-bottom:16px;margin-bottom:24px}
      .title{font-size:24px;font-weight:800;color:#027C45;margin:0}
      .meta{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:24px;font-size:14px}
      table{width:100%;border-collapse:collapse;font-size:14px;margin-bottom:36px}
      th{background:#f8fafc;border-bottom:2px solid #e2e8f0;padding:10px;text-align:left;font-size:12px;text-transform:uppercase;color:#475569}
      td{border-bottom:1px solid #e2e8f0;padding:10px}
      .sigs{display:grid;grid-template-columns:1fr 1fr 1fr;gap:24px;margin-top:48px;text-align:center;font-size:13px}
      .sigline{border-bottom:1px dashed #94a3b8;height:40px;margin-bottom:8px}
      @media print{body{padding:16px}}</style></head><body>
      <div class="hdr"><div><h1 class="title">DELIVERY NOTE</h1><div style="color:#64748b;margin-top:4px">${dn.dnNumber} · ${dn.status}</div></div>
      <div style="text-align:right"><strong>Warehouse Copy (No Prices)</strong></div></div>
      <div class="meta"><div><div style="color:#64748b;font-size:12px">CUSTOMER</div><strong>${dn.customerName}</strong><div>${dn.deliveryAddress || ''}</div></div>
      <div style="text-align:right"><div style="color:#64748b;font-size:12px">DELIVERY DATE</div><strong>${dn.deliveryDate ? new Date(dn.deliveryDate).toLocaleDateString() : '-'}</strong><div>${dn.sourceReference ? 'Ref: ' + dn.sourceReference : ''}</div></div></div>
      <table><thead><tr><th>#</th><th>Item Description</th><th style="text-align:right">Quantity</th><th style="text-align:right">Unit</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <div class="sigs"><div><div class="sigline"></div><strong>Prepared By</strong></div>
      <div><div class="sigline"></div><strong>Driver</strong><div>${dn.driverName || ''}</div></div>
      <div><div class="sigline"></div><strong>Received By (Customer)</strong></div></div>
      <script>window.onload=function(){window.print();}</script></body></html>`);
    win.document.close();
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 fade-up pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
          {t('Delivery Notes', 'سندات التسليم')}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="h-9 rounded-xl text-xs">
            <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCsv} className="h-9 rounded-xl text-xs gap-1.5">
            <Download className="w-3.5 h-3.5" />
            {t('Export CSV', 'تصدير CSV')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setFromInvoiceOpen(true)}
            className="h-9 rounded-xl text-xs font-semibold text-[#027C45] border-[#027C45]/30 hover:bg-emerald-50 gap-1.5"
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            {t('From Invoice', 'من فاتورة')}
          </Button>
          <Button
            onClick={() => setCreateOpen(true)}
            className="h-9 px-3.5 rounded-xl bg-[#027C45] hover:bg-[#026437] text-white text-xs font-bold gap-1.5"
          >
            <Plus className="w-4 h-4" />
            {t('New Delivery Note', 'سند تسليم جديد')}
          </Button>
        </div>
      </div>

      {/* 2x2 Mobile / 4-col Desktop KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Total Notes', 'إجمالي السندات')}</p>
          <p className="text-xl sm:text-2xl font-black mt-1 tabular-nums">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Draft', 'مسودة')}</p>
          <p className="text-xl sm:text-2xl font-black mt-1 text-slate-600 tabular-nums">{stats.draft}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Dispatched', 'تم الشحن')}</p>
          <p className="text-xl sm:text-2xl font-black mt-1 text-amber-600 tabular-nums">{stats.dispatched}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t('Delivered', 'تم التسليم')}</p>
          <p className="text-xl sm:text-2xl font-black mt-1 text-[#027C45] tabular-nums">{stats.delivered}</p>
        </div>
      </div>

      {/* List Card */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted-foreground absolute top-1/2 -translate-y-1/2 start-3" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search by DN #, customer, or invoice ref...', 'ابحث برقم السند أو العميل...')}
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
            <option value="DISPATCHED">DISPATCHED</option>
            <option value="DELIVERED">DELIVERED</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground uppercase">
                <th className="py-3 px-3 text-start">{t('DN #', 'رقم السند')}</th>
                <th className="py-3 px-3 text-start">{t('Customer', 'العميل')}</th>
                <th className="py-3 px-3 text-start">{t('Reference', 'المرجع')}</th>
                <th className="py-3 px-3 text-start">{t('Delivery Date', 'تاريخ التسليم')}</th>
                <th className="py-3 px-3 text-center">{t('Status', 'الحالة')}</th>
                <th className="py-3 px-3 text-end">{t('Actions', 'الإجراءات')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-muted-foreground">
                    {t('No delivery notes yet. Create one or generate directly from an invoice.', 'لا توجد سندات تسليم بعد.')}
                  </td>
                </tr>
              ) : (
                filtered.map((dn) => (
                  <tr key={dn.id} className="hover:bg-muted/30 transition-colors">
                    <td className="py-3 px-3 font-bold text-[#027C45] font-mono">{dn.dnNumber}</td>
                    <td className="py-3 px-3 font-medium">{dn.customerName}</td>
                    <td className="py-3 px-3 text-muted-foreground font-mono text-xs">{dn.sourceReference || '-'}</td>
                    <td className="py-3 px-3 text-muted-foreground tabular-nums">
                      {dn.deliveryDate ? new Date(dn.deliveryDate).toLocaleDateString() : '-'}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className={cn('px-2.5 py-0.5 rounded-full text-[11px] font-bold border', STATUS_BADGE[dn.status] || STATUS_BADGE.DRAFT)}>
                        {dn.status}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button variant="ghost" size="sm" onClick={() => setSelectedDnId(dn.id)} className="h-8 w-8 p-0">
                          <Eye className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleDelete(dn)} className="h-8 w-8 p-0 text-rose-600 hover:bg-rose-50">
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

      {/* Create Standalone Delivery Note Sheet */}
      <Sheet open={createOpen} onOpenChange={setCreateOpen}>
        <SheetContent side={isRtl ? 'left' : 'right'} className="w-full sm:max-w-xl overflow-y-auto">
          <SheetHeader className="pb-4 border-b border-border">
            <SheetTitle>{t('New Delivery Note', 'سند تسليم جديد')}</SheetTitle>
          </SheetHeader>
          <form onSubmit={handleCreate} className="space-y-4 mt-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-xs font-bold block">{t('Customer', 'العميل')} *</label>
                  <button
                    type="button"
                    onClick={() => setQuickCustomerOpen(true)}
                    className="text-[11px] font-semibold text-[#027C45] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <Plus size={11} /> {t('Add New', 'إضافة جديد')}
                  </button>
                </div>
                <select
                  value={customerId}
                  onChange={(e) => {
                    if (e.target.value === '__ADD_NEW__') {
                      setQuickCustomerOpen(true);
                      return;
                    }
                    setCustomerId(e.target.value);
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm"
                  required
                >
                  <option value="">{t('Select customer...', 'اختر العميل...')}</option>
                  <option value="__ADD_NEW__">+ {t('Add New Customer...', 'إضافة عميل جديد...')}</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.displayName || c.businessNameEnglish}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold mb-1 block">{t('Delivery Date', 'تاريخ التسليم')}</label>
                <Input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} className="rounded-xl" />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-bold mb-1 block">{t('Delivery Address', 'عنوان التسليم')}</label>
                <Input value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} placeholder={t('Riyadh, Olaya St...', 'الرياض...')} className="rounded-xl" />
              </div>
              <div>
                <label className="text-xs font-bold mb-1 block">{t('Driver Name', 'اسم السائق')}</label>
                <Input value={driverName} onChange={(e) => setDriverName(e.target.value)} className="rounded-xl" />
              </div>
              <div>
                <label className="text-xs font-bold mb-1 block">{t('Vehicle #', 'رقم المركبة')}</label>
                <Input value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} className="rounded-xl" />
              </div>
            </div>

            {/* Warehouse Items (No Prices) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase text-muted-foreground">{t('Items to Deliver (No Prices)', 'الأصناف للتسليم')}</label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setItems([...items, { description: '', quantity: '1', unit: 'PCS' }])}
                  className="h-7 text-xs gap-1 rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" /> {t('Add Item', 'إضافة')}
                </Button>
              </div>
              {items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 p-3 rounded-xl border border-border bg-muted/20 items-end">
                  <div className="col-span-6">
                    <label className="text-[11px] font-semibold text-muted-foreground">{t('Description', 'الوصف')}</label>
                    <Input
                      value={it.description}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].description = e.target.value;
                        setItems(next);
                      }}
                      className="rounded-lg h-9 text-sm"
                    />
                  </div>
                  <div className="col-span-3">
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
                  <div className="col-span-2">
                    <label className="text-[11px] font-semibold text-muted-foreground">{t('Unit', 'الوحدة')}</label>
                    <Input
                      value={it.unit}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].unit = e.target.value;
                        setItems(next);
                      }}
                      className="rounded-lg h-9 text-sm"
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    {items.length > 1 && (
                      <Button type="button" variant="ghost" size="sm" onClick={() => setItems(items.filter((_, i) => i !== idx))} className="h-9 w-8 p-0 text-rose-500">
                        <X className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label className="text-xs font-bold mb-1 block">{t('Notes', 'ملاحظات')}</label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} className="rounded-xl" />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} className="rounded-xl">
                {t('Cancel', 'إلغاء')}
              </Button>
              <Button type="submit" disabled={busy} className="rounded-xl bg-[#027C45] hover:bg-[#026437] text-white font-bold">
                {busy ? t('Saving...', 'جاري الحفظ...') : t('Create Delivery Note', 'إنشاء سند التسليم')}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* 1-Click Generate From Invoice Dialog */}
      <Dialog open={fromInvoiceOpen} onOpenChange={setFromInvoiceOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t('Generate Delivery Note from Invoice', 'إنشاء سند تسليم من فاتورة')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 mt-2">
            {invoices.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">{t('No sales invoices found.', 'لا توجد فواتير مبيعات.')}</p>
            ) : (
              invoices.map((inv) => (
                <div key={inv.id} className="flex items-center justify-between p-3 rounded-xl border border-border hover:bg-muted/30">
                  <div>
                    <p className="font-bold text-sm text-[#027C45] font-mono">{inv.invoiceNumber}</p>
                    <p className="text-xs text-muted-foreground">{inv.customerName}</p>
                  </div>
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => handleGenerateFromInvoice(inv.id)}
                    className="rounded-xl bg-[#027C45] hover:bg-[#026437] text-white text-xs font-bold"
                  >
                    {t('Generate DN', 'إنشاء السند')}
                  </Button>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* View / Print Delivery Note with Signature Blocks (No Prices) */}
      <Dialog open={!!selectedDnId} onOpenChange={(o) => !o && setSelectedDnId(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          {selectedDn && (
            <div className="space-y-5">
              <DialogHeader>
                <div className="flex items-center gap-3">
                  {session?.organizations?.find((o: any) => o.organization.id === orgId)?.organization?.logoUrl ? (
                    <img
                      src={session.organizations.find((o: any) => o.organization.id === orgId)!.organization.logoUrl!}
                      alt="Company Logo"
                      className="max-h-12 max-w-[120px] object-contain rounded-lg border border-border/60 bg-white p-1"
                    />
                  ) : null}
                  <DialogTitle className="flex items-center gap-2 text-lg font-black">
                    <Truck className="w-5 h-5 text-[#027C45]" />
                    {selectedDn.dnNumber}
                    <span className={cn('px-2.5 py-0.5 rounded-full text-[11px] font-bold border', STATUS_BADGE[selectedDn.status] || STATUS_BADGE.DRAFT)}>
                      {selectedDn.status}
                    </span>
                  </DialogTitle>
                </div>
              </DialogHeader>

              <div className="flex flex-wrap gap-2 print:hidden">
                <Button variant="outline" size="sm" onClick={() => handlePrintDn(selectedDn)} className="rounded-xl text-xs gap-1.5">
                  <Printer className="w-3.5 h-3.5" /> {t('Print Warehouse Copy', 'طباعة نسخة المستودع')}
                </Button>
                {selectedDn.status === 'DRAFT' && (
                  <Button variant="outline" size="sm" onClick={() => handleStatus(selectedDn.id, 'DISPATCHED')} className="rounded-xl text-xs gap-1.5 text-amber-700">
                    <Truck className="w-3.5 h-3.5" /> {t('Mark Dispatched', 'تم الشحن')}
                  </Button>
                )}
                {selectedDn.status !== 'DELIVERED' && (
                  <Button
                    size="sm"
                    onClick={() => handleStatus(selectedDn.id, 'DELIVERED')}
                    className="rounded-xl text-xs gap-1.5 bg-[#027C45] hover:bg-[#026437] text-white font-bold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> {t('Mark Delivered', 'تم التسليم')}
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm border-y border-border py-4">
                <div>
                  <p className="text-xs text-muted-foreground">{t('Customer', 'العميل')}</p>
                  <p className="font-bold">{selectedDn.customerName}</p>
                  {selectedDn.deliveryAddress && (
                    <p className="text-xs text-muted-foreground mt-0.5">{selectedDn.deliveryAddress}</p>
                  )}
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">{t('Delivery Date', 'تاريخ التسليم')}</p>
                  <p className="font-semibold">
                    {selectedDn.deliveryDate ? new Date(selectedDn.deliveryDate).toLocaleDateString() : '-'}
                  </p>
                  {selectedDn.sourceReference && (
                    <p className="text-xs text-muted-foreground mt-0.5">Ref: {selectedDn.sourceReference}</p>
                  )}
                </div>
              </div>

              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2 text-start">#</th>
                    <th className="py-2 text-start">{t('Item Description', 'الوصف')}</th>
                    <th className="py-2 text-end">{t('Quantity', 'الكمية')}</th>
                    <th className="py-2 text-end">{t('Unit', 'الوحدة')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {(selectedDn.items || []).map((it: any, idx: number) => (
                    <tr key={it.id || idx}>
                      <td className="py-2 text-muted-foreground">{idx + 1}</td>
                      <td className="py-2 font-medium">{it.description}</td>
                      <td className="py-2 text-end font-bold tabular-nums">{Number(it.quantity)}</td>
                      <td className="py-2 text-end text-muted-foreground">{it.unit || 'PCS'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Warehouse & Customer Signature Block */}
              <div className="grid grid-cols-3 gap-4 pt-8 border-t border-border text-xs text-center text-muted-foreground">
                <div>
                  <div className="border-b border-dashed border-border pb-6 mb-1.5" />
                  <p className="font-semibold text-foreground">{t('Prepared By', 'أعد بواسطة')}</p>
                </div>
                <div>
                  <div className="border-b border-dashed border-border pb-6 mb-1.5" />
                  <p className="font-semibold text-foreground">{t('Driver', 'السائق')}</p>
                  {selectedDn.driverName && <p>{selectedDn.driverName}</p>}
                </div>
                <div>
                  <div className="border-b border-dashed border-border pb-6 mb-1.5" />
                  <p className="font-semibold text-foreground">{t('Received By (Customer)', 'استلم بواسطة')}</p>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <QuickCreatePartyModal
        open={quickCustomerOpen}
        onOpenChange={setQuickCustomerOpen}
        orgId={orgId}
        role="customer"
        onCreated={(created) => {
          if (created?.id) setCustomerId(created.id);
        }}
      />
    </div>
  );
}
