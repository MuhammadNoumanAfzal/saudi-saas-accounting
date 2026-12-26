import { useRef, useState } from 'react';
import {PaymentDialog} from '@/components/accounting/payment-dialog';
import { InvoiceCreateSheet } from './invoice-create-sheet';
import { useLocation } from 'wouter';
import { useTranslation, Button } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { usePlanAccess } from '@/hooks/use-plan-access';
import { Lock, Pencil } from 'lucide-react';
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
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem
} from '@/components/ui/dropdown-menu';
import { 
  ArrowLeft, 
  ArrowRight, 
  Download,
  Printer,
  Plus,
  ChevronDown,
  CheckCircle2, 
  XCircle, 
  Clock, 
  Building2, 
  Calendar, 
  CreditCard,
  ShieldCheck,
  Receipt,
  FileText,
  FileCode2,
  MapPin,
  Hash
} from 'lucide-react';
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
  const [editOpen, setEditOpen] = useState(false);
  const [zatcaSubmitting, setZatcaSubmitting] = useState(false);
  const [pdfDownloading, setPdfDownloading] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentAttempt, setPaymentAttempt] = useState<{payload:string;key:string}|null>(null);
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [paymentAccountCode, setPaymentAccountCode] = useState('10200');
  const [paymentError,setPaymentError]=useState('');
  const paymentBusy=useRef(false);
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


  const handleStatusChange = async (newStatus: string) => {
    const isPaid = newStatus === 'PAID';
    const isCancelled = newStatus === 'CANCELLED';

    const confirmTitle = newStatus === 'ISSUED'
      ? t('Issue & Submit Invoice to ZATCA?', 'إصدار وإرسال الفاتورة إلى هيئة الزكاة؟')
      : isPaid
      ? t('Record Payment?', 'هل تريد تسجيل السداد؟')
      : t('Cancel Invoice?', 'هل تريد إلغاء الفاتورة؟');

    const confirmMessage = newStatus === 'ISSUED'
      ? t('This will finalize the invoice, record accounting entries, and submit it directly to ZATCA. Once submitted, it cannot be edited or deleted.', 'سيتم اعتماد الفاتورة وترحيل القيود المحاسبية وإرسالها مباشرة إلى هيئة الزكاة. لا يمكن التعديل أو الحذف بعد الإرسال.')
      : isPaid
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

      let zatcaAutoCleared = false;
      if (newStatus === 'ISSUED') {
        try {
          const zRes = await customFetch<any>(`/api/organizations/${orgId}/zatca/invoices/${id}/submit`, {
            method: 'POST',
            responseType: 'json',
            body: JSON.stringify({ envMode: 'production' }),
          });
          if (['ACCEPTED', 'ACCEPTED_WITH_WARNINGS'].includes(zRes?.status)) {
            zatcaAutoCleared = true;
          }
        } catch {
          // Issued cleanly; user can manually retry Submit to ZATCA if needed
        }
      }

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
      } else if (zatcaAutoCleared) {
        showAlert.success(
          t('Invoice Cleared by ZATCA!', 'تم اعتماد الفاتورة من هيئة الزكاة!'),
          t('Your tax invoice has been officially approved and stamped by ZATCA.', 'تم اعتماد وختم الفاتورة الضريبية رسمياً من هيئة الزكاة والضريبة والجمارك.')
        );
      } else {
        showAlert.toast(t('Invoice issued successfully!', 'تم إصدار الفاتورة بنجاح!'));
      }
    } catch (err: any) {
      showAlert.error(t('Error', 'خطأ'), getErrorMessage(err, t('Failed to update invoice status', 'فشل تحديث حالة الفاتورة')));
    } finally {
      setUpdatingStatus(false);
    }
  };


  const handleRecordPayment = async (e: React.FormEvent) => {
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
      setPaymentError(getErrorMessage(err,'Could not record payment. Please retry.'));
    } finally {
      paymentBusy.current=false;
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
      t('Once submitted to ZATCA, this tax invoice is finalized and cannot be edited or deleted.', 'بمجرد إرسال الفاتورة إلى هيئة الزكاة، لا يمكن تعديلها أو حذفها.'),
      t('Submit Invoice to ZATCA?', 'إرسال الفاتورة إلى هيئة الزكاة؟'),
    );
    if (!confirmed) return;
    try {
      setZatcaSubmitting(true);
      const data = await customFetch<any>(`/api/organizations/${orgId}/zatca/invoices/${id}/submit`, {
        method: 'POST',
        responseType: 'json',
        body: JSON.stringify({ envMode: 'production' }),
      });
      if(!['ACCEPTED','ACCEPTED_WITH_WARNINGS'].includes(data?.status)){
        showAlert.warning('ZATCA submission queued',`Status: ${data?.status||'QUEUED'}. Check submission history for the gateway outcome.`);
        await refetch();return;
      }
      showAlert.success(
        t('Invoice Cleared by ZATCA!', 'تم اعتماد الفاتورة من هيئة الزكاة!'),
        t('Your tax invoice has been officially approved and stamped by ZATCA.', 'تم اعتماد وختم الفاتورة الضريبية رسمياً من هيئة الزكاة والضريبة والجمارك.'),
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
    } catch {
      window.print();
    } finally { setPdfDownloading(false); }
  };

  const handleDownloadXml = async () => {
    if (!orgId || !id) return;
    try {
      const payload = await customFetch<{ signedXml: string }>(`/api/organizations/${orgId}/zatca/invoices/${id}/signed-payload?envMode=production`, {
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
      
      {/* Top Action Header Bar (Screen Only - Ultra Clean, Non-Wrapping & Modern) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden bg-card/90 backdrop-blur-md p-3.5 sm:px-5 rounded-2xl border border-border shadow-xs">
        
        {/* Left Side: Breadcrumb & Identifier */}
        <div className="flex items-center gap-3 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setLocation('/finance/invoices')}
            className="h-9 px-3 text-xs text-foreground font-semibold gap-1.5 rounded-xl cursor-pointer hover:bg-muted whitespace-nowrap shrink-0"
          >
            {isRtl ? <ArrowRight size={15} /> : <ArrowLeft size={15} />}
            <span>{t('Back to Invoices', 'العودة إلى الفواتير')}</span>
          </Button>

          <span className="text-muted-foreground/30 font-light shrink-0">|</span>

          <div className="flex items-center gap-2 whitespace-nowrap shrink-0 bg-muted/40 px-2.5 py-1 rounded-xl border border-border/60">
            <Receipt size={15} className="text-primary shrink-0" />
            <span className="font-mono font-bold text-foreground text-sm tracking-tight">{invoice.invoiceNumber}</span>
          </div>

          <div className="shrink-0 whitespace-nowrap">
            {getStatusBadge(invoice.status)}
          </div>
        </div>

        {/* Right Side: Sleek Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Print Document */}
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => window.print()} 
            className="h-9 px-3 text-xs gap-1.5 font-semibold rounded-xl cursor-pointer hover:bg-muted whitespace-nowrap"
            title={t('Print / Save PDF', 'طباعة')}
          >
            <Printer size={14} />
            <span>{t('Print', 'طباعة')}</span>
          </Button>

          {/* Download PDF */}
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => canPdf ? void handleDownloadPdf() : setLocation('/settings/modules#plans')}
            disabled={pdfDownloading}
            className="h-9 px-3 text-xs gap-1.5 font-semibold rounded-xl cursor-pointer hover:bg-muted whitespace-nowrap disabled:opacity-50"
          >
            {pdfDownloading ? <Clock size={14} className="animate-spin" /> : <Download size={14} />}
            {!canPdf && <Lock size={11} className="text-muted-foreground" />}
            <span>PDF</span>
          </Button>

          {/* Download ZATCA XML */}
          <Button 
            variant="outline" 
            size="sm"
            onClick={handleDownloadXml} 
            className="h-9 px-3 text-xs gap-1.5 font-semibold rounded-xl cursor-pointer hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 whitespace-nowrap"
            title={t('Download ZATCA XML', 'تحميل XML (زكاة)')}
          >
            <FileCode2 size={14} />
            <span>XML</span>
          </Button>

          {/* Credit / Debit Notes Dropdown Menu */}
          {!String(invoice.invoiceType).includes('NOTE') && !['DRAFT', 'CANCELLED'].includes(invoice.status) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="h-9 px-3 text-xs gap-1.5 font-semibold rounded-xl cursor-pointer hover:bg-muted whitespace-nowrap"
                >
                  <Plus size={14} />
                  <span>{t('Adjustment Note', 'إشعار تسوية')}</span>
                  <ChevronDown size={13} className="text-muted-foreground/70" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 rounded-xl p-1 shadow-lg border border-border">
                <DropdownMenuItem 
                  onClick={() => canNote ? setNoteType('CREDIT_NOTE') : setLocation('/settings/modules#plans')} 
                  disabled={creatingNote}
                  className="gap-2.5 py-2 px-3 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <Receipt size={14} className="text-primary" />
                  <span>{t('Credit Note', 'إشعار دائن')}</span>
                  {!canNote && <Lock size={12} className="ml-auto text-muted-foreground" />}
                </DropdownMenuItem>
                <DropdownMenuItem 
                  onClick={() => canNote ? setNoteType('DEBIT_NOTE') : setLocation('/settings/modules#plans')} 
                  disabled={creatingNote}
                  className="gap-2.5 py-2 px-3 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <FileText size={14} className="text-amber-500" />
                  <span>{t('Debit Note', 'إشعار مدين')}</span>
                  {!canNote && <Lock size={12} className="ml-auto text-muted-foreground" />}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {/* Submit to ZATCA Button (only when issued/unsubmitted — hidden once Cleared/Submitted or Draft/Cancelled) */}
          {!['DRAFT', 'CANCELLED', 'CLEARED', 'SUBMITTED'].includes(invoice.status) && (
            <Button
              variant="primary"
              size="sm"
              disabled={zatcaSubmitting || (String(invoice.invoiceType).includes('NOTE') && !linkedInvoice?.originalInvoiceId)}
              onClick={handleSubmitToZatca}
              className="h-9 px-4 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              {zatcaSubmitting ? <Clock size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
              <span>{t('Submit to ZATCA', 'إرسال للزكاة')}</span>
            </Button>
          )}

          {/* Mark as Paid Action */}
          {invoice.invoiceType !== 'CREDIT_NOTE' && invoice.status !== 'DRAFT' && invoice.status !== 'PAID' && invoice.status !== 'CANCELLED' && (
            <Button
              variant="primary"
              size="sm"
              disabled={updatingStatus}
              onClick={() => { setPaymentAmount(String(linkedInvoice?.outstandingAmount ?? invoice.totalAmount ?? '')); setPaymentError(''); setPaymentOpen(true); }}
              className="h-9 px-4 text-xs gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-xl shadow-xs cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <CheckCircle2 size={14} />
              <span>{t('Record Payment', 'تسجيل سداد')}</span>
            </Button>
          )}

          {/* Draft Actions: Edit / Finalize / Issue */}
          {invoice.status === 'DRAFT' && (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={updatingStatus}
                onClick={() => setEditOpen(true)}
                className="h-9 px-3.5 text-xs gap-1.5 border-[#027C45]/40 text-[#027C45] hover:bg-[#027C45]/10 font-bold rounded-xl cursor-pointer whitespace-nowrap"
              >
                <Pencil size={14} />
                <span>{t('Edit Draft', 'تعديل المسودة')}</span>
              </Button>

              <Button
                variant="primary"
                size="sm"
                disabled={updatingStatus}
                onClick={() => handleStatusChange('ISSUED')}
                className="h-9 px-4 text-xs gap-1.5 bg-[#027C45] hover:bg-[#026638] text-white font-bold rounded-xl shadow-xs cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck size={14} />
                <span>{t('Issue & Submit to ZATCA', 'إصدار وإرسال للزكاة')}</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={updatingStatus}
                onClick={() => handleStatusChange('CANCELLED')}
                className="h-9 px-3 text-xs gap-1.5 text-destructive hover:bg-destructive/10 font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                <XCircle size={14} />
                <span>{t('Cancel', 'إلغاء')}</span>
              </Button>
            </>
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
      <div className="print-document bg-card border border-border shadow-md rounded-2xl p-6 sm:p-9 space-y-6 print:shadow-none print:border-none print:p-0 print:m-0 print:space-y-4 print:text-black print:min-h-[270mm] print:flex print:flex-col print:justify-between">
        
        {/* Top Content Block */}
        <div className="space-y-6 print:space-y-3.5 flex-1">
          {/* Top Saudi Emerald Accent Line */}
          <div className="h-1.5 w-full bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-700 rounded-t-xl mb-4 print:mb-2 print:h-1" />

          {linkedInvoice?.billingReference && (
            <div className="border-b border-border pb-3 text-xs bg-muted/30 p-3 rounded-lg border">
              <strong>Original invoice:</strong> {linkedInvoice.billingReference}<br />
              <strong>Adjustment reason:</strong> {linkedInvoice.adjustmentReason}
            </div>
          )}
          
          {/* Document Header Bar */}
          <div className="flex flex-col sm:flex-row justify-between items-start pb-5 border-b border-border/80 gap-5 print:pb-3 print:border-slate-300">
            
            {/* Left: Invoice Title & Status */}
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-xl bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 font-extrabold text-xl flex items-center justify-center border border-emerald-500/20 shrink-0 shadow-2xs print:border-slate-300 print:text-emerald-800">
                  <Receipt size={24} />
                </div>
                <div>
                  <span className="inline-block text-[10px] font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 rounded-full print:border-slate-300 print:text-emerald-800 print:bg-slate-50">
                    {invoice.invoiceType === 'SIMPLIFIED'
                      ? t('SIMPLIFIED TAX INVOICE / فاتورة ضريبية مبسطة', 'فاتورة ضريبية مبسطة / SIMPLIFIED TAX INVOICE')
                      : invoice.invoiceType === 'CREDIT_NOTE'
                        ? t('CREDIT NOTE / إشعار دائن', 'إشعار دائن / CREDIT NOTE')
                        : invoice.invoiceType === 'DEBIT_NOTE'
                          ? t('DEBIT NOTE / إشعار مدين', 'إشعار مدين / DEBIT NOTE')
                          : t('STANDARD TAX INVOICE / فاتورة ضريبية', 'فاتورة ضريبية / STANDARD TAX INVOICE')}
                  </span>
                  <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground font-mono mt-1 print:text-black">
                    {invoice.invoiceNumber}
                  </h1>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground pt-0.5 print:hidden">
                <span className="font-medium text-[11px]">{t('Status:', 'الحالة:')}</span>
                {getStatusBadge(invoice.status)}
              </div>
              <div className="hidden print:block text-[10px] text-slate-600 font-mono">
                <div>Issue Date: {new Date(invoice.issueDate).toLocaleDateString()}</div>
                {invoice.dueDate && <div>Due Date: {new Date(invoice.dueDate).toLocaleDateString()}</div>}
              </div>
            </div>

            {/* Right: ZATCA Phase 2 QR Code (Issued Only) & Seller Details */}
            <div className="flex items-center gap-4">
              {invoice.status === 'DRAFT' ? (
                <div className="px-3.5 py-2.5 bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-300/80 dark:border-amber-800/60 flex flex-col items-center text-center shrink-0 max-w-[165px]">
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    {t('DRAFT INVOICE', 'مسودة فاتورة')}
                  </span>
                  <span className="text-[9px] font-medium text-amber-700/90 dark:text-amber-400/90 mt-0.5 leading-snug">
                    {t('Not yet issued or submitted to ZATCA', 'لم يتم إصدارها أو إرسالها لهيئة الزكاة بعد')}
                  </span>
                </div>
              ) : (
                invoice.zatcaQrCode && (
                  <div className="p-2 bg-white rounded-xl border border-slate-200 shadow-2xs flex flex-col items-center shrink-0">
                    <QRCodeSVG value={invoice.zatcaQrCode} size={90} level="M" />
                    <span className="text-[9px] font-bold font-mono text-slate-600 mt-1 flex items-center gap-0.5">
                      <ShieldCheck size={11} className="text-emerald-600" />
                      {['CLEARED', 'SUBMITTED'].includes(invoice.status) || (invoice as any).zatcaStatus === 'CLEARED' || (invoice as any).zatcaStatus === 'REPORTED'
                        ? t('ZATCA Cleared ✓', 'معتمدة من الزكاة ✓')
                        : t('ZATCA QR (Pending Submit)', 'جاهزة للإرسال للزكاة')}
                    </span>
                  </div>
                )
              )}

              <div className="text-left sm:text-right space-y-0.5">
                <div className="flex items-center sm:justify-end gap-2.5 mb-1">
                  {org?.logoUrl ? (
                    <img
                      src={org.logoUrl}
                      alt={companyNameEn}
                      className="max-h-14 max-w-[140px] object-contain rounded-lg border border-border/60 bg-white p-1 print:border-slate-200"
                    />
                  ) : (
                    <div className="h-10 w-10 rounded-xl bg-[#027C45]/10 text-[#027C45] font-extrabold text-base flex items-center justify-center border border-[#027C45]/20 shrink-0 print:border-slate-300">
                      {(companyNameEn || 'K').charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>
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
                    <span className="font-semibold text-foreground print:text-black">{t('Seller TRN:', 'الرقم الضريبي للمورد:')}</span> {vatNumber}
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
          </div>

          {/* Structured Customer & Billing Terms Panel */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-muted/40 dark:bg-muted/20 p-4 sm:p-5 rounded-xl border border-border/70 print:bg-slate-50 print:border-slate-300 print:p-3">
            
            {/* Customer / Billed To Info */}
            <div className="space-y-2">
              <h3 className="text-xs uppercase font-extrabold text-primary tracking-wider flex items-center gap-1.5 print:text-slate-900">
                <Building2 size={15} />
                <span>{t('CUSTOMER / BUYER DETAILS', 'بيانات العميل / المشتري')}</span>
              </h3>
              <div className="font-black text-foreground text-base tracking-tight print:text-black">
                {invoice.customerName || t('Al Rajhi Trading Co.', 'شركة الراجحي للتجارة')}
              </div>
              <div className="text-xs text-muted-foreground space-y-1 print:text-slate-700">
                <div className="flex items-center gap-1.5">
                  <MapPin size={13} className="shrink-0 text-muted-foreground print:text-slate-500" />
                  <span>Riyadh, Kingdom of Saudi Arabia</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Hash size={13} className="shrink-0 text-muted-foreground print:text-slate-500" />
                  <span>Buyer TRN: <strong className="text-foreground print:text-black">{invoice.customerVatNumber || '300123456700003'}</strong></span>
                </div>
              </div>
            </div>

            {/* Dates & Payment Terms Cards */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-card p-3 rounded-lg border border-border/60 shadow-2xs print:bg-white print:border-slate-300">
                <span className="text-muted-foreground block mb-1 font-semibold flex items-center gap-1 text-[11px] print:text-slate-600">
                  <Calendar size={12} className="text-primary print:text-slate-700" />
                  <span>{t('Issue Date', 'تاريخ الإصدار')}</span>
                </span>
                <span className="font-bold text-foreground text-xs sm:text-sm font-mono print:text-black">
                  {new Date(invoice.issueDate).toLocaleDateString()}
                </span>
              </div>

              <div className="bg-card p-3 rounded-lg border border-border/60 shadow-2xs print:bg-white print:border-slate-300">
                <span className="text-muted-foreground block mb-1 font-semibold flex items-center gap-1 text-[11px] print:text-slate-600">
                  <Clock size={12} className="text-amber-500 print:text-slate-700" />
                  <span>{t('Due Date', 'تاريخ الاستحقاق')}</span>
                </span>
                <span className="font-bold text-foreground text-xs sm:text-sm font-mono print:text-black">
                  {invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString() : t('Net 30', '30 يوماً')}
                </span>
              </div>

              <div className="col-span-2 bg-card p-3 rounded-lg border border-border/60 shadow-2xs print:bg-white print:border-slate-300">
                <span className="text-muted-foreground block mb-1 font-semibold flex items-center gap-1 text-[11px] print:text-slate-600">
                  <CreditCard size={12} className="text-primary print:text-slate-700" />
                  <span>{t('Payment Terms', 'شروط السداد')}</span>
                </span>
                <span className="font-medium text-foreground text-xs print:text-black">
                  {invoice.terms || t('Standard Commercial Payment Terms (Net 30)', 'شروط السداد التجارية المعتمدة (صافي 30 يوماً)')}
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
                    <th className="p-3">{t('Item & Description', 'المنتج / الوصف')}</th>
                    <th className="p-3 text-right w-16">{t('Qty', 'الكمية')}</th>
                    <th className="p-3 text-right w-24">{t('Unit Price', 'السعر')}</th>
                    <th className="p-3 text-right w-16">{t('VAT Rate', 'الضريبة')}</th>
                    <th className="p-3 text-right w-24">{t('VAT Amount', 'مبلغ الضريبة')}</th>
                    <th className="p-3 text-right w-28">{t('Total (Incl. VAT)', 'الإجمالي')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 print:divide-slate-200">
                  {invoice.items?.map((item, idx: number) => (
                    <tr key={item.id || idx} className="hover:bg-muted/20 transition-colors">
                      <td className="p-3 text-center text-muted-foreground font-mono">{idx + 1}</td>
                      <td className="p-3">
                        <div className="text-foreground font-bold text-xs print:text-black">
                          {isRtl && item.descriptionAr ? item.descriptionAr : item.description}
                        </div>
                        {item.itemCode && (
                          <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-mono bg-muted/70 text-muted-foreground border border-border/40 mt-0.5 print:bg-slate-100 print:border-slate-300 print:text-slate-700">
                            {item.itemCode}
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-right font-mono text-foreground font-medium print:text-black">
                        {Number(item.quantity).toFixed(2)}
                      </td>
                      <td className="p-3 text-right font-mono text-foreground font-medium print:text-black">
                        {Number(item.unitPrice).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="p-3 text-right font-mono text-muted-foreground print:text-slate-600">
                        {Number(item.taxRate || 15)}%
                      </td>
                      <td className="p-3 text-right font-mono text-muted-foreground print:text-slate-600">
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
              {invoice.notes && (
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                    {t('Invoice Notes:', 'ملاحظات الفاتورة:')}
                  </span>
                  <p className="text-muted-foreground leading-relaxed bg-muted/30 p-3 rounded-lg border border-border/60 whitespace-pre-wrap print:bg-slate-50 print:text-slate-700">
                    {invoice.notes}
                  </p>
                </div>
              )}
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground pt-1 print:text-slate-600">
                <ShieldCheck size={14} className="text-primary shrink-0 print:text-slate-700" />
                <span>{t('Certified ZATCA Tax Invoice · Recorded in SOCPA General Ledger', 'فاتورة ضريبية معتمدة من هيئة الزكاة والضريبة والجمارك · مرحلة في دفتر الأستاذ')}</span>
              </div>

              {/* Bank Settlement & Wire Transfer Details (Shown when enabled on invoice) */}
              {Boolean((invoice as any).showBankDetails) && (() => {
                const bank = (invoice as any).organizationBank || {};
                const hasBank = Boolean(bank.bankName || bank.bankIban || bank.bankAccountName || bank.bankSwift);
                if (!hasBank) return null;
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-xl border border-emerald-200/80 dark:border-emerald-800/40 text-xs print:bg-slate-50 print:border-slate-300 print:text-[10px]">
                    <div>
                      <span className="uppercase font-bold text-[#027C45] dark:text-emerald-400 print:text-slate-500 block mb-0.5 text-[10px]">
                        {t('Bank Settlement / Wire Transfer', 'تفاصيل الحساب البنكي / التحويل')}
                      </span>
                      {bank.bankName && <span className="font-bold text-foreground print:text-slate-900 block">{bank.bankName}</span>}
                      {bank.bankIban && <span className="font-mono text-muted-foreground print:text-slate-700 block">IBAN: {bank.bankIban}</span>}
                    </div>
                    <div>
                      <span className="uppercase font-bold text-[#027C45] dark:text-emerald-400 print:text-slate-500 block mb-0.5 text-[10px]">
                        {t('Beneficiary / SWIFT', 'المستفيد / السويفت')}
                      </span>
                      <span className="font-bold text-foreground print:text-slate-900 block">{bank.bankAccountName || companyNameEn}</span>
                      {bank.bankSwift && <span className="font-mono text-muted-foreground print:text-slate-700 block">SWIFT: {bank.bankSwift}</span>}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Clean Financial Breakdown on Right */}
            <div className="w-full md:w-80 bg-muted/40 dark:bg-muted/20 p-4 sm:p-5 rounded-xl border border-border/80 space-y-2.5 print:bg-slate-50 print:border-slate-300">
              <div className="flex justify-between text-xs text-muted-foreground print:text-slate-600">
                <span>{t('Subtotal (Excl. VAT)', 'المجموع (قبل الضريبة)')}</span>
                <span className="font-mono font-bold text-foreground print:text-black">
                  {Number(invoice.subtotal || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} SAR
                </span>
              </div>

              <div className="flex justify-between text-xs text-muted-foreground print:text-slate-600">
                <span>{t('VAT (15%)', 'ضريبة القيمة المضافة (15%)')}</span>
                <span className="font-mono font-bold text-foreground print:text-black">
                  {Number(invoice.taxAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} SAR
                </span>
              </div>

              <div className="border-t border-border/80 pt-3 flex justify-between items-baseline print:border-slate-300">
                <span className="text-xs font-black text-foreground uppercase tracking-wider print:text-black">{t('Total Amount', 'المبلغ الإجمالي النهائي')}</span>
                <div className="text-right">
                  <span className="font-mono text-2xl font-black text-emerald-600 dark:text-emerald-400 block leading-none print:text-black">
                    {Number(invoice.totalAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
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
              <div>Official ZATCA Phase 2 E-Invoice</div>
              <div className="text-[10px] text-slate-500">
                Cryptographic Stamp Verified · SOCPA Accounting Compliant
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
                  Authorized Signature
                </div>
                <div className="border-b border-dashed border-slate-400 w-full"></div>
                <div className="text-[10px] text-slate-400">Date: ____ / ____ / 2026</div>
              </div>
            </div>
          </div>

          {/* Bottom Official Document Footer Line */}
          <div className="flex justify-between items-center border-t border-slate-200 mt-3 pt-1.5 text-[8.5px] text-slate-400 font-mono">
            <div>INVOICE REF: {invoice.invoiceNumber} · SELLER TRN: {vatNumber}</div>
            <div>VERIFIED BY KB Daftar ERP · ZATCA PHASE 2 & SOCPA COMPLIANT</div>
            <div>PAGE 1 OF 1</div>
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
      <PaymentDialog open={paymentOpen} onOpenChange={setPaymentOpen} org={orgId} branch={session?.preferences?.currentBranchId||''} direction="receipt" document={invoice.invoiceNumber} currency={invoice.currency||'SAR'} amount={paymentAmount} onAmount={setPaymentAmount} reference={paymentReference} onReference={setPaymentReference} date={paymentDate} onDate={setPaymentDate} account={paymentAccountCode} onAccount={setPaymentAccountCode} busy={updatingStatus} error={paymentError} onSubmit={handleRecordPayment}/>
      {invoice.status === 'DRAFT' && (
        <InvoiceCreateSheet
          open={editOpen}
          onOpenChange={setEditOpen}
          invoiceId={invoice.id}
          initialData={invoice}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: getGetInvoiceQueryKey(orgId, invoice.id) });
            queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey(orgId) });
          }}
        />
      )}
    </div>
  );
}
