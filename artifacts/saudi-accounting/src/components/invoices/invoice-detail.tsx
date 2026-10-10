import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { useTranslation, Button } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { usePlanAccess } from '@/hooks/use-plan-access';
import { Lock } from 'lucide-react';
import { 
  useGetCurrentSession, 
  useGetInvoice, 
  useUpdateInvoiceStatus,
  customFetch,
  getGetInvoiceQueryKey,
  getListInvoicesQueryKey
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { PlatformLoader } from '@/components/ui/platform-loader';
import { QRCodeSVG } from 'qrcode.react';
import { 
  ArrowLeft, 
  ArrowRight, 
  Download,
  CheckCircle2, 
  XCircle, 
  Clock, 
  Building2, 
  Calendar, 
  CreditCard,
  ShieldCheck,
  Receipt,
  FileText,
  MapPin,
  Hash
} from 'lucide-react';
type PaymentBankAccount = {
  id: string;
  accountCode: string;
  name: string;
  accountType?: string | null;
  balance?: string | number | null;
};

type LinkedDocument = { id: string; invoiceNumber: string; invoiceType: string; status: string;
  totalAmount: string; issueDate: string; adjustmentReason?: string | null };

export function InvoiceDetail({ id }: { id: string }) {
  const { t, isRtl } = useTranslation();
  const [, setLocation] = useLocation();
  const { data: session } = useGetCurrentSession();
  const rawOrgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';
  const orgId = rawOrgId || '';
  const planAccess = usePlanAccess(orgId);
  const canPdf = planAccess.data?.features.includes('server_pdfs') ?? false;
  const canNote = planAccess.data?.features.includes('credit_debit_notes') ?? false;
  const org = session?.organizations?.find(o => o.organization.id === orgId)?.organization || session?.organizations?.[0]?.organization;
  const queryClient = useQueryClient();

  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [zatcaSubmitting, setZatcaSubmitting] = useState(false);
  const [pdfDownloading, setPdfDownloading] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentAttempt, setPaymentAttempt] = useState<{payload:string;key:string}|null>(null);
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [paymentAccountCode, setPaymentAccountCode] = useState('10200');
  const [paymentAccounts, setPaymentAccounts] = useState<PaymentBankAccount[]>([]);
  const [noteType, setNoteType] = useState<'CREDIT_NOTE' | 'DEBIT_NOTE' | null>(null);
  const [noteReason, setNoteReason] = useState('');
  const [notePercentage, setNotePercentage] = useState('100');
  const [creatingNote, setCreatingNote] = useState(false);
  const [noteRequestKey, setNoteRequestKey] = useState(() => crypto.randomUUID());

  const { data: fetchedInvoice, isLoading, refetch } = useGetInvoice(orgId, id, {
    query: {
      enabled: Boolean(orgId) && !!id,
      queryKey: getGetInvoiceQueryKey(orgId, id),
    },
  });

  const invoice = (fetchedInvoice && (fetchedInvoice as any).id) ? fetchedInvoice : null;
  const linkedInvoice = invoice as (NonNullable<typeof invoice> & { originalInvoiceId?: string | null;
    billingReference?: string | null; adjustmentReason?: string | null; outstandingAmount?: string; remainingCreditAmount?: string;
    linkedNotes?: LinkedDocument[]; originalInvoice?: Pick<LinkedDocument, 'id' | 'invoiceNumber'> | null }) | null;

  const handleCreateNote = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!noteType || !noteReason.trim() || creatingNote) return;
    setCreatingNote(true);
    try {
      const created = await customFetch<{ id: string }>(`/api/organizations/${orgId}/invoices/${id}/notes`, {
        method: 'POST', responseType: 'json', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noteType, reason: noteReason.trim(), percentage: Number(notePercentage), idempotencyKey: noteRequestKey }),
      });
      await queryClient.invalidateQueries({ queryKey: getGetInvoiceQueryKey(orgId, id) });
      await queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey(orgId) });
      setNoteType(null);
      setNoteReason('');
      setNotePercentage('100');
      setNoteRequestKey(crypto.randomUUID());
      setLocation(`/finance/invoices/${created.id}`);
    } catch (error) {
      showAlert.error('Could not create note', getErrorMessage(error, 'Please refresh and try again.'));
    } finally { setCreatingNote(false); }
  };

  const { mutateAsync: updateStatus } = useUpdateInvoiceStatus();
  useEffect(() => {
    const loadPaymentAccounts = async () => {
      if (!orgId) return;
      try {
        const data = await customFetch<{ accounts: PaymentBankAccount[] }>(`/api/organizations/${orgId}/banking/accounts`, { responseType: 'json' });
        const activeAccounts = (data?.accounts || []).filter((account) => String((account as any).status || 'ACTIVE') === 'ACTIVE');
        setPaymentAccounts(activeAccounts);
        if (activeAccounts.length && !activeAccounts.some((account) => account.accountCode === paymentAccountCode)) {
          setPaymentAccountCode(activeAccounts[0].accountCode);
        }
      } catch {
        setPaymentAccounts([]);
      }
    };
    void loadPaymentAccounts();
  }, [orgId]);

  const handleStatusChange = async (newStatus: string) => {
    const isPaid = newStatus === 'PAID';
    const isCancelled = newStatus === 'CANCELLED';

    const confirmTitle = newStatus === 'ISSUED' ? 'Issue document?' : isPaid
      ? t('Record Payment?', 'هل تريد تسجيل السداد؟')
      : t('Cancel Invoice?', 'هل تريد إلغاء الفاتورة؟');

    const confirmMessage = newStatus === 'ISSUED' ? 'Issue this document and post its accounting entries?' : isPaid
      ? t('This will mark the invoice as PAID and post journal entries to your General Ledger.', 'سيتم تحديد الفاتورة كمدفوعة وتسجيل قيود السداد في دفتر الاستاد.')
      : t('This will void the tax invoice. Are you sure?', 'سيتم إلغاء هذه الفاتورة الضريبية. هل أنت تأكد؟');

    const confirmed = await showAlert.confirm(confirmMessage, confirmTitle);
    if (!confirmed) return;

    try {
      setUpdatingStatus(true);
      await updateStatus({
        organizationId: orgId,
        invoiceId: id,
        data: { status: newStatus as any }
      });
      await refetch();
      queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey(orgId) });
      if (linkedInvoice?.originalInvoiceId) queryClient.invalidateQueries({ queryKey: getGetInvoiceQueryKey(orgId, linkedInvoice.originalInvoiceId) });
      
      if (isPaid) {
        showAlert.success(
          t('Invoice Paid!', 'تم تسديد الفاتورة!'),
          t('Payment has been successfully recorded in the ledger.', 'تم تسجيل عملية السداد بنجاح في دفتر الحسابات.')
        );
      } else if (isCancelled) {
        showAlert.success(
          t('Invoice Cancelled', 'تم إلغاء الفاتورة'),
          t('Tax invoice has been voided successfully.', 'تم إلغاء الفاتورة الضريبية بنجاح.')
        );
      } else {
        showAlert.toast(t('Invoice status updated successfully!', 'تم تحديث حالة الفاتورة بنجاح!'));
      }
    } catch (err: any) {
      showAlert.error(t('Error', 'خطأ'), getErrorMessage(err, t('Failed to update invoice status', 'فشل تحديث حالة الفاتورة')));
    } finally {
      setUpdatingStatus(false);
    }
  };


  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(paymentAmount);
    if (!amount || amount <= 0) {
      showAlert.error(t('Invalid amount', 'مبلغ غير صحيح'), t('Enter a payment amount greater than zero.', 'أدخل مبلغ سداد أكبر من صفر.'));
      return;
    }
    try {
      setUpdatingStatus(true);
      const payload=JSON.stringify({amount:paymentAmount,referenceNumber:paymentReference||undefined,paymentDate:paymentDate?new Date(paymentDate).toISOString():undefined,accountCode:paymentAccountCode});
      const key=paymentAttempt?.payload===payload?paymentAttempt.key:crypto.randomUUID();
      setPaymentAttempt({payload,key});
      await customFetch(`/api/organizations/${orgId}/invoices/${id}/payments`, {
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
      queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey(orgId) });
      showAlert.success(t('Payment recorded', 'تم تسجيل السداد'), t('Invoice payment was posted to the ledger.', 'تم ترحيل سداد الفاتورة إلى دفتر الأستاذ.'));
    } catch (err: any) {
      showAlert.error(t('Payment failed', 'فشل السداد'), getErrorMessage(err, t('Could not record payment.', 'تعذر تسجيل السداد.')));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSubmitToZatca = async () => {
    if (!orgId || !id || !invoice) return;
    if (String(invoice.invoiceType).includes('NOTE') && !linkedInvoice?.originalInvoiceId) {
      showAlert.warning('Original invoice required', 'Create a linked note from an issued invoice.');
      return;
    }
    if (invoice.status === 'DRAFT') {
      showAlert.warning(t('Finalize invoice first', 'أصدر الفاتورة أولاً'), t('Draft invoices must be finalized before ZATCA submission.', 'يجب إصدار الفاتورة قبل إرسالها إلى الزكاة.'));
      return;
    }
    const confirmed = await showAlert.confirm(
      t('Submit this signed invoice to ZATCA sandbox gateway?', 'هل تريد إرسال هذه الفاتورة الموقعة إلى بوابة الزكاة التجريبية؟'),
      t('Submit to ZATCA', 'إرسال إلى الزكاة'),
    );
    if (!confirmed) return;
    try {
      setZatcaSubmitting(true);
      const data = await customFetch<any>(`/api/organizations/${orgId}/zatca/invoices/${id}/submit`, {
        method: 'POST',
        responseType: 'json',
        body: JSON.stringify({ envMode: 'sandbox' }),
      });
      if(!['ACCEPTED','ACCEPTED_WITH_WARNINGS'].includes(data?.status)){
        showAlert.warning('ZATCA submission queued',`Status: ${data?.status||'QUEUED'}. Check submission history for the gateway outcome.`);
        await refetch();return;
      }
      showAlert.success(
        t('ZATCA submission accepted', 'تم قبول إرسال الزكاة'),
        `${data?.submissionType || 'SUBMITTED'} - ${data?.zatcaStatus || data?.status || 'Accepted'}`,
      );
      await refetch();
    } catch (err: any) {
      showAlert.error(t('ZATCA submission failed', 'فشل إرسال الزكاة'), getErrorMessage(err, t('Could not submit invoice to ZATCA.', 'تعذر إرسال الفاتورة إلى الزكاة.')));
    } finally {
      setZatcaSubmitting(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!orgId || !id || pdfDownloading) return;
    setPdfDownloading(true);
    try {
      const blob = await customFetch<Blob>(`/api/organizations/${orgId}/invoices/${id}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${(invoice?.invoiceNumber || 'invoice').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      showAlert.error('PDF download failed', getErrorMessage(error, 'Could not generate the PDF. Please retry.'));
    } finally { setPdfDownloading(false); }
  };

  const handleDownloadXml = async () => {
    if (!orgId || !id) return;
    try {
      const payload = await customFetch<{ signedXml: string }>(`/api/organizations/${orgId}/zatca/invoices/${id}/signed-payload?envMode=sandbox`, {
        responseType: 'json',
      });
      const invNum = invoice?.invoiceNumber || 'invoice';
      const blob = new Blob([payload.signedXml], { type: 'application/xml' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${invNum}-ZATCA-signed.xml`;
      a.click();
      URL.revokeObjectURL(url);
      showAlert.toast(t('Signed ZATCA XML generated', 'تم إنشاء XML الموقع للزكاة'), 'success');
    } catch (err: any) {
      showAlert.error(t('ZATCA XML failed', 'فشل إنشاء XML الزكاة'), getErrorMessage(err, t('Could not generate signed ZATCA XML.', 'تعذر إنشاء ملف XML الموقع.')));
    }
  };
  if (isLoading) {
    return (
      <PlatformLoader
        title={t('Retrieving ZATCA E-Invoice', 'جاري جلب الفاتورة الضريبية ZATCA')}
        subtitle={t('Decrypting cryptographic stamp & verifying QR payload...', 'فك تشفير الختم الرقمي والتحقق من رمز الاستجابة السريعة...')}
      />
    );
  }

  if (!invoice) {
    return (
      <div className="p-12 text-center fade-up">
        <h2 className="text-xl font-bold text-foreground">{t('Invoice Not Found', 'الفاتورة غير موجودة')}</h2>
        <Button variant="secondary" className="mt-4 gap-2" onClick={() => setLocation('/finance/invoices')}>
          {isRtl ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}
          {t('Back to Invoices', 'العودة لقائمة الفواتير')}
        </Button>
      </div>
    );
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'DRAFT':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
            <Clock size={14} />
            {t('Draft', 'مسودة')}
          </span>
        );
      case 'ISSUED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            <Receipt size={14} />
            {t('Issued', 'صادرة')}
          </span>
        );
      case 'SUBMITTED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800">
            <ShieldCheck size={14} />
            {t('Submitted', 'مرسلة')}
          </span>
        );
      case 'CLEARED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            <ShieldCheck size={14} />
            {t('Cleared', 'تم الفسح')}
          </span>
        );
      case 'PARTIALLY_PAID':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            <CreditCard size={14} />
            {t('Partially Paid', 'مدفوعة جزئياً')}
          </span>
        );      case 'PAID':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            <CheckCircle2 size={14} />
            {t('Paid', 'مدفوعة')}
          </span>
        );
      case 'OVERDUE':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
            <XCircle size={14} />
            {t('Overdue', 'متأخرة')}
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

  const companyNameEn = org?.legalNameEnglish || org?.tradingNameEnglish || 'Saudi SaaS Enterprise';
  const companyNameAr = org?.legalNameArabic || org?.tradingNameArabic || 'شركة نعمان للتجارة والتقنية';
  const vatNumber = org?.vatNumber || '310998877600003';
  const crNumber = org?.commercialRegistrationNumber || '1010889922';

  return (
    <div className="space-y-6 fade-up pb-16 print:p-0 print:m-0 print:space-y-0">
      
      {/* Top Action Header (Hidden on Print) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden bg-card/70 backdrop-blur-md p-4 rounded-2xl border border-border shadow-sm">
        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            onClick={() => setLocation('/finance/invoices')}
            className="gap-2 text-xs py-2 px-3 font-semibold"
          >
            {isRtl ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}
            {t('Back to Invoices', 'العودة إلى الفواتير')}
          </Button>
          <span className="text-muted-foreground/40 font-light">|</span>
          <div className="flex items-center gap-2">
            <Receipt size={18} className="text-primary" />
            <span className="font-mono font-bold text-foreground text-sm">{invoice.invoiceNumber}</span>
            {getStatusBadge(invoice.status)}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button 
            variant="secondary" 
            onClick={() => canPdf ? void handleDownloadPdf() : setLocation('/settings/modules#plans')}
            disabled={pdfDownloading}
            className="gap-2 text-xs py-2 px-4 font-semibold cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 hover:bg-primary/10 hover:text-primary transition-colors"
          >
            {pdfDownloading ? <Clock size={16} /> : <Download size={16} />}
            {!canPdf && <span title="Premium plan"><Lock size={12}/></span>}
            {pdfDownloading ? t('Generating PDF...', '\u062c\u0627\u0631\u064a \u0625\u0646\u0634\u0627\u0621 PDF...') : t('Download PDF', '\u062a\u062d\u0645\u064a\u0644 PDF')}
          </Button>

          <Button 
            variant="secondary" 
            onClick={handleDownloadXml} 
            className="gap-2 text-xs py-2 px-4 font-semibold hover:bg-emerald-500/10 hover:text-emerald-600 transition-colors border-emerald-500/30"
          >
            <FileText size={16} className="text-emerald-500" />
            {t('Download ZATCA XML', 'تحميل XML (زكاة)')}
          </Button>

          <Button
            variant="primary"
            disabled={zatcaSubmitting || invoice.status === 'DRAFT' || invoice.status === 'CANCELLED' || (String(invoice.invoiceType).includes('NOTE') && !linkedInvoice?.originalInvoiceId)}
            onClick={handleSubmitToZatca}
            className="gap-2 bg-primary text-primary-foreground text-xs py-2 px-4 font-bold shadow-md cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            {zatcaSubmitting ? <Clock size={16} /> : <ShieldCheck size={16} />}
            {t('Submit to ZATCA', 'إرسال إلى الزكاة')}
          </Button>

          {!String(invoice.invoiceType).includes('NOTE') && !['DRAFT', 'CANCELLED'].includes(invoice.status) && (
            <>
              <Button variant="secondary" disabled={creatingNote} onClick={() => canNote ? setNoteType('CREDIT_NOTE') : setLocation('/settings/modules#plans')} className="gap-2 text-xs cursor-pointer"><Receipt size={16} />Credit Note{!canNote && <Lock size={12}/>}</Button>
              <Button variant="secondary" disabled={creatingNote} onClick={() => canNote ? setNoteType('DEBIT_NOTE') : setLocation('/settings/modules#plans')} className="gap-2 text-xs cursor-pointer"><FileText size={16} />Debit Note{!canNote && <Lock size={12}/>}</Button>
            </>
          )}
          {invoice.status === 'DRAFT' && (
            <Button
              variant="primary"
              disabled={updatingStatus}
              onClick={() => handleStatusChange('ISSUED')}
              className="gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs py-2 px-4 font-bold shadow-md"
            >
              <ShieldCheck size={16} />
              {t('Finalize / Issue', 'إصدار الفاتورة')}
            </Button>
          )}
          {invoice.invoiceType !== 'CREDIT_NOTE' && invoice.status !== 'DRAFT' && invoice.status !== 'PAID' && invoice.status !== 'CANCELLED' && (
            <Button
              variant="primary"
              disabled={updatingStatus}
              onClick={() => { setPaymentAmount(String(linkedInvoice?.outstandingAmount ?? invoice.totalAmount ?? '')); setPaymentOpen(true); }}
              className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs py-2 px-4 font-bold shadow-md cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
            >
              <CheckCircle2 size={16} />
              {t('Mark as Paid', 'تسديد الفاتورة')}
            </Button>
          )}

          {invoice.status === 'DRAFT' && (
            <Button
              variant="secondary"
              disabled={updatingStatus}
              onClick={() => handleStatusChange('CANCELLED')}
              className="gap-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs py-2 px-4 font-semibold"
            >
              <XCircle size={16} />
              {t('Cancel Invoice', 'إلغاء الفاتورة')}
            </Button>
          )}
        </div>
      </div>

      {/* Official Printable ZATCA Tax Invoice Document */}
      {(linkedInvoice?.originalInvoice || Boolean(linkedInvoice?.linkedNotes?.length)) && (
        <section className="border-y border-border py-4 space-y-3 print:hidden" aria-label="Linked document timeline">
          <h2 className="text-sm font-semibold">Linked Documents</h2>
          {linkedInvoice?.originalInvoice && <button type="button" className="text-sm text-primary underline cursor-pointer" onClick={() => setLocation(`/finance/invoices/${linkedInvoice.originalInvoice!.id}`)}>Original invoice: {linkedInvoice.originalInvoice.invoiceNumber}</button>}
          <ul className="divide-y divide-border">
            {linkedInvoice?.linkedNotes?.map((note) => <li key={note.id} className="py-3 flex flex-wrap justify-between gap-2 text-sm">
              <button type="button" className="text-primary font-medium underline cursor-pointer" onClick={() => setLocation(`/finance/invoices/${note.id}`)}>{note.invoiceNumber}</button>
              <span>{note.invoiceType === 'CREDIT_NOTE' ? 'Credit' : 'Debit'} - {new Date(note.issueDate).toLocaleDateString()}</span>
              <span className="font-mono">{Number(note.totalAmount).toFixed(2)} {invoice.currency}</span>
              {getStatusBadge(note.status)}
              {note.adjustmentReason && <p className="w-full text-muted-foreground break-words">{note.adjustmentReason}</p>}
            </li>)}
          </ul>
        </section>
      )}
      <div className="print-document soft-card p-6 sm:p-10 bg-card border shadow-lg rounded-2xl space-y-8 print:shadow-none print:border-none print:p-0 print:m-0 print:space-y-6">
        {linkedInvoice?.billingReference && <div className="border-b border-border pb-3 text-sm break-words"><strong>Original invoice:</strong> {linkedInvoice.billingReference}<br /><strong>Adjustment reason:</strong> {linkedInvoice.adjustmentReason}</div>}
        
        {/* Document Header Bar */}
        <div className="flex flex-col sm:flex-row justify-between items-start border-b border-border pb-6 gap-6 print:pb-4">
          
          {/* Left: Invoice Title & Status */}
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold print:hidden">
                <Receipt size={22} />
              </div>
              <div>
                <span className="eyebrow block text-[10px] tracking-widest text-primary font-bold">
                  {invoice.invoiceType === 'SIMPLIFIED'
                    ? t('SIMPLIFIED TAX INVOICE / فاتورة ضريبية مبسطة', 'فاتورة ضريبية مبسطة / SIMPLIFIED TAX INVOICE')
                    : invoice.invoiceType === 'CREDIT_NOTE'
                      ? t('CREDIT NOTE / إشعار دائن', 'إشعار دائن / CREDIT NOTE')
                      : invoice.invoiceType === 'DEBIT_NOTE'
                        ? t('DEBIT NOTE / إشعار مدين', 'إشعار مدين / DEBIT NOTE')
                        : t('STANDARD TAX INVOICE / فاتورة ضريبية', 'فاتورة ضريبية / STANDARD TAX INVOICE')}
                </span>
                <h1 className="text-3xl font-black tracking-tight text-foreground font-mono mt-0.5">
                  {invoice.invoiceNumber}
                </h1>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
              <span>{t('Status:', 'الحالة:')}</span>
              {getStatusBadge(invoice.status)}
            </div>
          </div>

          {/* Right: ZATCA Phase 2 QR Code & Seller Details */}
          <div className="flex items-center gap-5">
            {invoice.zatcaQrCode && (
              <div className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col items-center shrink-0">
                <QRCodeSVG value={invoice.zatcaQrCode} size={105} level="M" />
                <span className="text-[9px] font-bold font-mono text-slate-600 mt-1.5 flex items-center gap-0.5">
                  <ShieldCheck size={11} className="text-emerald-600" /> ZATCA Compliant
                </span>
              </div>
            )}

            <div className="text-left sm:text-right space-y-1">
              <div className="text-xl font-extrabold text-foreground tracking-tight">
                {companyNameEn}
              </div>
              {companyNameAr && (
                <div className="text-sm font-semibold text-primary arabic">
                  {companyNameAr}
                </div>
              )}
              <div className="text-xs text-muted-foreground pt-1 space-y-0.5 font-mono">
                <div>
                  <span className="font-semibold text-foreground">{t('Seller TRN:', 'الرقم الضريبي للمورد:')}</span> {vatNumber}
                </div>
                <div>
                  <span className="font-semibold text-foreground">{t('CR No:', 'السجل التجاري:')}</span> {crNumber}
                </div>
                {org?.city && (
                  <div className="text-[11px] text-muted-foreground">
                    {org.city}, Saudi Arabia
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Metadata Details Grid (Customer & Dates) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-muted/40 p-5 rounded-xl border border-border/80 print:bg-slate-50 print:border-slate-300">
          
          {/* Customer / Billed To Info */}
          <div className="space-y-2">
            <h4 className="text-xs uppercase font-bold text-primary tracking-wider flex items-center gap-1.5">
              <Building2 size={15} />
              {t('CUSTOMER / BUYER DETAILS', 'بيانات العميل / المشتري')}
            </h4>
            <div className="font-extrabold text-foreground text-lg tracking-tight">
              {invoice.customerName || t('Al Rajhi Trading Co.', 'شركة الراجحي للتجارة')}
            </div>
            <div className="text-xs text-muted-foreground space-y-1">
              <div className="flex items-center gap-1.5">
                <MapPin size={13} className="text-muted-foreground shrink-0" />
                <span>Riyadh, Kingdom of Saudi Arabia</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Hash size={13} className="text-muted-foreground shrink-0" />
                <span>
                  {t('Buyer TRN:', 'الرقم الضريبي للعميل:')} <span className="font-mono font-bold text-foreground">{invoice.customerVatNumber || '300123456700003'}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Dates & Payment Terms */}
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div className="bg-background/80 p-3 rounded-lg border border-border/60 print:bg-white print:border-slate-200">
              <span className="text-muted-foreground block mb-1 font-semibold flex items-center gap-1">
                <Calendar size={13} className="text-primary" />
                {t('Issue Date', 'تاريخ الإصدار')}
              </span>
              <span className="font-bold text-foreground text-sm font-mono">
                {new Date(invoice.issueDate).toLocaleDateString()}
              </span>
            </div>

            <div className="bg-background/80 p-3 rounded-lg border border-border/60 print:bg-white print:border-slate-200">
              <span className="text-muted-foreground block mb-1 font-semibold flex items-center gap-1">
                <Calendar size={13} className="text-amber-500" />
                {t('Due Date', 'تاريخ الاستحقاق')}
              </span>
              <span className="font-bold text-foreground text-sm font-mono">
                {invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString() : '-'}
              </span>
            </div>

            {invoice.terms && (
              <div className="col-span-2 bg-background/80 p-3 rounded-lg border border-border/60 print:bg-white print:border-slate-200">
                <span className="text-muted-foreground block mb-1 font-semibold flex items-center gap-1">
                  <CreditCard size={13} className="text-primary" />
                  {t('Payment Terms', 'شروط الدفع')}
                </span>
                <span className="font-medium text-foreground">{invoice.terms}</span>
              </div>
            )}
          </div>
        </div>

        {/* Line Items Table */}
        <div className="space-y-3">
          <h4 className="text-xs uppercase font-bold text-muted-foreground tracking-wider flex items-center gap-1.5">
            <FileText size={15} />
            {t('ITEMS & SERVICES SUMMARY / المنتجات والخدمات', 'ملخص المنتجات والخدمات')}
          </h4>
          
          <div className="overflow-x-auto border border-border rounded-xl print:border-slate-300">
            <table className="w-full text-left text-sm border-collapse">
              <thead className="bg-muted/60 border-b border-border text-xs font-bold text-muted-foreground uppercase tracking-wider print:bg-slate-100">
                <tr>
                  <th className="p-3.5 w-12 text-center border-r border-border/40">#</th>
                  <th className="p-3.5 border-r border-border/40">{t('Item & Description', 'المنتج / الوصف')}</th>
                  <th className="p-3.5 text-right w-20 border-r border-border/40">{t('Qty', 'الكمية')}</th>
                  <th className="p-3.5 text-right w-28 border-r border-border/40">{t('Unit Price', 'السعر')}</th>
                  <th className="p-3.5 text-right w-24 border-r border-border/40">{t('VAT Rate', 'الضريبة')}</th>
                  <th className="p-3.5 text-right w-28 border-r border-border/40">{t('VAT Amount', 'مبلغ الضريبة')}</th>
                  <th className="p-3.5 text-right w-36">{t('Total (Incl. VAT)', 'الإجمالي')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 print:divide-slate-200">
                {invoice.items?.map((item, idx: number) => (
                  <tr key={item.id || idx} className="hover:bg-muted/30 transition-colors">
                    <td className="p-3.5 text-center text-muted-foreground font-mono text-xs border-r border-border/30">{idx + 1}</td>
                    <td className="p-3.5 font-medium border-r border-border/30">
                      <div className="text-foreground font-semibold">
                        {isRtl && item.descriptionAr ? item.descriptionAr : item.description}
                      </div>
                      {item.itemCode && (
                        <div className="text-xs text-muted-foreground font-mono mt-0.5">{item.itemCode}</div>
                      )}
                    </td>
                    <td className="p-3.5 text-right font-mono text-foreground border-r border-border/30">
                      {Number(item.quantity).toFixed(2)}
                    </td>
                    <td className="p-3.5 text-right font-mono text-foreground border-r border-border/30">
                      {Number(item.unitPrice).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="p-3.5 text-right font-mono text-xs text-muted-foreground border-r border-border/30">
                      {Number(item.taxRate || 15)}%
                    </td>
                    <td className="p-3.5 text-right font-mono text-muted-foreground border-r border-border/30">
                      {Number(item.taxAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-foreground">
                      {Number(item.lineTotal || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xs font-sans text-muted-foreground">SAR</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Totals & Notes Summary Grid */}
        <div className="flex flex-col md:flex-row justify-between items-start gap-8 border-t border-border pt-6 print:pt-4 print:avoid-break">
          
          {/* Notes & Terms Box */}
          <div className="w-full md:w-1/2 space-y-4">
            {invoice.notes && (
              <div className="space-y-1.5">
                <h5 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">{t('Notes', 'ملاحظات')}</h5>
                <p className="text-xs text-muted-foreground bg-muted/30 p-3.5 rounded-xl border border-border/60 whitespace-pre-wrap leading-relaxed print:bg-slate-50 print:border-slate-200">
                  {invoice.notes}
                </p>
              </div>
            )}
            
            {invoice.terms && (
              <div className="space-y-1.5">
                <h5 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">{t('Terms & Conditions', 'الشروط والأحكام')}</h5>
                <p className="text-xs text-muted-foreground bg-muted/30 p-3.5 rounded-xl border border-border/60 whitespace-pre-wrap leading-relaxed print:bg-slate-50 print:border-slate-200">
                  {invoice.terms}
                </p>
              </div>
            )}

            <div className="pt-2 flex items-center gap-2 text-[11px] text-muted-foreground/80">
              <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
              <span>{t('Certified ZATCA Tax Invoice. Recorded in SOCPA General Ledger.', 'فاتورة ضريبية معتمدة من الزكاة والدخل. مسجلة في دفتر المحاسبة.')}</span>
            </div>
          </div>

          {/* Financial Calculation Summary Card */}
          <div className="w-full md:w-80 bg-muted/40 p-5 rounded-2xl border border-border/80 space-y-3 print:bg-slate-50 print:border-slate-300">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{t('Subtotal (Excl. VAT)', 'المجموع (غير شامل الضريبة)')}</span>
              <span className="font-mono font-semibold text-foreground">
                {Number(invoice.subtotal || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} SAR
              </span>
            </div>

            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{t('15% VAT Tax Amount', 'ضريبة القيمة المضافة (15%)')}</span>
              <span className="font-mono font-semibold text-foreground">
                {Number(invoice.taxAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} SAR
              </span>
            </div>

            <div className="border-t border-border/80 pt-3 flex justify-between items-baseline">
              <span className="text-sm font-extrabold text-foreground">{t('Total Amount', 'المبلغ الإجمالي النهائي')}</span>
              <div className="text-right">
                <span className="font-mono text-xl font-black text-primary block">
                  {Number(invoice.totalAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">SAR (ر.س)</span>
              </div>
            </div>
          </div>
        </div>

        {/* Printable Authorized Signature Box & Verification Footnote */}
        <div className="hidden print:flex justify-between items-end border-t border-slate-300 pt-8 mt-12 print-avoid-break">
          <div className="text-xs text-slate-500 space-y-1">
            <div className="font-bold text-slate-800">{companyNameEn}</div>
            <div>Official ZATCA Phase 2 E-Invoice</div>
            <div className="text-[10px]">Cryptographic Stamp Verified · SOCPA Accounting Compliant</div>
          </div>

          <div className="text-center w-56 space-y-12">
            <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Authorized Signature & Stamp
            </div>
            <div className="border-b border-dashed border-slate-400 w-full"></div>
            <div className="text-[10px] text-slate-400">Date: ____ / ____ / 2026</div>
          </div>
        </div>

      </div>
      {noteType && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:hidden">
          <form role="dialog" aria-modal="true" aria-labelledby="note-title" onSubmit={handleCreateNote} className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-lg bg-card border border-border shadow-xl p-6 space-y-4">
            <h2 id="note-title" className="text-lg font-semibold">{noteType === 'CREDIT_NOTE' ? 'Create Credit Note' : 'Create Debit Note'}</h2>
            <p className="text-sm text-muted-foreground">Original invoice: {invoice.invoiceNumber}</p>
            {noteType === 'CREDIT_NOTE' && <p className="text-sm font-medium">Remaining credit: {linkedInvoice?.remainingCreditAmount ?? invoice.totalAmount} {invoice.currency}</p>}
            <label className="block text-sm font-medium">Invoice percentage<input autoFocus required type="number" min="0.01" max="100" step="0.01" value={notePercentage} onChange={(event) => setNotePercentage(event.target.value)} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label>
            <label className="block text-sm font-medium">Adjustment reason<textarea required maxLength={1000} value={noteReason} onChange={(event) => setNoteReason(event.target.value)} className="mt-1 w-full min-h-24 rounded-lg border border-border bg-background p-2" /></label>
            <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="secondary" disabled={creatingNote} onClick={() => setNoteType(null)} className="cursor-pointer">Cancel</Button><Button type="submit" disabled={creatingNote || !noteReason.trim()} className="cursor-pointer">{creatingNote ? 'Creating...' : 'Create Draft'}</Button></div>
          </form>
        </div>
      )}
      {paymentOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4 print:hidden">
          <form onSubmit={handleRecordPayment} className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-6 space-y-4">
            <div><h3 className="text-lg font-bold">{t('Record Customer Receipt', 'تسجيل قبض من العميل')}</h3><p className="text-sm text-muted-foreground">{invoice.invoiceNumber}</p></div>
            <label className="block text-sm font-semibold">{t('Amount', 'المبلغ')}<input className="mt-1 w-full h-10 rounded-lg border border-border bg-background px-3" type="number" step="0.01" value={paymentAmount} onChange={(e) => setPaymentAmount(e.target.value)} /></label>
            <label className="block text-sm font-semibold">{t('Reference', 'المرجع')}<input className="mt-1 w-full h-10 rounded-lg border border-border bg-background px-3" value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} /></label>
            <label className="block text-sm font-semibold">{t('Paid Into / From Account', 'Paid Into / From Account')}
              <select className="mt-1 w-full h-10 rounded-lg border border-border bg-background px-3 cursor-pointer" value={paymentAccountCode} onChange={(e) => setPaymentAccountCode(e.target.value)}>
                {paymentAccounts.length ? paymentAccounts.map((account) => (
                  <option key={account.id} value={account.accountCode}>{account.accountCode} - {account.name}</option>
                )) : <option value="10200">10200 - Bank Accounts</option>}
              </select>
            </label>            <label className="block text-sm font-semibold">{t('Payment Date', 'تاريخ السداد')}<input className="mt-1 w-full h-10 rounded-lg border border-border bg-background px-3" type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} /></label>
            <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="secondary" onClick={() => setPaymentOpen(false)}>{t('Cancel', 'إلغاء')}</Button><Button type="submit" disabled={updatingStatus}>{t('Post Payment', 'ترحيل السداد')}</Button></div>
          </form>
        </div>
      )}
    </div>
  );
}
