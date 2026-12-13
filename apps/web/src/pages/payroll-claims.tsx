import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useGetCurrentSession, customFetch } from '@workspace/api-client-react';
import { useTranslation, formatCurrency, cn } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Plus, RefreshCw, CheckCircle2, XCircle, ChevronDown, Check } from 'lucide-react';

const CLAIM_CATEGORIES = ['TRAVEL', 'FUEL', 'MEALS', 'OFFICE', 'OTHER'] as const;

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
  const [empPickerOpen, setEmpPickerOpen] = useState(false);
  const [catPickerOpen, setCatPickerOpen] = useState(false);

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
        <div className="flex flex-nowrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="h-9 w-9 sm:w-auto px-0 sm:px-3 rounded-xl shrink-0 cursor-pointer">
            <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
          </Button>
          <Button onClick={() => setOpen(true)} className="h-9 flex-1 sm:flex-none px-3.5 rounded-xl bg-[#027C45] hover:bg-[#026437] text-white text-xs font-bold gap-1.5 whitespace-nowrap cursor-pointer">
            <Plus className="w-4 h-4 shrink-0" /> {t('New Claim', 'مطالبة جديدة')}
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4 shadow-xs">
        <div className="-mx-3.5 px-3.5 sm:mx-0 sm:px-0 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground uppercase whitespace-nowrap">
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
                  <tr key={c.id} className="hover:bg-muted/30 whitespace-nowrap">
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
                            <Button variant="outline" size="sm" onClick={() => handleStatus(c.id, 'APPROVED')} className="h-8 px-2 text-xs text-[#027C45] gap-1 cursor-pointer">
                              <CheckCircle2 className="w-3.5 h-3.5" /> {t('Approve', 'اعتماد')}
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => handleStatus(c.id, 'REJECTED')} className="h-8 w-8 p-0 text-rose-600 cursor-pointer">
                              <XCircle className="w-4 h-4" />
                            </Button>
                          </>
                        )}
                        {c.status === 'APPROVED' && (
                          <Button size="sm" onClick={() => handleStatus(c.id, 'PAID')} className="h-8 px-2.5 text-xs bg-[#027C45] text-white cursor-pointer">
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
        <SheetContent side={isRtl ? 'left' : 'right'} className="w-full max-w-[100vw] sm:max-w-md overflow-y-auto px-4 sm:px-6 pb-6">
          <SheetHeader className="pb-3.5 sm:pb-4 border-b border-border text-start">
            <SheetTitle className="text-base sm:text-lg">{t('Submit Expense Claim', 'تقديم مطالبة مصروف')}</SheetTitle>
          </SheetHeader>
          <form onSubmit={handleCreate} className="space-y-3.5 sm:space-y-4 mt-4">
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Employee', 'الموظف')} *</label>
              <Popover open={empPickerOpen} onOpenChange={setEmpPickerOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className={cn(
                      'w-full h-10 px-3 rounded-xl border border-border bg-background text-sm flex items-center justify-between gap-2 cursor-pointer hover:border-[#027C45]/50 transition-colors',
                      !employeeId && 'text-muted-foreground'
                    )}
                  >
                    <span className="truncate text-start">
                      {(() => {
                        const found = employees.find((e) => e.id === employeeId);
                        return found ? `${found.nameEn} (${found.employeeCode})` : t('Select employee...', 'اختر الموظف...');
                      })()}
                    </span>
                    <ChevronDown className={cn('w-4 h-4 text-muted-foreground shrink-0 transition-transform', empPickerOpen && 'rotate-180')} />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  sideOffset={6}
                  collisionPadding={12}
                  className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] p-1.5 rounded-xl border border-border bg-card shadow-xl max-h-60 overflow-y-auto z-50"
                >
                  <div className="space-y-0.5">
                    {employees.length === 0 ? (
                      <div className="px-2.5 py-3 text-center text-xs text-muted-foreground">
                        {t('No employees found', 'لا يوجد موظفون')}
                      </div>
                    ) : (
                      employees.map((e) => {
                        const isSelected = e.id === employeeId;
                        return (
                          <button
                            key={e.id}
                            type="button"
                            onClick={() => {
                              setEmployeeId(e.id);
                              setEmpPickerOpen(false);
                            }}
                            className={cn(
                              'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-start text-xs font-medium transition-colors cursor-pointer',
                              isSelected ? 'bg-[#027C45]/10 text-[#027C45] font-semibold' : 'text-foreground hover:bg-muted'
                            )}
                          >
                            <span className="truncate">{e.nameEn} <span className="font-mono text-muted-foreground">({e.employeeCode})</span></span>
                            {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-[#027C45]" />}
                          </button>
                        );
                      })
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Category', 'الفئة')}</label>
              <Popover open={catPickerOpen} onOpenChange={setCatPickerOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm flex items-center justify-between gap-2 cursor-pointer hover:border-[#027C45]/50 transition-colors"
                  >
                    <span className="truncate text-start">{category}</span>
                    <ChevronDown className={cn('w-4 h-4 text-muted-foreground shrink-0 transition-transform', catPickerOpen && 'rotate-180')} />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  sideOffset={6}
                  collisionPadding={12}
                  className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] p-1.5 rounded-xl border border-border bg-card shadow-xl max-h-60 overflow-y-auto z-50"
                >
                  <div className="space-y-0.5">
                    {CLAIM_CATEGORIES.map((cat) => {
                      const isSelected = cat === category;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            setCategory(cat);
                            setCatPickerOpen(false);
                          }}
                          className={cn(
                            'w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-start text-xs font-medium transition-colors cursor-pointer',
                            isSelected ? 'bg-[#027C45]/10 text-[#027C45] font-semibold' : 'text-foreground hover:bg-muted'
                          )}
                        >
                          <span>{cat}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-[#027C45]" />}
                        </button>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Amount (SAR)', 'المبلغ')} *</label>
              <Input type="number" min="0.01" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 350" required className="h-10 rounded-xl text-sm" />
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Description', 'الوصف')}</label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Client site visit fuel & meals" className="h-10 rounded-xl text-sm" />
            </div>
            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-3">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="h-10 sm:h-9 w-full sm:w-auto rounded-xl text-xs font-bold cursor-pointer">{t('Cancel', 'إلغاء')}</Button>
              <Button type="submit" disabled={busy} className="h-10 sm:h-9 w-full sm:w-auto rounded-xl bg-[#027C45] hover:bg-[#026437] text-white text-xs font-bold cursor-pointer">
                {busy ? t('Submitting...', 'جاري الحفظ...') : t('Submit Claim', 'تقديم')}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
