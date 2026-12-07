import { useState, useEffect } from 'react';
import { useTranslation, Button } from '@/lib/utils';
import { getErrorMessage } from '@/lib/form-errors';
import { 
  useGetCurrentSession, 
  useListAccounts,
  getListAccountsQueryKey,
  useCreateJournalEntry
} from '@workspace/api-client-react';
import { X, Plus, Trash2, FileSpreadsheet, Calculator, CheckCircle2, AlertCircle, ShieldCheck } from 'lucide-react';
import { showAlert } from '@/lib/alerts';
import {journalBalance,openingBalanceWarnings} from '@workspace/platform-core';
import {JournalPartyPicker} from './journal-party-picker';
import {useJournalPeriod} from '@/hooks/use-journal-period';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';

interface JournalEntryCreateSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

interface LineRow {
  accountId: string;
  description: string;
  debit: string | number;
  credit: string | number;
  partyId?: string;
}

export function JournalEntryCreateSheet({ open, onOpenChange, onSuccess }: JournalEntryCreateSheetProps) {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';
  const member=session?.organizations?.find(item=>item.organization.id===orgId);
  const branch=!['owner','admin'].includes(member?.role||'')&&member?.branchId?member.branchId:session?.preferences?.currentBranchId||'';

  const { data: accountsData } = useListAccounts(orgId, {} as any, { 
    query: { enabled: !!orgId && open, queryKey: getListAccountsQueryKey(orgId, {} as any) } 
  });
  const accounts = accountsData?.items || [];

  const createMutation = useCreateJournalEntry({request:{headers:branch?{'X-Branch-Id':branch}:{}}});

  const [description, setDescription] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [entryDate, setIssueDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [lines, setLines] = useState<LineRow[]>([
    { accountId: '', description: '', debit: 0, credit: 0 },
    { accountId: '', description: '', debit: 0, credit: 0 }
  ]);
  const [errorMsg, setErrorMsg] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const period=useJournalPeriod(orgId,branch,entryDate,entryDate,open);
  const [confirmedWarning,setConfirmedWarning]=useState('');
  const [openingEntry,setOpeningEntry]=useState(false);
  const warnings=openingBalanceWarnings(lines,accounts,openingEntry);
  const warningKey=JSON.stringify({lines,warnings,entryDate});
  const partyMissing=lines.some(line=>['10300','20100'].includes(accounts.find(a=>a.id===line.accountId)?.code||'')&&!line.partyId);

  useEffect(() => {
    if (accounts.length >= 2 && (!lines[0].accountId || !lines[1].accountId)) {
      const cashAcc = accounts.find(a => a.code === '10100') || accounts[0];
      const capitalAcc = accounts.find(a => a.code === '30100') || accounts[1];
      setLines([
        { accountId: cashAcc.id, description: '', debit: 0, credit: 0 },
        { accountId: capitalAcc.id, description: '', debit: 0, credit: 0 }
      ]);
    }
  }, [accounts]);

  if (!open) return null;

  // Preset Sample Data Fillers
  const fillCapitalSample = () => {
    const cashAcc = accounts.find(a => a.code === '10100') || accounts[0];
    const capitalAcc = accounts.find(a => a.code === '30100') || accounts[1];
    setDescription('إيداع رأس مال الشركة الابتدائي بالحساب البنكي');
    setDescriptionAr('Initial Company Capital Deposit in Bank Account');
    setReferenceNumber('CAP-2026-001');
    setLines([
      { accountId: cashAcc?.id || '', description: 'إيداع نقدي بالحساب الرئيسي', debit: 50000, credit: 0 },
      { accountId: capitalAcc?.id || '', description: 'حساب رأس المال المساهم', debit: 0, credit: 50000 }
    ]);
    setErrors({});
  };

  const fillRentSample = () => {
    const rentAcc = accounts.find(a => a.code === '50200') || accounts.find(a => a.type === 'EXPENSE') || accounts[0];
    const vatAcc = accounts.find(a => a.code === '10400') || accounts[0];
    const cashAcc = accounts.find(a => a.code === '10100') || accounts[0];
    
    setDescription('سداد إيجار المكتب الرئيسي وتطبيق ضريبة القيمة المضافة');
    setDescriptionAr('Payment of Head Office Rent with 15% VAT');
    setReferenceNumber('RENT-SEP-2026');
    setLines([
      { accountId: rentAcc?.id || '', description: 'مصروف إيجار المكتب الرئيسي', debit: 10000, credit: 0 },
      { accountId: vatAcc?.id || '', description: 'ضريبة مدخلات قابلة للاسترداد (15%)', debit: 1500, credit: 0 },
      { accountId: cashAcc?.id || '', description: 'سداد نقدي من الصندوق', debit: 0, credit: 11500 }
    ]);
    setErrors({});
  };

  const handleAddLine = () => {
    const defaultAcc = accounts.length > 0 ? accounts[0].id : '';
    setLines([...lines, { accountId: defaultAcc, description: '', debit: 0, credit: 0 }]);
  };

  const handleRemoveLine = (index: number) => {
    if (lines.length <= 2) return;
    setLines(lines.filter((_, i) => i !== index));
  };

  // Live total debit & credit calculations
  const balance=journalBalance(lines);
  const totalDebit=balance.debit,totalCredit=balance.credit,diff=balance.difference;
  const isBalanced=balance.balanced;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};
    if(partyMissing)newErrors.party='Select a Customer for AR (10300) and a Supplier for AP (20100).';
    if(!period.data?.allowed||period.isError)newErrors.period=getErrorMessage(period.error,'Define an open accounting period covering this date before posting.');
    if(warnings.length&&confirmedWarning!==warningKey)newErrors.warning='Confirm the opening balance warning before posting.';

    if (!description.trim()) {
      newErrors.description = isRtl ? 'الرجاء إدخال البيان الرئيسي للقيد' : 'Main description is required';
    }

    if (!entryDate) {
      newErrors.entryDate = isRtl ? 'تاريخ القيد مطلوب' : 'Entry date is required';
    }

    if (lines.length < 2) {
      newErrors.lines = isRtl ? 'يجب أن يحتوي القيد على سطرين محاسبيين على الأقل' : 'At least 2 account lines required';
    }

    const invalidLine = lines.find((l) => !l.accountId);
    if (invalidLine) {
      newErrors.lines = isRtl ? 'الرجاء اختيار الحساب المحاسبي لجميع البنود' : 'Please select an account for all lines';
    }

    if (!isBalanced) {
      newErrors.balance = isRtl ? `القيد غير متوازن! الفارق بين المدين والدائن (${diff} ر.س)` : `Unbalanced entry! Out of balance by SAR ${diff}`;
    }
    if(balance.debit==='0.00')newErrors.balance='Total debits must be greater than zero.';
    if(lines.some(line=>(Number(line.debit)>0)===(Number(line.credit)>0)))newErrors.lines='Each line must contain exactly one positive debit or credit amount.';

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    try {
      // Period state may have changed since the date was selected; the database
      // also verifies it atomically when the voucher transitions to Posted.
      const check=await period.refetch();if(!check.data?.allowed||check.error)throw check.error||new Error('Posting period could not be verified.');
      const result=await createMutation.mutateAsync({
        organizationId: orgId,
        data: {
          description: description.trim(),
          descriptionAr: descriptionAr.trim() || undefined,
          referenceNumber: referenceNumber.trim() || undefined,
          entryDate: entryDate ? new Date(entryDate).toISOString() : undefined,
          postingDate: entryDate ? new Date(entryDate).toISOString() : undefined,
          lines: lines.map((l) => ({
            accountId: l.accountId,
            partyId: l.partyId || null,
            statementCurrency: 'SAR',
            description: l.description.trim() || undefined,
            debit: String(l.debit || 0),
            credit: String(l.credit || 0),
          }))
        }
      });

      if(result.status==='POSTED')showAlert.toast(
        isRtl ? 'تم ترحيل القيد المحاسبي بنجاح!' : 'Journal Voucher Posted Successfully!',
        'success'
      );
      if(result.status==='DRAFT')showAlert.toast('Voucher saved as Draft. Approval is required before posting.','info');
      onSuccess();
    } catch (err: any) {
      console.error(err);
      setErrors({ submit: getErrorMessage(err, (isRtl ? 'فشل حفظ القيد المحاسبي' : 'Failed to save journal entry')) });
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={isRtl ? 'left' : 'right'} className="w-full sm:max-w-3xl md:max-w-4xl lg:max-w-5xl p-0 flex flex-col bg-background">
        <SheetHeader className="p-6 border-b border-border bg-card/50">
          <SheetTitle className="text-xl font-bold flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            {isRtl ? 'إعداد قيد محاسبي يدوي مزدوج (Journal Voucher)' : 'Create Manual Journal Voucher'}
          </SheetTitle>
          <SheetDescription>
            {isRtl ? 'تطبيق قاعدة القيد المزدوج: مجموع المدين يساوي مجموع الدائن' : 'Double-Entry Rule: Total Debits = Total Credits'}
          </SheetDescription>
        </SheetHeader>

        {/* Content Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={openingEntry} onChange={e=>{setOpeningEntry(e.target.checked);setConfirmedWarning('');}}/>Opening balance entry (normal balance warnings also apply automatically with 30300 Opening Balance Equity)</label>
          {period.isPending ? <p role="status" className="text-sm">Checking posting period...</p> : period.isError && <div role="alert" className="text-sm text-destructive">{getErrorMessage(period.error,'Posting period could not be verified.')} <a href="/accounting/periods" className="underline">Define or review accounting periods</a> <button type="button" onClick={()=>void period.refetch()}>Retry</button></div>}
          {warnings.length>0&&<div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm space-y-2" role="alert">{warnings.map(warning=><p key={warning}>{warning}</p>)}<label className="flex items-center gap-2"><input type="checkbox" checked={confirmedWarning===warningKey} onChange={e=>setConfirmedWarning(e.target.checked?warningKey:'')}/>I reviewed and confirm this opening balance.</label></div>}
          {partyMissing&&<p className="text-sm text-destructive">AR/AP control account lines need a Customer/Supplier to keep party statements synchronized.</p>}

          {Object.keys(errors).length > 0 && (
            <div className="p-3 bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 rounded-xl text-xs font-semibold space-y-1">
              <div className="font-bold">⚠️ {isRtl ? 'يرجى تصحيح الأخطاء التالية:' : 'Please fix highlighted errors:'}</div>
              <ul className="list-disc list-inside font-normal">
                {Object.values(errors).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Description & Date */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {isRtl ? 'البيان الرئيسي للقيد (Voucher Description)' : 'Voucher Description'} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => { setDescription(e.target.value); if (errors.description) setErrors(prev => ({ ...prev, description: '' })); }}
                placeholder={isRtl ? 'مثال: إثبات إيداع رأس المال / تسوية إيجار المكتب' : 'e.g. Monthly Office Rent Adjustment'}
                className={`w-full py-2 px-3 text-sm bg-slate-50 dark:bg-slate-800 border ${errors.description ? 'border-red-500 bg-red-500/5' : 'border-slate-200 dark:border-slate-700'} rounded-xl text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500/20`}
              />
              {errors.description && <p className="text-[11px] font-medium text-red-500 mt-1">{errors.description}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {isRtl ? 'تاريخ القيد (Entry Date)' : 'Entry Date'} <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => { setIssueDate(e.target.value); if (errors.entryDate) setErrors(prev => ({ ...prev, entryDate: '' })); }}
                className={`w-full py-2 px-3 text-sm bg-slate-50 dark:bg-slate-800 border ${errors.entryDate ? 'border-red-500 bg-red-500/5' : 'border-slate-200 dark:border-slate-700'} rounded-xl text-slate-900 dark:text-slate-100`}
              />
              {errors.entryDate && <p className="text-[11px] font-medium text-red-500 mt-1">{errors.entryDate}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {isRtl ? 'الرقم المرجعي (Reference #)' : 'Reference #'}
              </label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder={isRtl ? 'مثال: REF-9901' : 'e.g. REF-9901'}
                className="w-full py-2 px-3 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 font-mono"
              />
            </div>
          </div>

          {/* Entry Lines Header */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Calculator className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                {isRtl ? 'أطراف القيد (الجانب المدين والجانب الدائن)' : 'Journal Lines (Debits & Credits)'} <span className="text-red-500">*</span>
              </h3>
              <Button
                type="button"
                variant="secondary"
                onClick={handleAddLine}
                className="text-xs gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                {isRtl ? 'إضافة سطر حساب' : 'Add Account Line'}
              </Button>
            </div>

            {errors.lines && <p className="text-xs font-semibold text-red-500">{errors.lines}</p>}

            {/* Lines Table */}
            <div className="space-y-3">
              {lines.map((line, idx) => (
                <div 
                  key={idx} 
                  className={`p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border ${!line.accountId ? 'border-red-500 bg-red-500/5' : 'border-slate-200 dark:border-slate-700'} space-y-2.5`}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        {isRtl ? 'الحساب المحاسبي' : 'Account'} <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={line.accountId}
                        onChange={(e) => {
                          const copy = [...lines];
                          copy[idx].accountId = e.target.value;
                          copy[idx].partyId = '';
                          setLines(copy);
                        }}
                        className={`w-full py-2 px-2.5 text-xs bg-white dark:bg-slate-900 border ${!line.accountId ? 'border-red-500 bg-red-500/5' : 'border-slate-200 dark:border-slate-700'} rounded-lg text-slate-900 dark:text-slate-100 font-semibold`}
                      >
                        <option value="">{isRtl ? '-- اختر الحساب --' : '-- Select Account --'}</option>
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            [{a.code}] {a.nameArabic} - {a.nameEnglish} ({a.type})
                          </option>
                        ))}
                      </select>
                      {['10300','20100'].includes(accounts.find(a=>a.id===line.accountId)?.code||'')&&<div className="mt-2"><JournalPartyPicker org={orgId} branch={branch} role={accounts.find(a=>a.id===line.accountId)?.code==='10300'?'customer':'supplier'} value={line.partyId||''} onChange={id=>setLines(current=>current.map((row,i)=>i===idx?{...row,partyId:id}:row))}/></div>}
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mb-1">
                        {isRtl ? 'مدين (Debit)' : 'Debit'}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={line.debit || ''}
                        onChange={(e) => {
                          const copy = [...lines];
                          const val = e.target.value || '0';
                          copy[idx].debit = val;
                          if (Number(val) > 0) copy[idx].credit = 0;
                          setLines(copy);
                        }}
                        className="w-full py-2 px-2.5 text-xs font-mono font-extrabold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-emerald-600 dark:text-emerald-400 focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 mb-1">
                        {isRtl ? 'دائن (Credit)' : 'Credit'}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={line.credit || ''}
                        onChange={(e) => {
                          const copy = [...lines];
                          const val = e.target.value || '0';
                          copy[idx].credit = val;
                          if (Number(val) > 0) copy[idx].debit = 0;
                          setLines(copy);
                        }}
                        className="w-full py-2 px-2.5 text-xs font-mono font-extrabold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-indigo-600 dark:text-indigo-400 focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div className="sm:col-span-1 text-center pt-4 sm:pt-0">
                      <button
                        type="button"
                        onClick={() => handleRemoveLine(idx)}
                        disabled={lines.length <= 2}
                        className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-30 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Balance Status Box */}
          <div className={`p-4 rounded-xl border space-y-2 text-sm transition-colors ${
            isBalanced 
              ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800' 
              : 'bg-red-500/10 dark:bg-red-950/30 border-red-500/30'
          }`}>
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                {isBalanced ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-red-500" />
                )}
                {isBalanced 
                  ? (isRtl ? 'القيد متوازن 100% وجاهز للترحيل' : 'Journal entry is 100% balanced')
                  : (isRtl ? `غير متوازن! الفارق: SAR ${diff}` : `Out of balance by SAR ${diff}`)}
              </span>
              <span className={`font-mono text-xs font-bold ${isBalanced ? 'text-emerald-600' : 'text-red-500'}`}>
                Diff: {diff} SAR
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-700">
              <div>
                <span className="text-xs text-slate-500 block mb-0.5">{isRtl ? 'إجمالي المدين (Total Debits)' : 'Total Debits'}</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-lg">{totalDebit} SAR</span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block mb-0.5">{isRtl ? 'إجمالي الدائن (Total Credits)' : 'Total Credits'}</span>
                <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 text-lg">{totalCredit} SAR</span>
              </div>
            </div>
          </div>

          {/* Footer Submit Actions */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={() => onOpenChange(false)}
            >
              {isRtl ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button
              type="submit"
              disabled={createMutation.isPending || !isBalanced || partyMissing || !period.data?.allowed || period.isError || period.isFetching || (warnings.length>0&&confirmedWarning!==warningKey)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white min-w-36 font-semibold disabled:opacity-50"
            >
              {createMutation.isPending ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                isRtl ? 'ترحيل سند القيد' : 'Post Journal Voucher'
              )}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
