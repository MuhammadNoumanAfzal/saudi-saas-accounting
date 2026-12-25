import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation, Button } from '@/lib/utils';
import { getErrorMessage } from '@/lib/form-errors';
import { showAlert } from '@/lib/alerts';
import { PendingFilesPicker, uploadPendingFiles } from '@/components/shared/document-attachments';
import { 
  useGetCurrentSession, 
  useGetSuppliers,
  getGetSuppliersQueryKey,
  useCreateExpense,
  customFetch
} from '@workspace/api-client-react';
import { 
  CreditCard, Calendar, FileText, AlertCircle, AlertTriangle, 
  Building2, DollarSign, Loader2, Receipt, CheckCircle2 
} from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { ResponsiveDatePicker } from '@/components/ui/responsive-date-picker';

interface ExpenseCreateSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  expenseId?: string;
  initialExpense?: any;
}

export function ExpenseCreateSheet({ open, onOpenChange, onSuccess, expenseId, initialExpense }: ExpenseCreateSheetProps) {
  const { t, isRtl } = useTranslation();
  const { data: session } = useGetCurrentSession();
  const orgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';

  const supplierParams = { pageSize: 100, status: 'active' as const };
  const { data: suppliersData, isFetching: suppliersFetching, isError: suppliersFailed } = useGetSuppliers(orgId, supplierParams as any, { 
    query: { enabled: !!orgId && open, queryKey: getGetSuppliersQueryKey(orgId, supplierParams as any), staleTime: 0, refetchOnMount: 'always' } 
  });
  const suppliers = !suppliersFetching && !suppliersFailed ? suppliersData?.items.filter(supplier => supplier.status === 'active') || [] : [];

  const { data: accountsData } = useQuery<any>({
    queryKey: ['accounting-accounts', orgId],
    enabled: !!orgId && open,
    queryFn: () => customFetch(`/api/organizations/${orgId}/accounting/accounts`),
  });
  const allActiveAccounts: any[] = (Array.isArray(accountsData) ? accountsData : accountsData?.items || accountsData?.data || []).filter(
    (a: any) => a.status === 'ACTIVE'
  );
  const expenseAccounts = allActiveAccounts.filter((a: any) => ['EXPENSE', 'ASSET'].includes(String(a.type || '').toUpperCase()));
  const paymentAccounts = allActiveAccounts.filter((a: any) => String(a.type || '').toUpperCase() === 'ASSET');

  const createMutation = useCreateExpense();
  const [expenseAttempt, setExpenseAttempt] = useState<{ payload: string; key: string } | null>(null);

  const [category, setCategory] = useState('OFFICE_SUPPLIES');
  const [expenseAccountId, setExpenseAccountId] = useState('');
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [description, setDescription] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [amount, setAmount] = useState('');
  const [hasVat, setHasVat] = useState(true);
  const [taxAmount, setTaxAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('BANK_TRANSFER');
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      if (initialExpense) {
        setCategory(initialExpense.category || 'OFFICE_SUPPLIES');
        setExpenseAccountId(initialExpense.expenseAccountId || '');
        setPaymentAccountId(initialExpense.paymentAccountId || '');
        setDescription(initialExpense.description || initialExpense.payeeName || '');
        setSupplierId(initialExpense.supplierId || '');
        setAmount(initialExpense.amount ? String(initialExpense.amount) : '');
        setHasVat(initialExpense.taxAmount !== undefined ? Number(initialExpense.taxAmount) > 0 : true);
        setTaxAmount(initialExpense.taxAmount ? String(initialExpense.taxAmount) : '');
        setPaymentMethod(initialExpense.paymentMethod || 'BANK_TRANSFER');
        setExpenseDate(initialExpense.expenseDate || new Date().toISOString().split('T')[0]);
        setReferenceNumber(initialExpense.referenceNumber || '');
        setNotes(initialExpense.notes || '');
      } else {
        setCategory('OFFICE_SUPPLIES');
        setExpenseAccountId('');
        setPaymentAccountId('');
        setDescription('');
        setSupplierId('');
        setAmount('');
        setHasVat(true);
        setTaxAmount('');
        setPaymentMethod('BANK_TRANSFER');
        setExpenseDate(new Date().toISOString().split('T')[0]);
        setReferenceNumber('');
        setNotes('');
      }
      setErrors({});
      setExpenseAttempt(null);
    }
  }, [open, initialExpense]);

  // Auto calculate VAT if hasVat is checked
  useEffect(() => {
    if (amount && !isNaN(Number(amount))) {
      const parsedAmount = Number(amount);
      if (hasVat) {
        // Standard 15% tax
        const calculatedTax = (parsedAmount * 0.15).toFixed(2);
        setTaxAmount(calculatedTax);
      } else {
        setTaxAmount('0.00');
      }
    } else {
      setTaxAmount('');
    }
  }, [amount, hasVat]);

  const validateField = (field: string, val: string) => {
    const nextErrors = { ...errors };

    if (field === 'description') {
      if (!val.trim()) {
        nextErrors.description = t('Expense description is required', 'بيان المصروف مطلوب');
      } else if (val.trim().length < 3) {
        nextErrors.description = t('Description must be at least 3 characters', 'يجب أن يكون البيان 3 أحرف على الأقل');
      } else {
        delete nextErrors.description;
      }
    }

    if (field === 'amount') {
      const num = Number(val);
      if (!val.trim()) {
        nextErrors.amount = t('Amount is required', 'المبلغ مطلوب');
      } else if (isNaN(num) || num <= 0) {
        nextErrors.amount = t('Enter a valid positive amount', 'يرجى إدخال مبلغ صحيح أكبر من الصفر');
      } else {
        delete nextErrors.amount;
      }
    }

    setErrors(nextErrors);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};

    if (!description.trim()) {
      newErrors.description = t('Expense description is required', 'بيان المصروف مطلوب');
    }
    if (!amount.trim() || isNaN(Number(amount)) || Number(amount) <= 0) {
      newErrors.amount = t('Enter a valid positive amount', 'يرجى إدخال مبلغ صحيح أكبر من الصفر');
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      const container = document.getElementById('expense-form-container');
      if (container) container.scrollTop = 0;
      return;
    }

    try {
      setIsSubmitting(true);
      const gross = Number(amount);
      const tax = hasVat ? Number(taxAmount || (gross * 0.15).toFixed(2)) : 0;
      const total = gross + tax;

      const payload = {
        category,
        expenseAccountId: expenseAccountId || null,
        paymentAccountId: paymentAccountId || null,
        description: description.trim(),
        payeeName: description.trim(),
        supplierId: supplierId || null,
        amount: String(total.toFixed(2)),
        taxAmount: String(tax.toFixed(2)),
        totalAmount: String(total.toFixed(2)),
        paymentMethod,
        expenseDate,
        referenceNumber: referenceNumber.trim() || null,
        notes: notes.trim() || null,
        status: 'PAID' as const,
      };

      if (isEdit) {
        await customFetch(`/api/organizations/${orgId}/expenses/${expenseId || initialExpense?.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const savedId = expenseId || initialExpense?.id;
        if (savedId && pendingFiles.length > 0) {
          await uploadPendingFiles(orgId, 'EXPENSE', savedId, pendingFiles);
          setPendingFiles([]);
        }
        showAlert.toast(
          isRtl ? 'تم تحديث المصروف بنجاح!' : 'Expense Updated Successfully!',
          'success'
        );
      } else {
        const fingerprint = JSON.stringify(payload);
        const key = expenseAttempt?.payload === fingerprint ? expenseAttempt.key : crypto.randomUUID();
        setExpenseAttempt({ payload: fingerprint, key });
        const requestPayload = { ...payload, idempotencyKey: key };
        const created: any = await createMutation.mutateAsync({ organizationId: orgId, data: requestPayload });
        if (created?.id && pendingFiles.length > 0) {
          await uploadPendingFiles(orgId, 'EXPENSE', created.id, pendingFiles);
          setPendingFiles([]);
        }
        setExpenseAttempt(null);
        showAlert.toast(
          isRtl ? 'تم تسجيل المصروف بنجاح!' : 'Expense Recorded Successfully!',
          'success'
        );
      }

      onSuccess();
    } catch (err: any) {
      console.error(err);
      setErrors({ submit: getErrorMessage(err, (isRtl ? 'فشل حفظ المصروف' : 'Failed to save expense')) });
      const container = document.getElementById('expense-form-container');
      if (container) container.scrollTop = 0;
    } finally {
      setIsSubmitting(false);
    }
  };

  const isEdit = Boolean(expenseId || initialExpense?.id);
  const grossNum = Number(amount) || 0;
  const taxNum = Number(taxAmount) || 0;
  const grandTotal = grossNum + taxNum;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {/* Wide modal container to avoid vertical scrolling */}
      <SheetContent side={isRtl ? 'left' : 'right'} className="w-full sm:max-w-2xl md:max-w-3xl lg:max-w-4xl p-0 flex flex-col bg-background">
        
        {/* Clean Header with Icon Badge */}
        <SheetHeader className="p-4 px-6 border-b border-border bg-card/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20 shadow-xs">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <SheetTitle className="text-lg font-bold tracking-tight text-foreground">
                {isEdit ? (isRtl ? 'تعديل المصروف التشغيلي' : 'Edit Operational Expense') : (isRtl ? 'تسجيل مصروف تشغيلي جديد' : 'New Operational Expense')}
              </SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                {isRtl 
                  ? 'تسجيل نفقات العمل والمصروفات التشغيلية مع احتساب ضريبة المدخلات 15%.' 
                  : 'Record operational business expense with claimable input VAT calculations.'}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        {/* Scrollable Form Body with Organized 2-Column Grid */}
        <div id="expense-form-container" className="flex-1 overflow-y-auto p-5 md:p-6 space-y-4">
          <form id="expense-form" onSubmit={handleSubmit} className="space-y-4">
            
            {/* Submit-level Error Alert */}
            {errors.submit && (
              <div className="p-3 bg-destructive/10 text-destructive rounded-lg text-xs font-semibold border border-destructive/20 flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{errors.submit}</span>
              </div>
            )}

            {/* Validation Alert */}
            {Object.keys(errors).length > 0 && !errors.submit && (
              <div className="p-3 bg-destructive/10 text-destructive rounded-lg text-xs font-semibold border border-destructive/20 flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0" />
                <span>{t('Please correct highlighted fields below.', 'يرجى تصحيح الحقول المحددة أدناه.')}</span>
              </div>
            )}

            {/* Section 1: Classification & Description */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-xs space-y-3.5">
              <span className="text-xs font-bold text-foreground uppercase tracking-wide flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-primary" />
                <span>{t('Expense Classification', 'تصنيف وبيان المصروف')}</span>
              </span>

              <div className="grid sm:grid-cols-2 gap-3.5">
                {/* Category */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>{t('Category', 'التصنيف')} <span className="text-destructive">*</span></span>
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 cursor-pointer"
                  >
                    <option value="OFFICE_SUPPLIES">{isRtl ? 'مستلزمات مكتبية وأدوات' : 'Office Supplies & Materials'}</option>
                    <option value="RENT">{isRtl ? 'إيجار مقرات ومستودعات' : 'Office & Warehouse Rent'}</option>
                    <option value="UTILITIES">{isRtl ? 'مرافق وخدمات (كهرباء، مياه، إنترنت)' : 'Utilities (Electricity, Water, Telecom)'}</option>
                    <option value="SALARIES">{isRtl ? 'رواتب وأجور ومستحقات' : 'Salaries, Wages & Benefits'}</option>
                    <option value="TRAVEL">{isRtl ? 'سفر وانتقالات وتذاكر' : 'Travel, Transport & Lodging'}</option>
                    <option value="MARKETING">{isRtl ? 'تسويق وإعلانات وترويج' : 'Marketing, Advertising & PR'}</option>
                    <option value="MAINTENANCE">{isRtl ? 'صيانة وتشغيل' : 'Repairs & Maintenance'}</option>
                    <option value="OTHER">{isRtl ? 'مصروفات تشغيلية متنوعة' : 'Other Operational Expense'}</option>
                  </select>
                </div>

                {/* Supplier / Payee Selector */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>{t('Supplier / Payee', 'المورد / المستفيد')}</span>
                    <span className="text-[10px] text-muted-foreground font-normal">{t('Optional', 'اختياري')}</span>
                  </label>
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 cursor-pointer"
                  >
                    <option value="">{t('-- General Vendor / One-off Payee --', '-- مورد عام / مستفيد نقدي --')}</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.displayName}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Description in full span */}
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>{t('Description / Purpose', 'البيان / تفاصيل المصروف')} <span className="text-destructive">*</span></span>
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => { setDescription(e.target.value); validateField('description', e.target.value); }}
                    placeholder={isRtl ? 'مثال: فاتورة كهرباء المقر الرئيسي لشهر أكتوبر' : 'e.g. Headquarters electricity bill for October'}
                    className={`h-9 w-full rounded-lg border bg-background px-3 text-xs font-semibold transition-colors focus:outline-none focus:ring-1 ${
                      errors.description ? 'border-destructive bg-destructive/5 focus:ring-destructive/30' : 'border-border focus:border-primary focus:ring-primary/20'
                    }`}
                  />
                  {errors.description && (
                    <p className="text-[11px] font-medium text-destructive flex items-center gap-1 mt-0.5">
                      <AlertCircle size={12} />
                      <span>{errors.description}</span>
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Section 2: Financials & Tax (VAT) */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-xs space-y-3">
              <span className="text-xs font-bold text-foreground uppercase tracking-wide flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5 text-primary" />
                <span>{t('Amount & Tax Calculation', 'المبلغ واحتساب الضريبة')}</span>
              </span>

              <div className="grid sm:grid-cols-2 gap-3.5">
                {/* Net Amount */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>{t('Amount (Excl. VAT)', 'المبلغ (قبل الضريبة)')} <span className="text-destructive">*</span></span>
                  </label>
                  <div className={`flex rounded-lg overflow-hidden border bg-background transition-colors ${errors.amount ? 'border-destructive bg-destructive/5' : 'border-border focus-within:border-primary'}`}>
                    <span className="bg-muted px-3 flex items-center text-xs font-mono font-bold text-muted-foreground border-r border-border rtl:border-r-0 rtl:border-l select-none shrink-0">
                      SAR
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={amount}
                      onChange={(e) => { setAmount(e.target.value); validateField('amount', e.target.value); }}
                      placeholder="0.00"
                      className="w-full bg-transparent px-3 py-1.5 text-xs font-mono font-semibold outline-none"
                    />
                  </div>
                  {errors.amount && (
                    <p className="text-[11px] font-medium text-destructive flex items-center gap-1 mt-0.5">
                      <AlertCircle size={12} />
                      <span>{errors.amount}</span>
                    </p>
                  )}
                </div>

                {/* Payment Method */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">{t('Payment Method', 'طريقة السداد')}</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-semibold focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 cursor-pointer"
                  >
                    <option value="BANK_TRANSFER">{isRtl ? 'تحويل بنكي / مدى' : 'Bank Transfer / Mada'}</option>
                    <option value="CREDIT_CARD">{isRtl ? 'بطاقة ائتمانية للشركة' : 'Corporate Credit Card'}</option>
                    <option value="CASH">{isRtl ? 'صندوق النثرية (كاش)' : 'Petty Cash'}</option>
                    <option value="CHEQUE">{isRtl ? 'شيك بنكي' : 'Bank Cheque'}</option>
                  </select>
                </div>
              </div>

              {/* GL Account & Paid-From Bank / Petty Cash Selectors */}
              {allActiveAccounts.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground">{t('Expense Account (GL)', 'حساب المصروف (شجرة الحسابات)')}</label>
                    <select
                      value={expenseAccountId}
                      onChange={(e) => setExpenseAccountId(e.target.value)}
                      className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-medium focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 cursor-pointer"
                    >
                      <option value="">{isRtl ? 'الافتراضي: 50500 مصاريف عمومية' : 'Default: 50500 General & Admin'}</option>
                      {expenseAccounts.map((acc: any) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.code} — {isRtl && acc.nameArabic ? acc.nameArabic : acc.nameEnglish}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground">{t('Paid From (Bank / Petty Cash)', 'الدفع من (حساب بنكي / صندوق)')}</label>
                    <select
                      value={paymentAccountId}
                      onChange={(e) => setPaymentAccountId(e.target.value)}
                      className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-medium focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 cursor-pointer"
                    >
                      <option value="">{isRtl ? 'تلقائي حسب طريقة السداد' : 'Auto (by Payment Method)'}</option>
                      {paymentAccounts.map((acc: any) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.code} — {isRtl && acc.nameArabic ? acc.nameArabic : acc.nameEnglish}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* VAT Calculation Pill */}
              <div className="p-3 bg-muted/40 rounded-lg border border-border space-y-2 mt-1">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={hasVat}
                      onChange={(e) => setHasVat(e.target.checked)}
                      className="h-4 w-4 rounded border-border text-primary focus:ring-primary/20 cursor-pointer"
                    />
                    <span className="text-xs font-semibold text-foreground">{t('Includes 15% Claimable Input VAT', 'يشمل ضريبة مدخلات 15% قابلة للخصم')}</span>
                  </label>
                  {hasVat && (
                    <span className="text-xs font-mono font-bold text-primary">
                      +SAR {taxAmount || '0.00'}
                    </span>
                  )}
                </div>

                {hasVat && (
                  <div className="text-[11px] text-muted-foreground flex items-center justify-between pt-1 border-t border-border/60">
                    <span>{t('Total Paid with VAT:', 'إجمالي المدفوع شاملاً الضريبة:')}</span>
                    <span className="font-mono font-bold text-foreground text-xs">SAR {grandTotal.toFixed(2)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Section 3: Date, Reference & Notes */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-xs space-y-3">
              <span className="text-xs font-bold text-foreground uppercase tracking-wide flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-primary" />
                <span>{t('Date & Documentation', 'التاريخ والتوثيق')}</span>
              </span>

              <div className="grid sm:grid-cols-2 gap-3.5">
                {/* Date */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">{t('Expense Date', 'تاريخ المصروف')}</label>
                  <ResponsiveDatePicker
                    value={expenseDate}
                    onChange={setExpenseDate}
                    todayLabel={t('Today', 'اليوم')}
                    className="h-9 rounded-lg text-xs"
                  />
                </div>

                {/* Reference Number */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>{t('Receipt / Reference #', 'رقم الإيصال / المرجع')}</span>
                    <span className="text-[10px] text-muted-foreground font-normal">{t('Optional', 'اختياري')}</span>
                  </label>
                  <input
                    type="text"
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder={isRtl ? 'مثال: REC-4412' : 'e.g. REC-4412'}
                    className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs font-mono font-semibold focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                  />
                </div>

                {/* Notes in full span */}
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-semibold text-foreground">{t('Internal Notes', 'ملاحظات داخلية')}</label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={isRtl ? 'أي تفاصيل إضافية حول سبب المصروف أو مركز التكلفة...' : 'Internal remarks or cost center allocations...'}
                    className="w-full rounded-lg border border-border bg-background p-2.5 text-xs font-medium min-h-18 resize-none focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                  />
                </div>
              </div>
            </div>

            {/* Section 4: Supporting Documents / Receipts */}
            <PendingFilesPicker files={pendingFiles} onChange={setPendingFiles} />
          </form>
        </div>

        {/* Sticky Action Footer */}
        <div className="p-4 px-6 border-t border-border bg-card/60 flex items-center justify-between gap-3 mt-auto">
          <div className="text-xs text-muted-foreground hidden sm:block">
            <span className="text-destructive">*</span> {t('indicates required fields', 'تشير إلى حقول إلزامية')}
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-auto rtl:sm:mr-auto rtl:sm:ml-0">
            <Button 
              type="button" 
              variant="outline" 
              size="sm"
              onClick={() => onOpenChange(false)} 
              className="h-9 px-4 rounded-lg text-xs font-semibold cursor-pointer flex-1 sm:flex-initial"
            >
              {t('Cancel', 'إلغاء')}
            </Button>
            <Button 
              type="submit" 
              form="expense-form" 
              size="sm"
              className="h-9 px-5 rounded-lg btn-primary shadow-xs text-xs font-semibold cursor-pointer flex-1 sm:flex-initial flex items-center justify-center gap-1.5" 
              disabled={isSubmitting || createMutation.isPending}
            >
              {(isSubmitting || createMutation.isPending) && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{(isSubmitting || createMutation.isPending) ? t('Saving...', 'جاري الحفظ...') : (isEdit ? t('Save Changes', 'حفظ التعديلات') : t('Record Expense', 'تسجيل المصروف'))}</span>
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
