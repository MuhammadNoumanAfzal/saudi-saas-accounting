import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useGetCurrentSession, customFetch } from '@workspace/api-client-react';
import { useTranslation, formatCurrency, cn } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Plus, RefreshCw, Warehouse, MapPin, Trash2, CheckCircle2 } from 'lucide-react';

export function InventoryWarehousesPage() {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId =
    session?.preferences?.currentOrganizationId ||
    session?.organizations?.[0]?.organization.id ||
    '';

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [city, setCity] = useState('Riyadh');
  const [address, setAddress] = useState('');
  const [isDefault, setIsDefault] = useState(false);

  const { data: warehouses = [], isLoading, refetch } = useQuery<any[]>({
    queryKey: ['inventory-warehouses', orgId],
    enabled: !!orgId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/inventory/warehouses`),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameEn.trim()) return;
    setBusy(true);
    try {
      await customFetch(`/api/organizations/${orgId}/inventory/warehouses`, {
        method: 'POST',
        body: JSON.stringify({ nameEn, nameAr, city, address, isDefault }),
      });
      setOpen(false);
      setNameEn('');
      setNameAr('');
      setAddress('');
      setIsDefault(false);
      await refetch();
      showAlert.success(t('Warehouse Created', 'تم إنشاء المستودع'), t('Warehouse is ready for stock tracking.', 'المستودع جاهز لإدارة المخزون.'));
    } catch (err) {
      showAlert.error(t('Failed', 'فشل'), getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (wh: any) => {
    const ok = await showAlert.confirm(
      t(`Delete ${wh.nameEn}?`, `حذف ${wh.nameEn}؟`),
      t('All stock records in this warehouse will be removed.', 'سيتم حذف سجلات المخزون في هذا المستودع.'),
      t('Delete', 'حذف'),
      t('Cancel', 'إلغاء')
    );
    if (!ok) return;
    try {
      await customFetch(`/api/organizations/${orgId}/inventory/warehouses/${wh.id}`, { method: 'DELETE' });
      await refetch();
      showAlert.toast(t('Warehouse deleted', 'تم حذف المستودع'), 'success');
    } catch (err) {
      showAlert.error(t('Delete Failed', 'فشل الحذف'), getErrorMessage(err));
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 fade-up pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
          {t('Warehouses', 'المستودعات')}
        </h1>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="h-9 rounded-xl">
            <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
          </Button>
          <Button onClick={() => setOpen(true)} className="h-9 px-3.5 rounded-xl bg-[#027C45] hover:bg-[#026437] text-white text-xs font-bold gap-1.5">
            <Plus className="w-4 h-4" /> {t('New Warehouse', 'مستودع جديد')}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {warehouses.map((wh) => (
          <div key={wh.id} className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-[#027C45] flex items-center justify-center shrink-0">
                  <Warehouse className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-bold text-foreground">{isRtl ? wh.nameAr || wh.nameEn : wh.nameEn}</h2>
                    {wh.isDefault && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-[#027C45] border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3" /> {t('Default', 'رئيسي')}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground font-mono">{wh.code}</p>
                </div>
              </div>
              {!wh.isDefault && (
                <Button variant="ghost" size="sm" onClick={() => handleDelete(wh)} className="h-8 w-8 p-0 text-rose-600 hover:bg-rose-50">
                  <Trash2 className="w-4 h-4" />
                </Button>
              )}
            </div>

            {wh.city && (
              <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" /> {wh.city}{wh.address ? ` — ${wh.address}` : ''}
              </p>
            )}

            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-border/70 text-center">
              <div>
                <p className="text-[10px] uppercase text-muted-foreground font-semibold">{t('SKUs', 'الأصناف')}</p>
                <p className="text-sm font-black tabular-nums">{wh.skuCount || 0}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-muted-foreground font-semibold">{t('Units', 'الكمية')}</p>
                <p className="text-sm font-black tabular-nums">{Number(wh.totalUnits || 0)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-muted-foreground font-semibold">{t('Value', 'القيمة')}</p>
                <p className="text-xs font-black text-[#027C45] tabular-nums truncate">
                  {formatCurrency(Number(wh.stockValue || 0), 'SAR', isRtl ? 'ar-SA' : 'en-US')}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side={isRtl ? 'left' : 'right'} className="w-full sm:max-w-md">
          <SheetHeader className="pb-4 border-b border-border">
            <SheetTitle>{t('New Warehouse', 'مستودع جديد')}</SheetTitle>
          </SheetHeader>
          <form onSubmit={handleCreate} className="space-y-4 mt-4">
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Warehouse Name (EN)', 'اسم المستودع (إنجليزي)')} *</label>
              <Input value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Jeddah Distribution Hub" required className="rounded-xl" />
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Warehouse Name (AR)', 'اسم المستودع (عربي)')}</label>
              <Input value={nameAr} onChange={(e) => setNameAr(e.target.value)} placeholder="مستودع جدة" className="rounded-xl" />
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('City', 'المدينة')}</label>
              <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Riyadh / Jeddah / Dammam" className="rounded-xl" />
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Address', 'العنوان')}</label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Industrial Area, Gate 4" className="rounded-xl" />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} className="rounded" />
              {t('Set as default warehouse', 'تعيين كمستودع افتراضي')}
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl">{t('Cancel', 'إلغاء')}</Button>
              <Button type="submit" disabled={busy} className="rounded-xl bg-[#027C45] hover:bg-[#026437] text-white font-bold">
                {busy ? t('Saving...', 'جاري الحفظ...') : t('Create Warehouse', 'إنشاء المستودع')}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
