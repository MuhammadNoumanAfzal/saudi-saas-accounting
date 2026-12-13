import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useGetCurrentSession, customFetch } from '@workspace/api-client-react';
import { useTranslation, formatCurrency, cn } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Plus, RefreshCw, Eye, Download, CheckCircle2, Banknote } from 'lucide-react';

export function PayrollRunsPage() {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId =
    session?.preferences?.currentOrganizationId ||
    session?.organizations?.[0]?.organization.id ||
    '';

  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: runs = [], isLoading, refetch } = useQuery<any[]>({
    queryKey: ['payroll-runs', orgId],
    enabled: !!orgId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/payroll/runs`),
  });

  const { data: runDetail, refetch: refetchDetail } = useQuery<any>({
    queryKey: ['payroll-run-detail', orgId, selectedRunId],
    enabled: !!orgId && !!selectedRunId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/payroll/runs/${selectedRunId}`),
  });

  const handleGenerate = async () => {
    const now = new Date();
    const ok = await showAlert.confirm(
      t(`Generate Payroll for ${now.toLocaleString('en-US', { month: 'long', year: 'numeric' })}?`, 'إنشاء مسير الرواتب لهذا الشهر؟'),
      t('Calculates Gross, Saudi GOSI (Employee & Employer), and Net Salary for all active employees.', 'سيتم احتساب الرواتب والتأمينات الاجتماعية تلقائياً لجميع الموظفين النشطين.'),
      t('Generate Payroll', 'إنشاء المسير'),
      t('Cancel', 'إلغاء')
    );
    if (!ok) return;
    setBusy(true);
    try {
      const res: any = await customFetch(`/api/organizations/${orgId}/payroll/runs`, {
        method: 'POST',
        body: JSON.stringify({ periodMonth: now.getMonth() + 1, periodYear: now.getFullYear() }),
      });
      await refetch();
      if (res?.id) setSelectedRunId(res.id);
      showAlert.success(t('Payroll Run Generated!', 'تم إنشاء مسير الرواتب!'), t(`${res?.runNumber} is ready for review & WPS export.`, `مسير ${res?.runNumber} جاهز للمراجعة والتصدير.`));
    } catch (err) {
      showAlert.error(t('Failed', 'فشل'), getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePost = async (run: any) => {
    setSelectedRunId(null);
    const ok = await showAlert.confirm(
      t(`Post ${run.runNumber} to Accounting & Mark Paid?`, `ترحيل ${run.runNumber} للمحاسبة؟`),
      t('Creates balanced Journal Entry (Dr Salaries & GOSI Expense / Cr Salaries Payable & GOSI Payable).', 'سيتم إنشاء قيد محاسبي متوازن وتحديث الحالة إلى مدفوع.'),
      t('Post & Mark Paid', 'ترحيل ودفع'),
      t('Cancel', 'إلغاء')
    );
    if (!ok) return;
    setBusy(true);
    try {
      await customFetch(`/api/organizations/${orgId}/payroll/runs/${run.id}/post`, { method: 'POST' });
      await refetch();
      await refetchDetail();
      showAlert.success(t('Payroll Posted!', 'تم ترحيل الرواتب!'), t('Balanced journal entry created in General Ledger.', 'تم تسجيل القيد المحاسبي بنجاح.'));
    } catch (err) {
      showAlert.error(t('Posting Failed', 'فشل الترحيل'), getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleExportWps = (run: any) => {
    const items = run?.items || [];
    if (!items.length) return;
    const headers = ['Employee Code', 'Employee Name', 'National ID / Iqama', 'Nationality', 'IBAN', 'Basic', 'Housing', 'Transport', 'Gross', 'GOSI Employee', 'GOSI Employer', 'Net Salary (SAR)'];
    const rows = items.map((it: any) => [
      `"${it.employeeCode}"`,
      `"${String(it.employeeName || '').replace(/"/g, '""')}"`,
      it.iqamaOrNationalId ? `"=""${it.iqamaOrNationalId}"""` : '""',
      `"${it.nationality}"`,
      it.iban ? `"=""${it.iban}"""` : '""',
      `"${Number(it.basicSalary).toFixed(2)}"`,
      `"${Number(it.housingAllowance).toFixed(2)}"`,
      `"${Number(it.transportAllowance).toFixed(2)}"`,
      `"${Number(it.grossSalary).toFixed(2)}"`,
      `"${Number(it.gosiEmployee).toFixed(2)}"`,
      `"${Number(it.gosiEmployer).toFixed(2)}"`,
      `"${Number(it.netSalary).toFixed(2)}"`,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r: string[]) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WPS_${run.runNumber}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 fade-up pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
          {t('Payroll Runs (GOSI & WPS)', 'مسيرات الرواتب والتأمينات')}
        </h1>
        <div className="flex flex-nowrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="h-9 w-9 sm:w-auto px-0 sm:px-3 rounded-xl shrink-0 cursor-pointer">
            <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
          </Button>
          <Button onClick={handleGenerate} disabled={busy} className="h-9 flex-1 sm:flex-none px-3.5 rounded-xl bg-[#027C45] hover:bg-[#026437] text-white text-xs font-bold gap-1.5 whitespace-nowrap cursor-pointer">
            <Plus className="w-4 h-4 shrink-0" /> {t('Generate Monthly Payroll', 'إنشاء مسير شهري')}
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4 shadow-xs">
        <div className="-mx-3.5 px-3.5 sm:mx-0 sm:px-0 overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground uppercase whitespace-nowrap">
                <th className="py-3 px-3 text-start">{t('Run #', 'رقم المسير')}</th>
                <th className="py-3 px-3 text-center">{t('Employees', 'الموظفون')}</th>
                <th className="py-3 px-3 text-end">{t('Gross', 'الإجمالي')}</th>
                <th className="py-3 px-3 text-end">{t('GOSI (Emp + Er)', 'التأمينات')}</th>
                <th className="py-3 px-3 text-end">{t('Net Payable', 'الصافي')}</th>
                <th className="py-3 px-3 text-center">{t('Status', 'الحالة')}</th>
                <th className="py-3 px-3 text-end">{t('Actions', 'الإجراءات')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {runs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-muted-foreground">
                    {t('No payroll runs yet. Add employees first, then click "Generate Monthly Payroll".', 'لا توجد مسيرات رواتب بعد.')}
                  </td>
                </tr>
              ) : (
                runs.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/30 whitespace-nowrap">
                    <td className="py-3 px-3 font-mono font-bold text-[#027C45]">{r.runNumber}</td>
                    <td className="py-3 px-3 text-center font-bold">{r.employeeCount}</td>
                    <td className="py-3 px-3 text-end tabular-nums">{formatCurrency(Number(r.totalGross), 'SAR', isRtl ? 'ar-SA' : 'en-US')}</td>
                    <td className="py-3 px-3 text-end text-amber-700 tabular-nums">
                      {formatCurrency(Number(r.totalGosiEmployee) + Number(r.totalGosiEmployer), 'SAR', isRtl ? 'ar-SA' : 'en-US')}
                    </td>
                    <td className="py-3 px-3 text-end font-black text-[#027C45] tabular-nums">
                      {formatCurrency(Number(r.totalNet), 'SAR', isRtl ? 'ar-SA' : 'en-US')}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className={cn('px-2.5 py-0.5 rounded-full text-[11px] font-bold border', r.status === 'PAID' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-700 border-slate-200')}>
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button variant="ghost" size="sm" onClick={() => setSelectedRunId(r.id)} className="h-8 w-8 p-0 cursor-pointer">
                          <Eye className="w-4 h-4" />
                        </Button>
                        {r.status !== 'PAID' && (
                          <Button variant="outline" size="sm" onClick={() => handlePost(r)} className="h-8 px-2.5 text-xs font-semibold text-[#027C45] border-[#027C45]/30 gap-1 cursor-pointer">
                            <CheckCircle2 className="w-3.5 h-3.5" /> {t('Post', 'ترحيل')}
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

      {/* Payroll Run Detail & WPS Export Dialog */}
      <Dialog open={!!selectedRunId} onOpenChange={(o) => !o && setSelectedRunId(null)}>
        <DialogContent className="w-[calc(100vw-1.5rem)] sm:w-full max-w-3xl max-h-[88vh] overflow-y-auto overflow-x-hidden p-4 sm:p-6 rounded-2xl">
          {runDetail && (
            <div className="space-y-4 min-w-0 w-full">
              <DialogHeader className="text-start pe-7">
                <DialogTitle className="flex items-center gap-2 text-sm sm:text-lg min-w-0">
                  <Banknote className="w-5 h-5 text-[#027C45] shrink-0" />
                  <span className="truncate">{runDetail.runNumber} ({runDetail.status})</span>
                </DialogTitle>
              </DialogHeader>
              <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => handleExportWps(runDetail)} className="h-9.5 sm:h-9 w-full sm:w-auto rounded-xl text-xs font-semibold gap-1.5 justify-center cursor-pointer">
                  <Download className="w-3.5 h-3.5 shrink-0" /> {t('Download WPS CSV', 'تحميل ملف WPS')}
                </Button>
                {runDetail.status !== 'PAID' && (
                  <Button size="sm" onClick={() => handlePost(runDetail)} className="h-9.5 sm:h-9 w-full sm:w-auto rounded-xl text-xs gap-1.5 bg-[#027C45] hover:bg-[#026437] text-white font-bold justify-center cursor-pointer">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> {t('Post to Accounting & Mark Paid', 'ترحيل للمحاسبة')}
                  </Button>
                )}
              </div>

              {/* Mobile Stacked Breakdown Cards — Full Screen Visibility */}
              <div className="space-y-2.5 sm:hidden">
                {(runDetail.items || []).map((it: any) => (
                  <div key={it.id} className="rounded-xl border border-border bg-muted/20 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-1.5">
                      <span className="text-xs font-bold text-foreground truncate">{it.employeeName}</span>
                      <span className="text-[11px] font-mono text-muted-foreground shrink-0">{it.employeeCode}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] text-muted-foreground">{t('Gross', 'الإجمالي')}</span>
                        <span className="font-semibold tabular-nums">SAR {Number(it.grossSalary).toFixed(2)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] text-muted-foreground">{t('GOSI Emp', 'الموظف')}</span>
                        <span className="font-semibold text-rose-600 tabular-nums">-SAR {Number(it.gosiEmployee).toFixed(2)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] text-muted-foreground">{t('GOSI Er', 'الشركة')}</span>
                        <span className="font-semibold text-amber-700 tabular-nums">SAR {Number(it.gosiEmployer).toFixed(2)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-bold">{t('Net Pay', 'الصافي')}</span>
                        <span className="font-black text-[#027C45] tabular-nums">SAR {Number(it.netSalary).toFixed(2)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table — Unchanged */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground uppercase whitespace-nowrap">
                      <th className="py-2 px-2 text-start">{t('Employee', 'الموظف')}</th>
                      <th className="py-2 px-2 text-end">{t('Gross', 'الإجمالي')}</th>
                      <th className="py-2 px-2 text-end">{t('GOSI Emp', 'حصة الموظف')}</th>
                      <th className="py-2 px-2 text-end">{t('GOSI Er', 'حصة الشركة')}</th>
                      <th className="py-2 px-2 text-end">{t('Net Pay', 'الصافي')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {(runDetail.items || []).map((it: any) => (
                      <tr key={it.id} className="whitespace-nowrap">
                        <td className="py-2 px-2 font-semibold">{it.employeeName} <span className="text-muted-foreground font-mono">({it.employeeCode})</span></td>
                        <td className="py-2 px-2 text-end tabular-nums">SAR {Number(it.grossSalary).toFixed(2)}</td>
                        <td className="py-2 px-2 text-end text-rose-600 tabular-nums">-SAR {Number(it.gosiEmployee).toFixed(2)}</td>
                        <td className="py-2 px-2 text-end text-amber-700 tabular-nums">SAR {Number(it.gosiEmployer).toFixed(2)}</td>
                        <td className="py-2 px-2 text-end font-black text-[#027C45] tabular-nums">SAR {Number(it.netSalary).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
