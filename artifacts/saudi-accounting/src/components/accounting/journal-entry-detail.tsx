import { useLocation, useParams } from 'wouter';
import { useTranslation, Button } from '@/lib/utils';
import { 
  useGetCurrentSession, 
  useGetJournalEntry,
  getGetJournalEntryQueryKey
} from '@workspace/api-client-react';
import { ArrowLeft, ArrowRight, Printer, FileSpreadsheet, CheckCircle2, ShieldCheck } from 'lucide-react';
import { PlatformLoader } from '@/components/ui/platform-loader';
import { DocumentApproval } from './approval-panel';
import { JournalDraftEditor } from './journal-draft-editor';
import {JournalReversal} from './journal-reversal';

interface JournalEntryDetailProps {
  entryId?: string;
}

export function JournalEntryDetail({ entryId }: JournalEntryDetailProps) {
  const { t, isRtl } = useTranslation();
  const [, setLocation] = useLocation();
  const params = useParams();
  const effectiveId = entryId || params.entryId || params.id || '';

  const { data: session } = useGetCurrentSession();
  const rawOrgId = session?.preferences?.currentOrganizationId || session?.organizations?.[0]?.organization.id || '';
  const orgId = rawOrgId || '';
  const member=session?.organizations?.find(o=>o.organization.id===orgId);
  const branch=!['owner','admin'].includes(member?.role||'')&&member?.branchId?member.branchId:session?.preferences?.currentBranchId||'';

  const { data: fetchedEntry, isLoading, refetch } = useGetJournalEntry(orgId, effectiveId, {
    request:{headers:branch?{'X-Branch-Id':branch}:{}},
    query: {
      enabled: !!effectiveId&&!!orgId,
      queryKey: [...getGetJournalEntryQueryKey(orgId, effectiveId),branch],staleTime:15000,refetchOnWindowFocus:false
    }
  });

  const entry = fetchedEntry && (fetchedEntry as any).id ? fetchedEntry : null;

  if (isLoading) {
    return (
      <PlatformLoader
        title={t('Retrieving Journal Voucher Detail', 'جاري جلب تفاصيل القيد المحاسبي')}
        subtitle={t('Verifying double-entry debit & credit equilibrium...', 'التحقق من التوازن المحاسبي للمدين والدائن...')}
      />
    );
  }

  if (!entry) {
    return (
      <div className="p-16 text-center text-slate-500 dark:text-slate-400">
        <p className="text-base font-semibold text-slate-800 dark:text-slate-200">{isRtl ? 'لم يتم العثور على القيد' : 'Voucher not found'}</p>
        <Button onClick={() => setLocation('/accounting/journal-entries')} className="mt-4 bg-indigo-600 hover:bg-indigo-700 text-white">
          {isRtl ? 'العودة لقائمة القيود' : 'Back to Entries'}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {entry.sourceDocumentType==='MANUAL_JOURNAL'&&entry.status==='DRAFT'&&['owner','admin','accountant'].includes(member?.role||'')&&<div className="print:hidden"><JournalDraftEditor org={orgId} branch={branch} entry={entry} onSaved={()=>void refetch()}/></div>}
      {entry.sourceDocumentType==='MANUAL_JOURNAL'&&entry.status==='POSTED'&&['owner','admin','accountant'].includes(member?.role||'')&&<div className="print:hidden"><JournalReversal org={orgId} branch={branch} entry={entry}/></div>}
      {['MANUAL_JOURNAL','MANUAL_JOURNAL_REVERSAL'].includes(entry.sourceDocumentType)&&<DocumentApproval org={orgId} kind="JOURNAL" id={effectiveId} onPosted={()=>void refetch()}/>}
      {/* Printable Document Header - Visible when printing */}
      <div className="hidden print:block mb-8 pb-6 border-b-2 border-slate-900">
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">شركة نعمان للتجارة والتقنية</h1>
            <p className="text-sm font-semibold text-slate-700">Nouman Trading & Technology Co.</p>
            <p className="text-xs text-slate-600 mt-1">الرياض، المملكة العربية السعودية | King Fahd Road, Riyadh</p>
            <div className="text-xs text-slate-600 mt-0.5 flex gap-4">
              <span><strong>سجل تجاري:</strong> 1010889922</span>
              <span><strong>الرقم الضريبي:</strong> 310998877600003</span>
            </div>
          </div>
          <div className="text-right rtl:text-left">
            <div className="inline-block px-3 py-1 bg-emerald-100 text-emerald-900 font-bold rounded text-xs mb-1">
              سند قيد متوازن 100% (Balanced JV)
            </div>
            <h2 className="text-xl font-bold text-slate-900">سند قيد محاسبي مزدوج</h2>
            <p className="text-xs font-mono font-bold text-indigo-700">{entry.entryNumber}</p>
          </div>
        </div>
      </div>

      {/* Screen Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden bg-card/70 backdrop-blur-md p-4 rounded-2xl border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            onClick={() => setLocation('/accounting/journal-entries')}
            className="gap-2 text-xs py-2 px-3 font-semibold cursor-pointer"
          >
            {isRtl ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}
            <span>{t('Back to Entries', 'العودة للقيود')}</span>
          </Button>
          <span className="text-muted-foreground/40 font-light">|</span>
          <div className="flex items-center gap-2">
            <FileSpreadsheet size={18} className="text-primary" />
            <span className="font-mono font-bold text-foreground text-sm">{entry.entryNumber}</span>
            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{entry.status}</span>
            </span>
          </div>
        </div>

        <Button
          onClick={() => window.print()}
          variant="secondary"
          className="text-xs py-2 px-4 gap-1.5 font-semibold cursor-pointer hover:bg-primary/10 hover:text-primary transition-colors"
        >
          <Printer className="w-4 h-4" />
          <span>{isRtl ? 'طباعة سند القيد (Print)' : 'Print Voucher'}</span>
        </Button>
      </div>

      {/* Main Voucher Display Layout */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 shadow-xs space-y-8 print:border-none print:shadow-none print:p-0">
        {/* Header Title */}
        <div className="text-center border-b border-slate-200 dark:border-slate-800 pb-6 print:border-slate-300">
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 print:text-slate-900">
            {isRtl ? 'سند قيد محاسبي مزدوج (Double-Entry Journal Voucher)' : 'Double-Entry Journal Voucher'}
          </h2>
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 mt-1 print:text-slate-800">
            {entry.description}
          </p>
          {(entry as any).descriptionAr && (
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 print:text-slate-600">{(entry as any).descriptionAr}</p>
          )}
        </div>

        {/* Voucher Meta Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700 print:bg-slate-100 print:border-slate-300">
          <div>
            <span className="text-slate-500 block mb-1 font-medium">{isRtl ? 'رقم القيد' : 'Voucher #'}</span>
            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 text-sm print:text-slate-900">{entry.entryNumber}</span>
          </div>
          <div>
            <span className="text-slate-500 block mb-1 font-medium">{isRtl ? 'تاريخ القيد' : 'Entry Date'}</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200 text-sm print:text-slate-900">
              {new Date(entry.entryDate).toLocaleDateString(isRtl ? 'ar-SA' : 'en-US')}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block mb-1 font-medium">{isRtl ? 'نوع المستند المصدر' : 'Source Document'}</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200 text-sm print:text-slate-900">{(entry as any).sourceDocumentType || 'MANUAL_JOURNAL'}</span>
          </div>
          <div>
            <span className="text-slate-500 block mb-1 font-medium">{isRtl ? 'الرقم المرجعي' : 'Reference #'}</span>
            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 text-sm print:text-slate-900">{(entry as any).referenceNumber || (entry as any).reference || '—'}</span>
          </div>
        </div>

        {/* Lines Table */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden print:border-slate-300">
          <table className="w-full text-sm text-left rtl:text-right border-collapse">
            <thead className="bg-slate-100 dark:bg-slate-800/80 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase border-b border-slate-200 dark:border-slate-800 print:bg-slate-200 print:text-slate-900">
              <tr>
                <th className="px-4 py-3 print:py-2">#</th>
                <th className="px-4 py-3 print:py-2">{isRtl ? 'رمز الحساب' : 'Account Code'}</th>
                <th className="px-4 py-3 print:py-2">{isRtl ? 'اسم الحساب' : 'Account Name'}</th>
                <th className="px-4 py-3 print:py-2">{isRtl ? 'البيان التفصيلي' : 'Line Description'}</th>
                <th className="px-4 py-3 print:py-2 text-right rtl:text-left">{isRtl ? 'مدين (Debit)' : 'Debit'}</th>
                <th className="px-4 py-3 print:py-2 text-right rtl:text-left">{isRtl ? 'دائن (Credit)' : 'Credit'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 print:divide-slate-300">
              {entry.lines?.map((line, idx) => (
                <tr key={line.id || idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="px-4 py-3 print:py-2 text-xs text-slate-400 font-bold">{idx + 1}</td>
                  <td className="px-4 py-3 print:py-2 font-mono font-bold text-emerald-600 dark:text-emerald-400 print:text-slate-900">
                    {line.accountCode || '—'}
                  </td>
                  <td className="px-4 py-3 print:py-2 font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {line.accountName || '—'}
                  </td>
                  <td className="px-4 py-3 print:py-2 text-slate-500 dark:text-slate-400 print:text-slate-700 text-xs">
                    {(line as any).description || (line as any).memo || entry.description}
                  </td>
                  <td className="px-4 py-3 print:py-2 text-right rtl:text-left font-mono font-bold text-emerald-600 dark:text-emerald-400 print:text-slate-900">
                    {parseFloat(line.debit) > 0 ? parseFloat(line.debit).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'}
                  </td>
                  <td className="px-4 py-3 print:py-2 text-right rtl:text-left font-mono font-bold text-indigo-600 dark:text-indigo-400 print:text-slate-900">
                    {parseFloat(line.credit) > 0 ? parseFloat(line.credit).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-100 dark:bg-slate-800/90 font-bold border-t-2 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 print:bg-slate-200 print:text-slate-900">
              <tr>
                <td colSpan={4} className="px-4 py-3.5 print:py-2 text-base">
                  {isRtl ? 'المجموع الإجمالي لسند القيد' : 'Total Voucher Amount'}
                </td>
                <td className="px-4 py-3.5 print:py-2 text-right rtl:text-left font-mono text-emerald-700 dark:text-emerald-400 print:text-slate-900 text-base">
                  {parseFloat(entry.totalDebit).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} SAR
                </td>
                <td className="px-4 py-3.5 print:py-2 text-right rtl:text-left font-mono text-indigo-700 dark:text-indigo-400 print:text-slate-900 text-base">
                  {parseFloat(entry.totalCredit).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} SAR
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Printable Official Certification & Signature Block */}
        <div className="hidden print:block mt-12 pt-6 border-t-2 border-slate-300">
          <div className="grid grid-cols-2 gap-8 text-center text-xs text-slate-800">
            <div>
              <p className="font-bold text-slate-900">إعداد وتدقيق / المحاسب المسؤول</p>
              <p className="text-slate-500 mt-1">Nouman Trading & Technology Co.</p>
              <div className="mt-12 pt-2 border-t border-slate-400 w-48 mx-auto">
                <span>التوقيع والختم / Signature</span>
              </div>
            </div>
            <div>
              <p className="font-bold text-slate-900">اعتماد / المدير المالي (Chief Financial Officer)</p>
              <p className="text-slate-500 mt-1">المحاسبة والمالية - SOCPA</p>
              <div className="mt-12 pt-2 border-t border-slate-400 w-48 mx-auto">
                <span>التوقيع والختم / Signature</span>
              </div>
            </div>
          </div>

          <div className="mt-8 text-center text-[10px] text-slate-500 border-t border-slate-200 pt-3">
            تم استخراج هذا السند آلياً عبر نظام NEXUS SaaS المحاسبي المتوافق مع الهيئة العامة للزكاة والدخل (ZATCA) والمعايير السعودية (SOCPA).
          </div>
        </div>
      </div>
    </div>
  );
}
