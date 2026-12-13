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
import { Plus, RefreshCw, Search, Trash2, Banknote, ShieldCheck } from 'lucide-react';

export function PayrollEmployeesPage() {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId =
    session?.preferences?.currentOrganizationId ||
    session?.organizations?.[0]?.organization.id ||
    '';

  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Clean empty form state (zero pre-filled values)
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [iqamaOrNationalId, setIqamaOrNationalId] = useState('');
  const [nationality, setNationality] = useState<'SAUDI' | 'NON_SAUDI'>('SAUDI');
  const [iban, setIban] = useState('');
  const [basicSalary, setBasicSalary] = useState('');
  const [housingAllowance, setHousingAllowance] = useState('');
  const [transportAllowance, setTransportAllowance] = useState('');
  const [gosiEligible, setGosiEligible] = useState(true);

  const { data: employees = [], isLoading, refetch } = useQuery<any[]>({
    queryKey: ['payroll-employees', orgId],
    enabled: !!orgId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/payroll/employees`),
  });

  const filtered = useMemo(() => {
    if (!search.trim()) return employees;
    const q = search.toLowerCase();
    return employees.filter(
      (e) =>
        String(e.nameEn || '').toLowerCase().includes(q) ||
        String(e.employeeCode || '').toLowerCase().includes(q) ||
        String(e.iqamaOrNationalId || '').toLowerCase().includes(q)
    );
  }, [employees, search]);

  const stats = useMemo(() => ({
    total: filtered.length,
    saudi: filtered.filter((e) => e.nationality === 'SAUDI').length,
    nonSaudi: filtered.filter((e) => e.nationality === 'NON_SAUDI').length,
    monthlyGross: filtered.reduce(
      (a, e) => a + Number(e.basicSalary || 0) + Number(e.housingAllowance || 0) + Number(e.transportAllowance || 0),
      0
    ),
  }), [filtered]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameEn.trim() || !basicSalary) return;
    setBusy(true);
    try {
      await customFetch(`/api/organizations/${orgId}/payroll/employees`, {
        method: 'POST',
        body: JSON.stringify({
          nameEn,
          nameAr,
          jobTitle,
          iqamaOrNationalId,
          nationality,
          iban,
          basicSalary: Number(basicSalary),
          housingAllowance: Number(housingAllowance || 0),
          transportAllowance: Number(transportAllowance || 0),
          gosiEligible,
        }),
      });
      setOpen(false);
      setNameEn('');
      setNameAr('');
      setJobTitle('');
      setIqamaOrNationalId('');
      setIban('');
      setBasicSalary('');
      setHousingAllowance('');
      setTransportAllowance('');
      await refetch();
      showAlert.success(t('Employee Added', 'تم إضافة الموظف'), t('Included in upcoming monthly payroll runs.', 'سيتم تضمينه في مسير الرواتب القادم.'));
    } catch (err) {
      showAlert.error(t('Failed', 'فشل'), getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (emp: any) => {
    const ok = await showAlert.confirm(
      t(`Remove ${emp.nameEn}?`, `حذف ${emp.nameEn}؟`),
      t('This action cannot be undone.', 'لا يمكن التراجع عن هذا الإجراء.'),
      t('Delete', 'حذف'),
      t('Cancel', 'إلغاء')
    );
    if (!ok) return;
    try {
      await customFetch(`/api/organizations/${orgId}/payroll/employees/${emp.id}`, { method: 'DELETE' });
      await refetch();
      showAlert.toast(t('Employee removed', 'تم الحذف'), 'success');
    } catch (err) {
      showAlert.error(t('Delete Failed', 'فشل الحذف'), getErrorMessage(err));
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 fade-up pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
          {t('Employees', 'الموظفون')}
        </h1>
        <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="h-9 w-9 sm:w-auto px-0 sm:px-3 rounded-xl shrink-0 cursor-pointer">
            <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
          </Button>
          <Link href="/payroll/runs" className="flex-1 sm:flex-none">
            <Button variant="outline" size="sm" className="h-9 w-full sm:w-auto px-2.5 sm:px-3 rounded-xl text-xs font-semibold text-[#027C45] border-[#027C45]/30 gap-1.5 whitespace-nowrap cursor-pointer">
              <Banknote className="w-3.5 h-3.5 shrink-0" /> {t('Run Payroll', 'مسير الرواتب')}
            </Button>
          </Link>
          <Button onClick={() => setOpen(true)} className="h-9 flex-1 sm:flex-none px-2.5 sm:px-3.5 rounded-xl bg-[#027C45] hover:bg-[#026437] text-white text-xs font-bold gap-1.5 whitespace-nowrap cursor-pointer">
            <Plus className="w-4 h-4 shrink-0" /> {t('Add Employee', 'إضافة موظف')}
          </Button>
        </div>
      </div>

      {/* 2x2 Mobile / 4-col Desktop KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground truncate">{t('Total Employees', 'إجمالي الموظفين')}</p>
          <p className="text-xl sm:text-2xl font-black mt-1 tabular-nums">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground truncate">{t('Saudi Nationals', 'سعوديون')}</p>
          <p className="text-xl sm:text-2xl font-black mt-1 text-[#027C45] tabular-nums">{stats.saudi}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground truncate">{t('Non-Saudi', 'غير سعوديين')}</p>
          <p className="text-xl sm:text-2xl font-black mt-1 text-sky-600 tabular-nums">{stats.nonSaudi}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4 shadow-xs">
          <p className="text-[11px] font-semibold uppercase text-muted-foreground truncate">{t('Monthly Gross', 'إجمالي الرواتب')}</p>
          <p className="text-lg sm:text-2xl font-black mt-1 tabular-nums truncate">
            {formatCurrency(stats.monthlyGross, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4 shadow-xs space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-muted-foreground absolute top-1/2 -translate-y-1/2 start-3" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search by name, code, or Iqama/National ID...', 'ابحث بالاسم أو الهوية...')}
            className="ps-9 rounded-xl"
          />
        </div>

        <div className="-mx-3.5 px-3.5 sm:mx-0 sm:px-0 overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground uppercase whitespace-nowrap">
                <th className="py-3 px-3 text-start">{t('Employee', 'الموظف')}</th>
                <th className="py-3 px-3 text-center">{t('Nationality', 'الجنسية')}</th>
                <th className="py-3 px-3 text-end">{t('Basic', 'الأساسي')}</th>
                <th className="py-3 px-3 text-end">{t('Allowances', 'البدلات')}</th>
                <th className="py-3 px-3 text-end">{t('Gross (SAR)', 'الإجمالي')}</th>
                <th className="py-3 px-3 text-center">{t('GOSI', 'التأمينات')}</th>
                <th className="py-3 px-3 text-end">{t('Actions', 'الإجراءات')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-muted-foreground">
                    {t('No employees added yet. Click "Add Employee" to set up Saudi Payroll.', 'لا يوجد موظفون بعد.')}
                  </td>
                </tr>
              ) : (
                filtered.map((e) => {
                  const allowances = Number(e.housingAllowance || 0) + Number(e.transportAllowance || 0);
                  const gross = Number(e.basicSalary || 0) + allowances;
                  return (
                    <tr key={e.id} className="hover:bg-muted/30 whitespace-nowrap">
                      <td className="py-3 px-3">
                        <p className="font-bold text-foreground">{isRtl ? e.nameAr || e.nameEn : e.nameEn}</p>
                        <p className="text-xs text-muted-foreground font-mono">
                          {e.employeeCode}{e.jobTitle ? ` · ${e.jobTitle}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className={cn('px-2.5 py-0.5 rounded-full text-[11px] font-bold border', e.nationality === 'SAUDI' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-sky-50 text-sky-700 border-sky-200')}>
                          {e.nationality === 'SAUDI' ? t('Saudi', 'سعودي') : t('Non-Saudi', 'مقيم')}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-end tabular-nums">SAR {Number(e.basicSalary).toFixed(2)}</td>
                      <td className="py-3 px-3 text-end tabular-nums">SAR {allowances.toFixed(2)}</td>
                      <td className="py-3 px-3 text-end font-black text-[#027C45] tabular-nums">SAR {gross.toFixed(2)}</td>
                      <td className="py-3 px-3 text-center">
                        {e.gosiEligible ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#027C45]">
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> {e.nationality === 'SAUDI' ? '9.75% / 11.75%' : '0% / 2%'}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">-</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-end">
                        <Button variant="ghost" size="sm" onClick={() => handleDelete(e)} className="h-8 w-8 p-0 text-rose-600 hover:bg-rose-50 cursor-pointer">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Employee Sheet (Zero pre-filled values) */}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side={isRtl ? 'left' : 'right'} className="w-full max-w-[100vw] sm:max-w-md overflow-y-auto px-4 sm:px-6 pb-6">
          <SheetHeader className="pb-3.5 sm:pb-4 border-b border-border text-start">
            <SheetTitle className="text-base sm:text-lg">{t('Add Employee', 'إضافة موظف')}</SheetTitle>
          </SheetHeader>
          <form onSubmit={handleCreate} className="space-y-3 sm:space-y-3.5 mt-4">
            <div className="grid grid-cols-2 gap-2 sm:gap-1.5">
              {(['SAUDI', 'NON_SAUDI'] as const).map((nat) => (
                <button
                  key={nat}
                  type="button"
                  onClick={() => setNationality(nat)}
                  className={cn(
                    'px-2.5 py-2 sm:py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer flex flex-col sm:flex-row items-center justify-center sm:gap-1 leading-tight text-center',
                    nationality === nat ? 'bg-[#027C45] text-white border-[#027C45] shadow-xs' : 'bg-background text-muted-foreground border-border hover:bg-muted/40'
                  )}
                >
                  {nat === 'SAUDI' ? (
                    isRtl ? (
                      <span>سعودي (21.5%)</span>
                    ) : (
                      <>
                        <span>Saudi National</span>
                        <span className="text-[10px] sm:text-xs font-semibold opacity-90">(GOSI 21.5%)</span>
                      </>
                    )
                  ) : isRtl ? (
                    <span>غير سعودي (2%)</span>
                  ) : (
                    <>
                      <span>Non-Saudi</span>
                      <span className="text-[10px] sm:text-xs font-semibold opacity-90">(GOSI 2%)</span>
                    </>
                  )}
                </button>
              ))}
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Full Name (EN)', 'الاسم (إنجليزي)')} *</label>
              <Input value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Mohammed Al-Qahtani" required className="h-9.5 sm:h-10 rounded-xl text-sm" />
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Full Name (AR)', 'الاسم (عربي)')}</label>
              <Input value={nameAr} onChange={(e) => setNameAr(e.target.value)} placeholder="محمد القحطاني" className="h-9.5 sm:h-10 rounded-xl text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <div className="min-w-0">
                <label className="text-xs font-bold mb-1 block truncate">{t('Job Title', 'المسمى الوظيفي')}</label>
                <Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Accountant" className="h-9.5 sm:h-10 rounded-xl text-sm" />
              </div>
              <div className="min-w-0">
                <label className="text-xs font-bold mb-1 block truncate">{t('National ID / Iqama', 'الهوية / الإقامة')}</label>
                <Input value={iqamaOrNationalId} onChange={(e) => setIqamaOrNationalId(e.target.value)} placeholder="10XXXXXXXX" className="h-9.5 sm:h-10 rounded-xl text-sm" />
              </div>
            </div>
            <div>
              <label className="text-xs font-bold mb-1 block">{t('Bank IBAN (WPS)', 'رقم الآيبان')}</label>
              <Input value={iban} onChange={(e) => setIban(e.target.value)} placeholder="SA0380000000608010167519" className="h-9.5 sm:h-10 rounded-xl text-sm" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="min-w-0">
                <label className="text-xs font-bold mb-1 block truncate">{t('Basic', 'الأساسي')} *</label>
                <Input type="number" min="1" step="any" value={basicSalary} onChange={(e) => setBasicSalary(e.target.value)} placeholder="8000" required className="h-9.5 sm:h-10 rounded-xl text-sm px-2.5 sm:px-3" />
              </div>
              <div className="min-w-0">
                <label className="text-xs font-bold mb-1 block truncate">{t('Housing', 'السكن')}</label>
                <Input type="number" min="0" step="any" value={housingAllowance} onChange={(e) => setHousingAllowance(e.target.value)} placeholder="2000" className="h-9.5 sm:h-10 rounded-xl text-sm px-2.5 sm:px-3" />
              </div>
              <div className="min-w-0">
                <label className="text-xs font-bold mb-1 block truncate">{t('Transport', 'المواصلات')}</label>
                <Input type="number" min="0" step="any" value={transportAllowance} onChange={(e) => setTransportAllowance(e.target.value)} placeholder="500" className="h-9.5 sm:h-10 rounded-xl text-sm px-2.5 sm:px-3" />
              </div>
            </div>
            <label className="flex items-start sm:items-center gap-2 text-xs font-semibold cursor-pointer leading-snug pt-0.5">
              <input type="checkbox" checked={gosiEligible} onChange={(e) => setGosiEligible(e.target.checked)} className="rounded mt-0.5 sm:mt-0 shrink-0" />
              <span>{t('GOSI Eligible (Auto-calculate statutory deductions)', 'خاضع للتأمينات الاجتماعية GOSI')}</span>
            </label>
            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-3">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="h-10 sm:h-9 w-full sm:w-auto rounded-xl text-xs font-bold cursor-pointer">{t('Cancel', 'إلغاء')}</Button>
              <Button type="submit" disabled={busy} className="h-10 sm:h-9 w-full sm:w-auto rounded-xl bg-[#027C45] hover:bg-[#026437] text-white text-xs font-bold cursor-pointer">
                {busy ? t('Saving...', 'جاري الحفظ...') : t('Save Employee', 'حفظ الموظف')}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
