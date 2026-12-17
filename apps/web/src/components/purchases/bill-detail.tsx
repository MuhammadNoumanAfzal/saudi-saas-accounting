import { useRef, useState } from 'react';
import {PaymentDialog} from '@/components/accounting/payment-dialog';
import { useLocation } from 'wouter';
import { useTranslation, Button } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { 
  useGetCurrentSession, 
  useGetPurchaseBill,
  useUpdatePurchaseBillStatus,
  useDeletePurchaseBill,
  getGetPurchaseBillQueryKey,
  getListPurchaseBillsQueryKey,
  customFetch
} from '@workspace/api-client-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PlatformLoader } from '@/components/ui/platform-loader';
import { 
  ArrowLeft, ArrowRight, Building2, Calendar, FileText, CheckCircle2, Clock, Trash2, Printer, ShieldCheck, ShoppingBag, MapPin, Hash, XCircle, Pencil, CreditCard
} from 'lucide-react';
import { BillCreateSheet } from './bill-create-sheet';
import { DocumentApproval } from '@/components/accounting/approval-panel';
import { DocumentAttachments } from '@/components/shared/document-attachments';

interface BillDetailProps {
  billId: string;
}

export function BillDetail({ billId }: BillDetailProps) {
  const { t, isRtl } = useTranslation();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { data: session } = useGetCurrentSession();
  const orgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization?.id || '';
  const org = session?.organizations?.find(o => o.organization.id === orgId)?.organization || session?.organizations?.[0]?.organization;
  const { data: accountsData } = useQuery<any>({
    queryKey: ['accounting-accounts', orgId],
    enabled: !!orgId,
    queryFn: () => customFetch(`/api/organizations/${orgId}/accounting/accounts`),
  });
  const accountMap = new Map<string, any>(
    (Array.isArray(accountsData) ? accountsData : accountsData?.items || accountsData?.data || []).map((a: any) => [a.id, a])
  );
  const member=session?.organizations?.find(o=>o.organization.id===orgId);
  const branch=!['owner','admin'].includes(member?.role||'')&&member?.branchId?member.branchId:session?.preferences?.currentBranchId||'';

  const { data: rawBill, isLoading: queryLoading, refetch } = useGetPurchaseBill(orgId, billId, {
    request: {headers:branch?{'X-Branch-Id':branch}:{}},
    query: {
      enabled: Boolean(orgId) && !!billId,
      queryKey: [...getGetPurchaseBillQueryKey(orgId, billId),branch],staleTime:15000,refetchOnWindowFocus:false
    }
  });

  const bill = rawBill;
  const isLoading = queryLoading && !bill;

  const updateStatusMutation = useUpdatePurchaseBillStatus();

  const deleteMutation = useDeletePurchaseBill();

  const [updating, setUpdating] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentAttempt, setPaymentAttempt] = useState<{payload:string;key:string}|null>(null);
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [paymentAccountCode, setPaymentAccountCode] = useState('10200');
  const [paymentError,setPaymentError]=useState('');
  const paymentBusy=useRef(false);

  if (isLoading) {
    return (
      <PlatformLoader
        title={t('Retrieving Vendor Purchase Bill', 'جاري جلب فاتورة المشتريات')}
        subtitle={t('Verifying supplier VAT TIN & Input Tax Claimable...', 'التحقق من الرقم الضريبي للمورد والضريبة المستردة...')}
      />
    );
  }

  if (!bill) {
    return (
      <div className="p-12 text-center fade-up">
        <p className="text-lg font-bold text-foreground">{t('Bill not found', 'لم يتم العثور على الفاتورة')}</p>
        <Button variant="secondary" onClick={() => setLocation('/finance/bills')} className="mt-4 gap-2">
          {isRtl ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}
          {t('Back to Bills', 'العودة لقائمة الفواتير')}
        </Button>
      </div>
    );
  }

  const handleStatusUpdate = async (status: 'PAID' | 'RECEIVED' | 'CANCELLED') => {
    const isPaid = status === 'PAID';
    const isCancelled = status === 'CANCELLED';

    const confirmTitle = isPaid 
      ? t('Mark Purchase Bill as Paid?', 'تسديد فاتورة المشتريات؟')
      : t('Cancel Purchase Bill?', 'إلغاء فاتورة المشتريات؟');

    const confirmMessage = isPaid
      ? t('This will record payment to the supplier and update accounts payable in your General Ledger.', 'سيتم تسجيل السداد للمورد وتحديث حسابات الموردين في الاستاد General Ledger.')
      : t('This will void the purchase bill and exclude input VAT from tax returns.', 'سيتم إلغاء الفاتورة واستبعاد ضريبة المدخلات من الإقرار الضريبي.');

    const confirmed = await showAlert.confirm(confirmMessage, confirmTitle);
    if (!confirmed) return;

    try {
      setUpdating(true);
      await updateStatusMutation.mutateAsync({
        organizationId: orgId,
        billId: bill.id,
        data: { status }
      });
      await refetch();
      queryClient.invalidateQueries({ queryKey: getListPurchaseBillsQueryKey(orgId) });
      
      if (isPaid) {
        showAlert.success(
          t('Bill Paid!', 'تم تسديد الفاتورة!'),
          t('Payment has been successfully recorded in Accounts Payable.', 'تم تسجيل عملية السداد للمورد بنجاح.')
        );
      } else if (isCancelled) {
        showAlert.success(
          t('Bill Cancelled', 'تم إلغاء الفاتورة'),
          t('Purchase bill has been voided.', 'تم إلغاء فاتورة المشتريات بنجاح.')
        );
      }
    } catch (err: any) {
      console.error(err);
      showAlert.error(t('Error', 'خطأ'), getErrorMessage(err, t('Status update failed', 'فشل تحديث حالة الفاتورة')));
    } finally {
      setUpdating(false);
    }
  };


  const handleRecordSupplierPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if(paymentBusy.current)return;
    setPaymentError('');
    const amount = Number(paymentAmount);
    if (!amount || amount <= 0) {
      showAlert.error(t('Invalid amount', 'مبلغ غير صحيح'), t('Enter a payment amount greater than zero.', 'أدخل مبلغ سداد أكبر من صفر.'));
      return;
    }
    paymentBusy.current=true;
    try {
      setUpdating(true);
      const payload=JSON.stringify({amount:paymentAmount,referenceNumber:paymentReference||undefined,paymentDate:paymentDate?new Date(paymentDate).toISOString():undefined,accountCode:paymentAccountCode});
      const key=paymentAttempt?.payload===payload?paymentAttempt.key:crypto.randomUUID();
      setPaymentAttempt({payload,key});
      await customFetch(`/api/organizations/${orgId}/purchase-bills/${bill.id}/payments`, {
        method: 'POST',
        responseType: 'json',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
        body: payload
      });
      setPaymentOpen(false);
      setPaymentAttempt(null);
      setPaymentAmount('');
      setPaymentReference('');
      await refetch();
      queryClient.invalidateQueries({ queryKey: getListPurchaseBillsQueryKey(orgId) });
      showAlert.success(t('Payment recorded', 'تم تسجيل السداد'), t('Supplier payment was posted to the ledger.', 'تم ترحيل سداد المورد إلى دفتر الأستاذ.'));
    } catch (err: any) {
      setPaymentError(getErrorMessage(err,'Could not record payment. Please retry.'));
    } finally {
      paymentBusy.current=false;
      setUpdating(false);
    }
  };

  const handleDelete = async () => {
    const confirmed = await showAlert.confirm(
      t('Are you sure you want to delete this purchase bill?', 'هل أنت تأكد من حذف فاتورة الشراء هذه؟'),
      t('Delete Purchase Bill', 'حذف فاتورة المشتريات')
    );
    if (!confirmed) return;

    try {
      await deleteMutation.mutateAsync({
        organizationId: orgId,
        billId: bill.id
      });
      queryClient.invalidateQueries({ queryKey: getListPurchaseBillsQueryKey(orgId) });
      showAlert.toast(t('Purchase bill deleted.', 'تم حذف فاتورة المشتريات.'));
      setLocation('/finance/bills');
    } catch (err: any) {
      console.error(err);
      showAlert.error(t('Error', 'خطأ'), getErrorMessage(err, t('Delete failed', 'فشل عملية الحذف')));
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'RECEIVED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            <Clock size={14} />
            {t('Received', 'مستلمة')}
          </span>
        );
      case 'PAID':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            <CheckCircle2 size={14} />
            {t('Paid', 'مدفوعة')}
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-300 dark:border-slate-700">
            <XCircle size={14} />
            {t('Cancelled', 'ملغاة')}
          </span>
        );
      default:
        return <span className="text-xs text-muted-foreground">{status}</span>;
    }
  };

  const companyNameEn = org?.legalNameEnglish || org?.tradingNameEnglish || 'Nouman Trading & Technology Co.';
  const companyNameAr = org?.legalNameArabic || org?.tradingNameArabic || 'شركة نعمان للتجارة والتقنية';
  const vatNumber = org?.vatNumber || '310998877600003';
  const crNumber = org?.commercialRegistrationNumber || '1010889922';

  return (
    <div className="space-y-6 fade-up pb-16 print:p-0 print:m-0 print:space-y-0">
      
      {/* Top Header Bar (Hidden on Print - Modern, Non-Wrapping & Clean) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden bg-card/90 backdrop-blur-md p-3.5 sm:px-5 rounded-2xl border border-border shadow-xs">
        {/* Left Side: Breadcrumb & Identifier */}
        <div className="flex items-center gap-3 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setLocation('/finance/bills')}
            className="h-9 px-3 text-xs text-foreground font-semibold gap-1.5 rounded-xl cursor-pointer hover:bg-muted whitespace-nowrap shrink-0"
          >
            {isRtl ? <ArrowRight size={15} /> : <ArrowLeft size={15} />}
            <span>{t('Back to Bills', 'العودة إلى الفواتير')}</span>
          </Button>

          <span className="text-muted-foreground/30 font-light shrink-0">|</span>

          <div className="flex items-center gap-2 whitespace-nowrap shrink-0 bg-muted/40 px-2.5 py-1 rounded-xl border border-border/60">
            <ShoppingBag size={15} className="text-primary shrink-0" />
            <span className="font-mono font-bold text-foreground text-sm tracking-tight">{bill.billNumber}</span>
          </div>

          <div className="shrink-0 whitespace-nowrap">
            {getStatusBadge(bill.status)}
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {bill.status === 'DRAFT' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditOpen(true)}
              disabled={updating}
              className="h-9 px-3 text-xs gap-1.5 font-semibold rounded-xl cursor-pointer hover:bg-muted whitespace-nowrap disabled:opacity-50"
            >
              <Pencil size={14} />
              <span>{t('Edit', 'تعديل')}</span>
            </Button>
          )}

          {/* Print / Save PDF */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="h-9 px-3 text-xs gap-1.5 font-semibold rounded-xl cursor-pointer hover:bg-muted whitespace-nowrap"
          >
            <Printer size={14} />
            <span>{t('Print', 'طباعة')}</span>
          </Button>

          {!['DRAFT','PAID','CANCELLED'].includes(bill.status) && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setPaymentAmount(bill.totalAmount || '');
                setPaymentError(''); setPaymentOpen(true);
              }}
              disabled={updating}
              className="h-9 px-4 text-xs gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-xl shadow-xs cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <CreditCard size={14} />
              <span>{t('Record Payment', 'تسجيل سداد')}</span>
            </Button>
          )}

          {bill.status === 'DRAFT' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleStatusUpdate('CANCELLED')}
              disabled={updating}
              className="h-9 px-3 text-xs gap-1.5 text-destructive hover:bg-destructive/10 font-semibold rounded-xl cursor-pointer whitespace-nowrap"
            >
              <XCircle size={14} />
              <span>{t('Cancel Bill', 'إلغاء')}</span>
            </Button>
          )}

          {bill.status === 'DRAFT' && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDelete}
              className="h-9 w-9 p-0 text-destructive hover:bg-destructive/10 rounded-xl cursor-pointer shrink-0"
              title={t('Delete Bill', 'حذف الفاتورة')}
            >
              <Trash2 size={15} />
            </Button>
          )}
        </div>
      </div>

      {/* Main Printed Purchase Voucher Layout */}
      <DocumentApproval org={orgId} kind="BILL" id={billId} onPosted={()=>void refetch()}/>
      <div className="print-document bg-card border border-border shadow-md rounded-2xl p-6 sm:p-9 space-y-6 print:shadow-none print:border-none print:p-0 print:m-0 print:space-y-4 print:text-black print:min-h-[270mm] print:flex print:flex-col print:justify-between">
        
        {/* Top Content Block */}
        <div className="space-y-6 print:space-y-3.5 flex-1">
          {/* Top Saudi Emerald Accent Line */}
          <div className="h-1.5 w-full bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-700 rounded-t-xl mb-4 print:mb-2 print:h-1" />

          {/* Document Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start pb-5 border-b border-border/80 gap-5 print:pb-3 print:border-slate-300">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-xl bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 font-extrabold text-xl flex items-center justify-center border border-emerald-500/20 shrink-0 shadow-2xs print:border-slate-300 print:text-emerald-800">
                  <ShoppingBag size={24} />
                </div>
                <div>
                  <span className="inline-block text-[10px] font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 rounded-full print:border-slate-300 print:text-emerald-800 print:bg-slate-50">
                    {t('OFFICIAL VENDOR PURCHASE BILL / فاتورة مشتريات', 'فاتورة مشتريات / OFFICIAL VENDOR PURCHASE BILL')}
                  </span>
                  <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground font-mono mt-1 print:text-black">
                    {bill.billNumber}
                  </h1>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground pt-0.5 print:hidden">
                <span className="font-medium text-[11px]">{t('Status:', 'الحالة:')}</span>
                {getStatusBadge(bill.status)}
              </div>
              <div className="hidden print:block text-[10px] text-slate-600 font-mono">
                <div>Bill Date: {new Date(bill.issueDate).toLocaleDateString()}</div>
                {bill.dueDate && <div>Due Date: {new Date(bill.dueDate).toLocaleDateString()}</div>}
              </div>
            </div>

            <div className="text-left sm:text-right space-y-0.5">
              <div className="text-lg sm:text-xl font-black text-foreground tracking-tight print:text-black">
                {companyNameEn}
              </div>
              {companyNameAr && (
                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 arabic print:text-slate-800">
                  {companyNameAr}
                </div>
              )}
              <div className="text-[11px] text-muted-foreground pt-1 space-y-0.5 font-mono print:text-slate-700">
                <div>
                  <span className="font-semibold text-foreground print:text-black">{t('Buyer TRN:', 'الرقم الضريبي للمنشأة:')}</span> {vatNumber}
                </div>
                <div>
                  <span className="font-semibold text-foreground print:text-black">{t('CR No:', 'السجل التجاري:')}</span> {crNumber}
                </div>
                {org?.city && (
                  <div className="text-[10px] text-muted-foreground print:text-slate-600">
                    {org.city}, Saudi Arabia
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Structured Supplier & Schedule Panel */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-muted/40 dark:bg-muted/20 p-4 sm:p-5 rounded-xl border border-border/70 print:bg-slate-50 print:border-slate-300 print:p-3">
            
            {/* Supplier Details */}
            <div className="space-y-2">
              <h3 className="text-xs uppercase font-extrabold text-primary tracking-wider flex items-center gap-1.5 print:text-slate-900">
                <Building2 size={15} />
                <span>{t('SUPPLIER / VENDOR DETAILS', 'بيانات المورد')}</span>
              </h3>
              <div className="font-black text-foreground text-base tracking-tight print:text-black">
                {bill.supplierName || t('Saudi Technical Solutions', 'الحلول التقنية السعودية')}
              </div>
              <div className="text-xs text-muted-foreground space-y-1 print:text-slate-700">
                {bill.supplierVatNumber && (
                  <div className="flex items-center gap-1.5">
                    <Hash size={13} className="shrink-0 text-muted-foreground print:text-slate-500" />
                    <span>Supplier TRN: <strong className="text-foreground print:text-black font-mono">{bill.supplierVatNumber}</strong></span>
                  </div>
                )}
                {bill.supplierBillNumber && (
                  <div className="flex items-center gap-1.5">
                    <FileText size={13} className="shrink-0 text-muted-foreground print:text-slate-500" />
                    <span>Vendor Bill Ref: <strong className="text-foreground print:text-black font-mono">{bill.supplierBillNumber}</strong></span>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <MapPin size={13} className="shrink-0 text-muted-foreground print:text-slate-500" />
                  <span>Saudi Arabia</span>
                </div>
              </div>
            </div>

            {/* Dates & Accounting Classification */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-card p-3 rounded-lg border border-border/60 shadow-2xs print:bg-white print:border-slate-300">
                <span className="text-muted-foreground block mb-1 font-semibold flex items-center gap-1 text-[11px] print:text-slate-600">
                  <Calendar size={12} className="text-primary print:text-slate-700" />
                  <span>{t('Bill Date', 'تاريخ الفاتورة')}</span>
                </span>
                <span className="font-bold text-foreground text-xs sm:text-sm font-mono print:text-black">
                  {new Date(bill.issueDate).toLocaleDateString()}
                </span>
              </div>

              <div className="bg-card p-3 rounded-lg border border-border/60 shadow-2xs print:bg-white print:border-slate-300">
                <span className="text-muted-foreground block mb-1 font-semibold flex items-center gap-1 text-[11px] print:text-slate-600">
                  <Clock size={12} className="text-amber-500 print:text-slate-700" />
                  <span>{t('Due Date', 'تاريخ الاستحقاق')}</span>
                </span>
                <span className="font-bold text-foreground text-xs sm:text-sm font-mono print:text-black">
                  {bill.dueDate ? new Date(bill.dueDate).toLocaleDateString() : t('Immediate', 'فوري')}
                </span>
              </div>

              <div className="col-span-2 bg-card p-3 rounded-lg border border-border/60 shadow-2xs print:bg-white print:border-slate-300">
                <span className="text-muted-foreground block mb-1 font-semibold flex items-center gap-1 text-[11px] print:text-slate-600">
                  <CreditCard size={12} className="text-primary print:text-slate-700" />
                  <span>{t('Accounting Classification', 'التصنيف المحاسبي')}</span>
                </span>
                <span className="font-medium text-foreground text-xs print:text-black">
                  {t('Accounts Payable · Recoverable Input VAT recorded in General Ledger', 'حسابات الموردين · ضريبة مدخلات مستردة في دفتر الأستاذ')}
                </span>
              </div>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="space-y-2.5 pt-1">
            <h3 className="text-xs uppercase font-extrabold text-foreground tracking-wider flex items-center gap-1.5 print:text-black">
              <FileText size={14} className="text-primary print:text-slate-700" />
              <span>{t('ITEMS & SERVICES BREAKDOWN / المنتجات والخدمات', 'تفاصيل المنتجات والخدمات')}</span>
            </h3>

            <div className="overflow-x-auto border border-border rounded-xl shadow-2xs print:border-slate-300">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-muted/70 border-b border-border text-[11px] font-bold text-muted-foreground uppercase tracking-wider print:bg-slate-100 print:text-black">
                  <tr>
                    <th className="p-3 w-10 text-center">#</th>
                    <th className="p-3">{t('Description', 'الوصف')}</th>
                    <th className="p-3 text-right w-16">{t('Qty', 'الكمية')}</th>
                    <th className="p-3 text-right w-24">{t('Unit Price', 'السعر')}</th>
                    <th className="p-3 text-right w-24">{t('Input VAT (15%)', 'ضريبة المدخلات')}</th>
                    <th className="p-3 text-right w-28">{t('Line Total', 'الإجمالي')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 print:divide-slate-200">
                  {bill.items?.map((item, idx: number) => (
                    <tr key={item.id || idx} className="hover:bg-muted/20 transition-colors">
                      <td className="p-3 text-center text-muted-foreground font-mono">{idx + 1}</td>
                      <td className="p-3">
                        <div className="text-foreground font-bold text-xs print:text-black">
                          {isRtl && item.descriptionAr ? item.descriptionAr : item.description}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          {item.itemCode && (
                            <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-mono bg-muted/70 text-muted-foreground border border-border/40 print:bg-slate-100 print:border-slate-300 print:text-slate-700">
                              {item.itemCode}
                            </span>
                          )}
                          {(item as any).accountId && accountMap.get((item as any).accountId) && (
                            <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-[#027C45] border border-emerald-200/80 print:bg-slate-100 print:border-slate-300 print:text-slate-700">
                              {accountMap.get((item as any).accountId).code} · {isRtl && accountMap.get((item as any).accountId).nameArabic ? accountMap.get((item as any).accountId).nameArabic : accountMap.get((item as any).accountId).nameEnglish}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3 text-right font-mono text-foreground font-medium print:text-black">
                        {Number(item.quantity).toFixed(2)}
                      </td>
                      <td className="p-3 text-right font-mono text-foreground font-medium print:text-black">
                        {Number(item.unitPrice).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="p-3 text-right font-mono text-primary font-semibold print:text-slate-700">
                        {Number(item.taxAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-foreground print:text-black">
                        {Number(item.lineTotal || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                        <span className="text-[10px] font-sans text-muted-foreground">SAR</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Totals & Notes Section */}
          <div className="pt-2 flex flex-col md:flex-row justify-between items-start gap-5 border-t border-border/80 print:border-slate-300 print-avoid-break">
            
            {/* Notes on Left */}
            <div className="w-full md:w-1/2 space-y-3 text-xs">
              {bill.notes && (
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                    {t('Notes:', 'ملاحظات:')}
                  </span>
                  <p className="text-muted-foreground leading-relaxed bg-muted/30 p-3 rounded-lg border border-border/60 whitespace-pre-wrap print:bg-slate-50 print:text-slate-700">
                    {bill.notes}
                  </p>
                </div>
              )}
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground pt-1 print:text-slate-600">
                <ShieldCheck size={14} className="text-primary shrink-0 print:text-slate-700" />
                <span>{t('Recoverable Input VAT recorded under Saudi ZATCA Tax Regulations.', 'ضريبة المدخلات مقيدة ومستردة وفق نظام هيئة الزكاة والضريبة والجمارك.')}</span>
              </div>
            </div>

            {/* Clean Financial Breakdown on Right */}
            <div className="w-full md:w-80 bg-muted/40 dark:bg-muted/20 p-4 sm:p-5 rounded-xl border border-border/80 space-y-2.5 print:bg-slate-50 print:border-slate-300">
              <div className="flex justify-between text-xs text-muted-foreground print:text-slate-600">
                <span>{t('Subtotal (Net)', 'المجموع الفرعي (صافي البنود)')}</span>
                <span className="font-mono font-bold text-foreground print:text-black">
                  {Number(bill.subtotal || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} SAR
                </span>
              </div>

              <div className="flex justify-between text-xs text-muted-foreground print:text-slate-600">
                <span>{t('Recoverable Input VAT (15%)', 'ضريبة المدخلات المستردة (15%)')}</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 print:text-black">
                  {Number(bill.taxAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} SAR
                </span>
              </div>

              <div className="border-t border-border/80 pt-3 flex justify-between items-baseline print:border-slate-300">
                <span className="text-xs font-black text-foreground uppercase tracking-wider print:text-black">{t('Total Amount Due', 'المبلغ الإجمالي المستحق')}</span>
                <div className="text-right">
                  <span className="font-mono text-2xl font-black text-emerald-600 dark:text-emerald-400 block leading-none print:text-black">
                    {Number(bill.totalAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                  <span className="text-[10px] font-bold text-muted-foreground uppercase print:text-slate-600">SAR (ر.س)</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Printable Authorized Signature Box & Verification Footnote (Docked at page base) */}
        <div className="hidden print:block border-t border-slate-300 pt-4 mt-auto print-avoid-break">
          <div className="flex justify-between items-end">
            <div className="text-[11px] text-slate-600 space-y-1">
              <div className="font-bold text-slate-900 text-xs">{companyNameEn}</div>
              <div>Vendor Purchase Voucher & Input VAT Ledger Entry</div>
              <div className="text-[10px] text-slate-500">
                SOCPA General Ledger Compliant · Recorded in Accounts Payable
              </div>
            </div>

            <div className="flex items-end gap-6">
              {/* Official Stamp Box */}
              <div className="h-16 w-24 rounded-lg border border-dashed border-slate-300 flex flex-col items-center justify-center text-[9px] text-slate-400 font-bold uppercase text-center p-1">
                <span>Official Stamp</span>
                <span className="arabic text-[8px]">الختم الرسمي</span>
              </div>

              {/* Signature Line */}
              <div className="text-center w-48 space-y-5">
                <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Approval & Stamp
                </div>
                <div className="border-b border-dashed border-slate-400 w-full"></div>
                <div className="text-[10px] text-slate-400">Date: ____ / ____ / 2026</div>
              </div>
            </div>
          </div>

          {/* Bottom Official Document Footer Line */}
          <div className="flex justify-between items-center border-t border-slate-200 mt-3 pt-1.5 text-[8.5px] text-slate-400 font-mono">
            <div>BILL REF: {bill.billNumber} · ORG: {companyNameEn}</div>
            <div>VERIFIED BY KB Daftar ERP · ACCOUNTS PAYABLE ENTRY</div>
            <div>PAGE 1 OF 1</div>
          </div>
        </div>

      </div>
      <DocumentAttachments orgId={orgId} entityType="BILL" entityId={bill.id} />
      <BillCreateSheet
        open={editOpen}
        onOpenChange={setEditOpen}
        billId={bill.id}
        initialBill={bill}
        onSuccess={() => {
          refetch();
          queryClient.invalidateQueries({ queryKey: getListPurchaseBillsQueryKey(orgId) });
          setEditOpen(false);
        }}
      />      <PaymentDialog open={paymentOpen} onOpenChange={setPaymentOpen} org={orgId} branch={session?.preferences?.currentBranchId||''} direction="payment" document={bill.billNumber} currency={bill.currency||'SAR'} amount={paymentAmount} onAmount={setPaymentAmount} reference={paymentReference} onReference={setPaymentReference} date={paymentDate} onDate={setPaymentDate} account={paymentAccountCode} onAccount={setPaymentAccountCode} busy={updating} error={paymentError} onSubmit={handleRecordSupplierPayment}/>
    </div>
  );
}
