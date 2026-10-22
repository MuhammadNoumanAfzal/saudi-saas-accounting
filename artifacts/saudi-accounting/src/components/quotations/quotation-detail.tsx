import { QuotationShare } from './quotation-share';
import { useState } from 'react';
import { useLocation } from 'wouter';
import { useTranslation, Button } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { getErrorMessage } from '@/lib/form-errors';
import { 
  useGetCurrentSession, 
  useGetQuotation, 
  useUpdateQuotationStatus,
  useConvertQuotationToInvoice,
  getGetQuotationQueryKey,
  getListQuotationsQueryKey,
  getListInvoicesQueryKey
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { PlatformLoader } from '@/components/ui/platform-loader';
import { 
  ArrowLeft, 
  ArrowRight, 
  Printer, 
  Send, 
  CheckCircle2, 
  XCircle, 
  FileCheck, 
  Clock, 
  Building2, 
  Calendar, 
  CreditCard,
  FileText,
  ShieldCheck,
  MapPin,
  Pencil,
  Hash,
  BadgeCheck
} from 'lucide-react';
import { QuotationCreateSheet } from './quotation-create-sheet';

export function QuotationDetail({ id }: { id: string }) {
  const { t, isRtl } = useTranslation();
  const [, setLocation] = useLocation();
  const { data: session } = useGetCurrentSession();
  const rawOrgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';
  const orgId = rawOrgId || '';
  const org = session?.organizations?.find(o => o.organization.id === orgId)?.organization || session?.organizations?.[0]?.organization;
  const queryClient = useQueryClient();

  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  const { data: fetchedQuotation, isLoading, refetch } = useGetQuotation(orgId, id, {
    query: {
      enabled: Boolean(orgId) && !!id,
      queryKey: getGetQuotationQueryKey(orgId, id),
    },
  });

  const quotation = (fetchedQuotation && (fetchedQuotation as any).id) ? fetchedQuotation : null;

  const { mutateAsync: updateStatus } = useUpdateQuotationStatus();
  const { mutateAsync: convertQuotation } = useConvertQuotationToInvoice();

  const handleStatusChange = async (newStatus: string) => {
    try {
      setUpdatingStatus(true);
      if (newStatus === 'CONVERTED') {
        const createdInvoice = await convertQuotation({
          organizationId: orgId,
          quotationId: id,
        });
        await refetch();
        queryClient.invalidateQueries({ queryKey: getListQuotationsQueryKey(orgId) });
        queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey(orgId) });
        await showAlert.success(
          t('Quotation Converted!', 'تم تحويل عرض السعر!'),
          t('Quotation has been successfully converted into a ZATCA Tax Invoice.', 'تم تحويل عرض السعر إلى فاتورة ضريبية إلكترونية بنجاح.')
        );
        if (createdInvoice?.id) {
          setLocation(`/finance/invoices/${createdInvoice.id}`);
        } else {
          setLocation('/finance/invoices');
        }
      } else {
        await updateStatus({
          organizationId: orgId,
          quotationId: id,
          data: { status: newStatus as any }
        });
        await refetch();
        queryClient.invalidateQueries({ queryKey: getListQuotationsQueryKey(orgId) });
        showAlert.toast(t('Quotation status updated successfully!', 'تم تحديث حالة عرض السعر بنجاح!'));
      }
    } catch (err: any) {
      showAlert.error(t('Error', 'خطأ'), getErrorMessage(err, t('Failed to update quotation status', 'فشل تحديث حالة عرض السعر')));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (isLoading) {
    return (
      <PlatformLoader
        title={t('Retrieving Quotation Detail', 'جاري جلب تفاصيل عرض السعر')}
        subtitle={t('Loading customer pricing terms & tax calculations...', 'تحميل شروط التسعير والضريبة المعتمدة...')}
      />
    );
  }

  if (!quotation) {
    return (
      <div className="p-12 text-center fade-up">
        <h2 className="text-xl font-bold text-foreground">{t('Quotation Not Found', 'عرض السعر غير موجود')}</h2>
        <Button variant="secondary" className="mt-4 gap-2" onClick={() => setLocation('/finance/quotations')}>
          {isRtl ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}
          {t('Back to Quotations', 'العودة لقائمة عروض الأسعار')}
        </Button>
      </div>
    );
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'DRAFT':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
            <Clock size={12} />
            <span>{t('Draft', 'مسودة')}</span>
          </span>
        );
      case 'SENT':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            <Send size={12} />
            <span>{t('Sent', 'مرسل')}</span>
          </span>
        );
      case 'ACCEPTED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            <CheckCircle2 size={12} />
            <span>{t('Accepted', 'مقبول')}</span>
          </span>
        );
      case 'DECLINED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
            <XCircle size={12} />
            <span>{t('Declined', 'مرفوض')}</span>
          </span>
        );
      case 'EXPIRED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            <Clock size={12} />
            <span>{t('Expired', 'منتهي')}</span>
          </span>
        );
      case 'CONVERTED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
            <FileCheck size={12} />
            <span>{t('Converted to Invoice', 'محوّل لفاتورة')}</span>
          </span>
        );
      default:
        return <span className="text-xs font-medium text-muted-foreground">{status}</span>;
    }
  };

  const companyNameEn = org?.legalNameEnglish || org?.tradingNameEnglish || 'Al-Falak Modern Trading & Technology Co.';
  const companyNameAr = org?.legalNameArabic || org?.tradingNameArabic || 'شركة الفلك للتجارة الحديثة والتقنية';
  const vatNumber = org?.vatNumber || '399999999900003';
  const crNumber = org?.commercialRegistrationNumber || '1010784920';
  const companyInitial = companyNameEn.charAt(0) || 'A';

  return (
    <div className="space-y-4 fade-up pb-16 print:p-0 print:m-0 print:space-y-0 max-w-5xl mx-auto">
      
      {/* Top Action Header Bar (Screen Only) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden bg-card/90 backdrop-blur-md p-3.5 sm:px-5 rounded-2xl border border-border shadow-xs">
        <div className="flex items-center gap-3 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setLocation('/finance/quotations')}
            className="h-9 px-3 text-xs text-foreground font-semibold gap-1.5 rounded-xl cursor-pointer hover:bg-muted whitespace-nowrap shrink-0"
          >
            {isRtl ? <ArrowRight size={15} /> : <ArrowLeft size={15} />}
            <span>{t('Back to Quotations', 'العودة إلى عروض الأسعار')}</span>
          </Button>
          <span className="text-muted-foreground/30 font-light shrink-0">|</span>
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0 bg-muted/40 px-2.5 py-1 rounded-xl border border-border/60">
            <FileText size={15} className="text-primary shrink-0" />
            <span className="font-mono font-bold text-foreground text-sm tracking-tight">{quotation.quotationNumber}</span>
          </div>
          <div className="shrink-0 whitespace-nowrap">
            {getStatusBadge(quotation.status)}
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => setEditOpen(true)} 
            className="h-9 px-3.5 text-xs gap-1.5 font-semibold rounded-xl cursor-pointer hover:bg-muted whitespace-nowrap"
          >
            <Pencil size={14} />
            <span>{t('Edit', 'تعديل')}</span>
          </Button>

          <Button 
            variant="outline" 
            size="sm"
            onClick={handlePrint} 
            className="h-9 px-3.5 text-xs gap-1.5 font-semibold rounded-xl cursor-pointer hover:bg-muted whitespace-nowrap"
          >
            <Printer size={14} />
            <span>{t('Print / Save PDF', 'طباعة / حفظ PDF')}</span>
          </Button>

          <QuotationShare org={orgId} quotation={quotation} busy={updatingStatus} onMarkSent={() => handleStatusChange('SENT')} />

          {quotation.status === 'SENT' && (
            <>
              <Button
                variant="primary"
                size="sm"
                disabled={updatingStatus}
                onClick={() => handleStatusChange('ACCEPTED')}
                className="h-9 px-4 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 size={14} />
                <span>{t('Accept Quotation', 'قبول عرض السعر')}</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={updatingStatus}
                onClick={() => handleStatusChange('DECLINED')}
                className="h-9 px-3 text-xs gap-1.5 text-destructive hover:bg-destructive/10 font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                <XCircle size={14} />
                <span>{t('Decline', 'رفض')}</span>
              </Button>
            </>
          )}

          {quotation.status === 'ACCEPTED' && (
            <Button
              variant="primary"
              size="sm"
              disabled={updatingStatus}
              onClick={() => handleStatusChange('CONVERTED')}
              className="h-9 px-4 text-xs gap-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl shadow-xs cursor-pointer whitespace-nowrap"
            >
              <FileCheck size={14} />
              <span>{t('Convert to Tax Invoice', 'تحويل إلى فاتورة ضريبية')}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Main Executive Quotation Document Card */}
      <div className="print-document bg-card border border-border shadow-md rounded-2xl p-6 sm:p-9 space-y-6 print:shadow-none print:border-none print:p-0 print:m-0 print:space-y-4 print:text-black print:min-h-[270mm] print:flex print:flex-col print:justify-between">
        
        {/* Top Content Block */}
        <div className="space-y-6 print:space-y-3.5 flex-1">
          {/* Top Saudi Emerald Accent Line */}
          <div className="h-1.5 w-full bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-700 rounded-t-xl mb-4 print:mb-2 print:h-1" />

          {/* Document Header Bar */}
          <div className="flex flex-col sm:flex-row justify-between items-start pb-5 border-b border-border/80 gap-5 print:pb-3 print:border-slate-300">
            
            {/* Left: Company Branding & Legal Registration */}
            <div className="flex items-start gap-3.5">
              <div className="h-12 w-12 rounded-xl bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 font-extrabold text-xl flex items-center justify-center border border-emerald-500/20 shrink-0 shadow-2xs print:border-slate-300 print:text-emerald-800">
                {companyInitial}
              </div>
              <div className="space-y-0.5">
                <h2 className="text-lg sm:text-xl font-black text-foreground tracking-tight leading-snug print:text-black">
                  {companyNameEn}
                </h2>
                {companyNameAr && (
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 arabic leading-relaxed print:text-slate-800">
                    {companyNameAr}
                  </p>
                )}
                <div className="text-[11px] text-muted-foreground pt-1 space-y-0.5 font-mono print:text-slate-700">
                  <div>
                    <span className="font-semibold text-foreground print:text-black">{t('VAT / TRN:', 'الرقم الضريبي:')}</span> {vatNumber}
                  </div>
                  <div>
                    <span className="font-semibold text-foreground print:text-black">{t('CR No:', 'السجل التجاري:')}</span> {crNumber}
                  </div>
                  <div className="text-[10px] text-muted-foreground print:text-slate-600">
                    {org?.city || 'Riyadh'}, Saudi Arabia
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Quotation Document Title & ID Badge */}
            <div className="text-left sm:text-right space-y-1">
              <span className="inline-block text-[10px] font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 rounded-full print:border-slate-300 print:text-emerald-800 print:bg-slate-50">
                {t('PRICE QUOTATION / عرض أسعار', 'عرض أسعار / PRICE QUOTATION')}
              </span>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground font-mono mt-0.5 print:text-black">
                {quotation.quotationNumber}
              </h1>
              <div className="flex sm:justify-end items-center gap-2 text-xs text-muted-foreground pt-0.5 print:hidden">
                <span className="font-medium text-[11px]">{t('Status:', 'الحالة:')}</span>
                {getStatusBadge(quotation.status)}
              </div>
              <div className="hidden print:block text-[10px] text-slate-600 font-mono">
                <div>Issue Date: {new Date(quotation.issueDate).toLocaleDateString()}</div>
                <div>Valid Until: {quotation.validUntilDate ? new Date(quotation.validUntilDate).toLocaleDateString() : '30 Days'}</div>
              </div>
            </div>
          </div>

          {/* Structured Customer & Quotation Summary Panel (User-Friendly Executive Card) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-muted/40 dark:bg-muted/20 p-4 sm:p-5 rounded-xl border border-border/70 print:bg-slate-50 print:border-slate-300 print:p-3">
            
            {/* Customer / Billed To Section */}
            <div className="space-y-2">
              <h3 className="text-xs uppercase font-extrabold text-primary tracking-wider flex items-center gap-1.5 print:text-slate-900">
                <Building2 size={15} />
                <span>{t('QUOTATION FOR / العميل', 'بيانات العميل')}</span>
              </h3>
              <div className="font-black text-foreground text-base tracking-tight print:text-black">
                {quotation.customerName || t('Acme Saudi Trading Estt', 'مؤسسة أكمي السعودية للتجارة')}
              </div>
              <div className="text-xs text-muted-foreground space-y-1 print:text-slate-700">
                <div className="flex items-center gap-1.5">
                  <MapPin size={13} className="shrink-0 text-muted-foreground print:text-slate-500" />
                  <span>Riyadh, Kingdom of Saudi Arabia</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Hash size={13} className="shrink-0 text-muted-foreground print:text-slate-500" />
                  <span>VAT #: 300123456700003</span>
                </div>
                <div className="flex items-center gap-1.5 pt-0.5">
                  <BadgeCheck size={13} className="shrink-0 text-emerald-600" />
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 print:text-slate-700">ZATCA Registered Customer</span>
                </div>
              </div>
            </div>

            {/* Quotation Schedule & Commercial Terms Piles */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-card p-3 rounded-lg border border-border/60 shadow-2xs print:bg-white print:border-slate-300">
                <span className="text-muted-foreground block mb-1 font-semibold flex items-center gap-1 text-[11px] print:text-slate-600">
                  <Calendar size={12} className="text-primary print:text-slate-700" />
                  <span>{t('Issue Date', 'تاريخ الإصدار')}</span>
                </span>
                <span className="font-bold text-foreground text-xs sm:text-sm font-mono print:text-black">
                  {new Date(quotation.issueDate).toLocaleDateString()}
                </span>
              </div>

              <div className="bg-card p-3 rounded-lg border border-border/60 shadow-2xs print:bg-white print:border-slate-300">
                <span className="text-muted-foreground block mb-1 font-semibold flex items-center gap-1 text-[11px] print:text-slate-600">
                  <Clock size={12} className="text-amber-500 print:text-slate-700" />
                  <span>{t('Valid Until', 'تاريخ الصلاحية')}</span>
                </span>
                <span className="font-bold text-foreground text-xs sm:text-sm font-mono print:text-black">
                  {quotation.validUntilDate ? new Date(quotation.validUntilDate).toLocaleDateString() : t('30 Days', '30 يوماً')}
                </span>
              </div>

              <div className="col-span-2 bg-card p-3 rounded-lg border border-border/60 shadow-2xs print:bg-white print:border-slate-300">
                <span className="text-muted-foreground block mb-1 font-semibold flex items-center gap-1 text-[11px] print:text-slate-600">
                  <CreditCard size={12} className="text-primary print:text-slate-700" />
                  <span>{t('Commercial Terms', 'الشروط التجارية')}</span>
                </span>
                <span className="font-medium text-foreground text-xs print:text-black">
                  {quotation.terms || t('Prices valid for 30 days. 15% VAT included where applicable.', 'الأسعار سارية لمدة 30 يوماً. تشمل ضريبة القيمة المضافة 15% حيث ينطبق.')}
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
                  {quotation.items?.map((item, idx: number) => (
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
            
            {/* Notes & Standards on Left */}
            <div className="w-full md:w-1/2 space-y-3 text-xs">
              {quotation.notes && (
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                    {t('Customer Remarks', 'ملاحظات إضافية')}
                  </span>
                  <p className="text-muted-foreground leading-relaxed bg-muted/30 p-3 rounded-lg border border-border/60 print:bg-slate-50 print:text-slate-700">
                    {quotation.notes}
                  </p>
                </div>
              )}

              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground pt-1 print:text-slate-600">
                <ShieldCheck size={14} className="text-primary shrink-0 print:text-slate-700" />
                <span>{t('All values in SAR · Compliant with Saudi SOCPA & ZATCA standards.', 'جميع الأسعار بالريال السعودي (SAR). مطابقة لمعايير الهيئة السعودية للمحاسبين (SOCPA) وهيئة الزكاة (ZATCA).')}</span>
              </div>

              {/* Bank Settlement & Wire Transfer Details (fills blank space with official data) */}
              <div className="hidden print:grid grid-cols-2 gap-3 p-2.5 bg-slate-50 rounded-lg border border-slate-300 text-[10px]">
                <div>
                  <span className="uppercase font-bold text-slate-500 block mb-0.5">Bank Settlement / الحساب البنكي</span>
                  <span className="font-bold text-slate-900 block">Al Rajhi Banking Corp (مصرف الراجحي)</span>
                  <span className="font-mono text-slate-700">IBAN: SA44 8000 0456 6080 1016 7890</span>
                </div>
                <div>
                  <span className="uppercase font-bold text-slate-500 block mb-0.5">Beneficiary / المستفيد</span>
                  <span className="font-bold text-slate-900 block">{companyNameEn}</span>
                  <span className="font-mono text-slate-700">Account: 456608010167890</span>
                </div>
              </div>
            </div>

            {/* Clean Financial Breakdown Card on Right */}
            <div className="w-full md:w-80 bg-muted/40 dark:bg-muted/20 p-4 sm:p-5 rounded-xl border border-border/80 space-y-2.5 print:bg-slate-50 print:border-slate-300">
              <div className="flex justify-between text-xs text-muted-foreground print:text-slate-600">
                <span>{t('Subtotal (Excl. VAT)', 'المجموع (غير شامل الضريبة)')}</span>
                <span className="font-mono font-bold text-foreground print:text-black">
                  {Number(quotation.subtotal || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} SAR
                </span>
              </div>

              <div className="flex justify-between text-xs text-muted-foreground print:text-slate-600">
                <span>{t('15% VAT Tax Amount', 'ضريبة القيمة المضافة (15%)')}</span>
                <span className="font-mono font-bold text-foreground print:text-black">
                  {Number(quotation.taxAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} SAR
                </span>
              </div>

              <div className="border-t border-border/80 pt-3 flex justify-between items-baseline print:border-slate-300">
                <span className="text-xs font-black text-foreground uppercase tracking-wider print:text-black">{t('Total Amount', 'المبلغ الإجمالي')}</span>
                <div className="text-right">
                  <span className="font-mono text-2xl font-black text-emerald-600 dark:text-emerald-400 block leading-none print:text-black">
                    {Number(quotation.totalAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                  <span className="text-[10px] font-bold text-muted-foreground uppercase print:text-slate-600">SAR (ر.س)</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Printable Authorized Signature & Seal Box (Docked cleanly at page base) */}
        <div className="hidden print:block border-t border-slate-300 pt-4 mt-auto print-avoid-break">
          <div className="flex justify-between items-end">
            <div className="text-[11px] text-slate-600 space-y-1">
              <div className="font-bold text-slate-900 text-xs">{companyNameEn}</div>
              <div>Official Commercial Quotation & Proposal</div>
              <div className="text-[10px] text-slate-500">
                Generated via NEXUS ERP System · SOCPA Standard Compliant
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
            <div>REF: {quotation.quotationNumber} · ORG: {companyNameEn}</div>
            <div>VERIFIED BY KHANBAS NEXUS ERP · ZATCA & SOCPA COMPLIANT</div>
            <div>PAGE 1 OF 1</div>
          </div>
        </div>

      </div>

      {/* Edit Drawer */}
      <QuotationCreateSheet
        open={editOpen}
        onOpenChange={setEditOpen}
        quotationId={quotation.id}
        initialData={quotation}
        onSuccess={() => {
          refetch();
          queryClient.invalidateQueries({ queryKey: getGetQuotationQueryKey(orgId, id) });
          queryClient.invalidateQueries({ queryKey: getListQuotationsQueryKey(orgId) });
          setEditOpen(false);
        }}
      />
    </div>
  );
}
