import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useGetCurrentSession, customFetch } from '@workspace/api-client-react';
import { useTranslation, formatCurrency, cn } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Plus, RefreshCw, CheckCircle2, XCircle } from 'lucide-react';

const STATUS_BADGE: Record<string, string> = {
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  APPROVED: 'bg-sky-50 text-sky-700 border-sky-200',
  PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function PayrollClaimsPage() {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId =
    session?.preferences?.currentOrganizationId ||
    session?.organizations?.[0]?.organization.id ||
    '';

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [category, setCategory] = useState('TRAVEL');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');

  const { data: employees = [] } = useQuery<any[]>({
    queryKey: ['payroll-employees', orgId],
    enabled: !!orgId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/payroll/employees`),
  });

  const { data: claims = [], isLoading, refetch } = useQuery<any[]>({
    queryKey: ['payroll-claims', orgId],
    enabled: !!orgId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/payroll/claims`),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId || !amount) return;
    setBusy(true);
    try {
      await customFetch(`/api/organizations/${orgId}/payroll/claims`, {
        method: 'POST',
        body: JSON.stringify({ employeeId, category, amount: Number(amount), description }),
      });
      setOpen(false);
      setAmount('');
      setDescription('');
      await refetch();
      showAlert.success(t('Expense Claim Submitted', 'تم تقديم المطالبة'), t('Pending approval.', 'بانتظار الاعتماد.'));
    } catch (err) {
      showAlert.error(t('Failed', 'فشل'), getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleStatus = async (id: string, status: string) => {
    try {
      await customFetch(`/api/organizations/${orgId}/payroll/claims/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await refetch();
      showAlert.toast(t(`Claim marked ${status}`, `تم تحديث الحالة إلى ${status}`), 'success');
    } catch (err) {
      showAlert.error(t('Update Failed', 'فشل التحديث'), getErrorMessage(err));
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 fade-up pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
          {t('Employee Expense Claims', 'مطالبات مصروفات الموظفين')}
        </h1>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="h-9 rounded-xl">
            <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
          </Button>
          <Button onClick={() => setOpen(true)} className="h-9 px-3.5 rounded-xl bg-[#027C45] hover:bg-[#026437] text-white text-xs font-bold gap-1.5">
            <Plus className="w-4 h-4" /> {t('New Claim', 'مطالبة جديدة')}
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground uppercase">
                <th className="py-3 px-3 text-start">{t('Claim #', 'رقم المطالبة')}</th>
                <th className="py-3 px-3 text-start">{t('Employee', 'الموظف')}</th>
                <th className="py-3 px-3 text-center">{t('Category', 'الفئة')}</th>
                <th className="py-3 px-3 text-end">{t('Amount (SAR)', 'المبلغ')}</th>
                <th className="py-3 px-3 text-center">{t('Status', 'الحالة')}</th>
                <th className="py-3 px-3 text-end">{t('Actions', 'الإجراءات')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {claims.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-muted-foreground">
                    {t('No employee expense claims submitted yet.', 'لا توجد مطالبات مصروفات بعد.')}
                  </td>
                </tr>
              ) : (
                claims.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/30">
                    <td className="py-3 px-3 font-mono font-bold text-[#027C45]">{c.claimNumber}</td>
                    <td className="py-3 px-3 font-semibold">{c.employeeName}</td>
                    <td className="py-3 px-3 text-center text-xs text-muted-foreground">{c.category}</td>
                    <td className="py-3 px-3 text-end font-bold tabular-nums">{formatCurrency(Number(c.amount), 'SAR', isRtl ? 'ar-SA' : 'en-US')}</td>
                    <td className="py-3 px-3 text-center">
                      <span className={cn('px-2.5 py-0.5 rounded-full text-[11px] font-bold border', STATUS_BADGE[c.status] || STATUS_BADGE.PENDING)}>
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {c.status === 'PENDING' && (
                          <>
                            <Button variant="outline" size="sm" onClick={() => handleStatus(c.id, 'APPROVED')} className="h-8 px-2 text-xs text-[#027C45] gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> {t('Approve', 'اعتماد')}
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => handleStatus(c.id, 'REJECTED')} className="h-8 w-8 p-0 text-rose-600">
                              <XCircle className="w-4 h-4" />
                            </Button>
                          </>
                        )}
                        {c.status === 'APPROVED' && (
                          <Button size="sm" onClick={() => handleStatus(c.id, 'PAID')} className="h-8 px-2.5 text-xs bg-[#027C45] text-white">
                            {t('Mark Paid', 'تم الدفع')}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side={isRtl ? 'left' : 'right'} className="w-full sm:max-w-md">
          <SheetHeader className="pb-4 border-b border-border">
            <SheetTitle>{t('Submit Expense Claim', 'تقديم مطالبة مصروف')}</SheetTitle>
          </SheetHeader>
          <form onSubmit={handleCreate} className="space-y-4 mt-4">
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Employee', 'الموظف')} *</label>
              <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm" required>
                <option value="">{t('Select employee...', 'اختر الموظف...')}</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.nameEn} ({e.employeeCode})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Category', 'الفئة')}</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm">
                <option value="TRAVEL">TRAVEL</option>
                <option value="FUEL">FUEL</option>
                <option value="MEALS">MEALS</option>
                <option value="OFFICE">OFFICE</option>
                <option value="OTHER">OTHER</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Amount (SAR)', 'المبلغ')} *</label>
              <Input type="number" min="0.01" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 350" required className="rounded-xl" />
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Description', 'الوصف')}</label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Client site visit fuel & meals" className="rounded-xl" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl">{t('Cancel', 'إلغاء')}</Button>
              <Button type="submit" disabled={busy} className="rounded-xl bg-[#027C45] hover:bg-[#026437] text-white font-bold">
                {busy ? t('Submitting...', 'جاري الحفظ...') : t('Submit Claim', 'تقديم')}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
