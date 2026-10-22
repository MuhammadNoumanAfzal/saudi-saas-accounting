import { useState } from 'react';
import { useTranslation } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import type { PartyDetail } from '@workspace/api-client-react';
import { 
  Building2, User, CreditCard, ShieldCheck, Phone, Mail, Globe, 
  FileText, CheckCircle2, Copy, Check, ExternalLink, Calendar, MapPin
} from 'lucide-react';

export function OverviewTab({ data, orgId, isCustomer }: { data: PartyDetail, orgId: string, isCustomer: boolean }) {
  const { t } = useTranslation();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const partyAny = data as any;
  const displayNameEn = partyAny.businessNameEnglish || partyAny.legalNameEnglish || data.displayName || '-';
  const displayNameAr = partyAny.businessNameArabic || partyAny.legalNameArabic || partyAny.arabicName || '';
  const crNumber = partyAny.commercialRegistrationNumber || '';
  const vatNumber = data.vatNumber || '';
  const email = data.primaryEmail || '';
  const phone = data.primaryPhone || '';
  const website = partyAny.website || '';
  const city = data.city || partyAny.city || partyAny.addresses?.[0]?.city || partyAny.addresses?.find((a: any) => a.city)?.city || '-';
  const paymentTerms = data.roles?.[0]?.paymentTerms || 'Net 30';
  const creditLimit = data.roles?.[0]?.creditLimit ? `SAR ${Number(data.roles[0].creditLimit).toLocaleString()}` : '-';

  const copyToClipboard = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    showAlert.toast(t('Copied to clipboard!', 'تم النسخ إلى الحافظة!'), 'success');
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div className="bg-card border border-border rounded-xl shadow-xs overflow-hidden">
      {/* 2-Column Unified Master Specification Layout (Not generic cards) */}
      <div className="grid md:grid-cols-2 md:divide-x md:divide-border rtl:md:divide-x-reverse">
        
        {/* Left Column: Organization & Legal Identity */}
        <div>
          <div className="p-3 px-4.5 bg-muted/30 border-b border-border flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Building2 className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-bold text-foreground uppercase tracking-wide">
              {t('Company & Legal Registration', 'بيانات المنشأة والسجل القانوني')}
            </span>
          </div>

          <div className="divide-y divide-border/40 text-xs">
            {/* Legal Name (En) */}
            <div className="p-3.5 px-4.5 flex items-center justify-between gap-3">
              <span className="text-muted-foreground font-medium shrink-0">{t('Legal Name (En)', 'الاسم (إنجليزي)')}</span>
              <span className="font-semibold text-foreground text-right rtl:text-left">{displayNameEn}</span>
            </div>

            {/* Legal Name (Ar) */}
            {displayNameAr && (
              <div className="p-3.5 px-4.5 flex items-center justify-between gap-3">
                <span className="text-muted-foreground font-medium shrink-0">{t('Legal Name (Ar)', 'الاسم (عربي)')}</span>
                <span className="font-semibold text-foreground text-right rtl:text-left arabic" dir="rtl">{displayNameAr}</span>
              </div>
            )}

            {/* Party Type */}
            <div className="p-3.5 px-4.5 flex items-center justify-between gap-3">
              <span className="text-muted-foreground font-medium shrink-0">{t('Entity Type', 'نوع الكيان')}</span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                <span>{data.partyType === 'organization' ? t('Organization', 'منشأة تجارية') : t('Individual', 'فرد')}</span>
              </span>
            </div>

            {/* VAT Number with copy */}
            <div className="p-3.5 px-4.5 flex items-center justify-between gap-3">
              <span className="text-muted-foreground font-medium shrink-0">{t('VAT Number', 'الرقم الضريبي')}</span>
              {vatNumber ? (
                <button
                  type="button"
                  onClick={() => copyToClipboard(vatNumber, 'vat')}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 font-mono text-xs font-semibold cursor-pointer hover:bg-emerald-500/20 transition-colors"
                  title={t('Click to copy VAT', 'انقر لنسخ الرقم الضريبي')}
                >
                  <CheckCircle2 size={12} className="text-emerald-600 dark:text-emerald-400" />
                  <span>{vatNumber}</span>
                  {copiedKey === 'vat' ? <Check size={11} /> : <Copy size={11} className="opacity-60" />}
                </button>
              ) : (
                <span className="text-muted-foreground">-</span>
              )}
            </div>

            {/* CR Number with copy */}
            <div className="p-3.5 px-4.5 flex items-center justify-between gap-3">
              <span className="text-muted-foreground font-medium shrink-0">{t('CR Number', 'السجل التجاري')}</span>
              {crNumber ? (
                <button
                  type="button"
                  onClick={() => copyToClipboard(crNumber, 'cr')}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-muted text-foreground border border-border font-mono text-xs font-semibold cursor-pointer hover:bg-muted/80 transition-colors"
                  title={t('Click to copy CR', 'انقر لنسخ السجل التجاري')}
                >
                  <span>{crNumber}</span>
                  {copiedKey === 'cr' ? <Check size={11} /> : <Copy size={11} className="opacity-60" />}
                </button>
              ) : (
                <span className="text-muted-foreground">-</span>
              )}
            </div>

            {/* Registered City */}
            <div className="p-3.5 px-4.5 flex items-center justify-between gap-3">
              <span className="text-muted-foreground font-medium shrink-0">{t('City', 'المدينة')}</span>
              <span className="font-semibold text-foreground flex items-center gap-1">
                <MapPin size={12} className="text-muted-foreground" />
                <span>{city}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: Contact & Commercial Details */}
        <div>
          <div className="p-3 px-4.5 bg-muted/30 border-b border-border flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Mail className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-bold text-foreground uppercase tracking-wide">
              {t('Contact & Commercial Terms', 'بيانات الاتصال والشروط التجارية')}
            </span>
          </div>

          <div className="divide-y divide-border/40 text-xs">
            {/* Primary Email */}
            <div className="p-3.5 px-4.5 flex items-center justify-between gap-3">
              <span className="text-muted-foreground font-medium shrink-0">{t('Primary Email', 'البريد الإلكتروني')}</span>
              {email ? (
                <a 
                  href={`mailto:${email}`} 
                  className="inline-flex items-center gap-1.5 text-primary hover:underline font-semibold cursor-pointer truncate max-w-[220px]"
                >
                  <Mail size={12} className="shrink-0" />
                  <span className="truncate">{email}</span>
                </a>
              ) : (
                <span className="text-muted-foreground">-</span>
              )}
            </div>

            {/* Phone */}
            <div className="p-3.5 px-4.5 flex items-center justify-between gap-3">
              <span className="text-muted-foreground font-medium shrink-0">{t('Phone Number', 'رقم الهاتف')}</span>
              {phone ? (
                <a 
                  href={`tel:${phone}`} 
                  className="inline-flex items-center gap-1.5 font-mono font-semibold text-foreground hover:text-primary cursor-pointer"
                >
                  <Phone size={12} className="shrink-0 text-muted-foreground" />
                  <span>{phone}</span>
                </a>
              ) : (
                <span className="text-muted-foreground">-</span>
              )}
            </div>

            {/* Website */}
            <div className="p-3.5 px-4.5 flex items-center justify-between gap-3">
              <span className="text-muted-foreground font-medium shrink-0">{t('Website', 'الموقع الإلكتروني')}</span>
              {website ? (
                <a 
                  href={website} 
                  target="_blank" 
                  rel="noreferrer" 
                  className="inline-flex items-center gap-1.5 text-primary hover:underline font-semibold cursor-pointer truncate max-w-[220px]"
                >
                  <Globe size={12} className="shrink-0" />
                  <span className="truncate">{website}</span>
                  <ExternalLink size={10} className="shrink-0" />
                </a>
              ) : (
                <span className="text-muted-foreground">-</span>
              )}
            </div>

            {/* Payment Terms */}
            <div className="p-3.5 px-4.5 flex items-center justify-between gap-3">
              <span className="text-muted-foreground font-medium shrink-0">{t('Payment Terms', 'شروط الدفع')}</span>
              <span className="px-2 py-0.5 rounded-md bg-muted border border-border text-foreground font-mono text-xs font-semibold">
                {paymentTerms}
              </span>
            </div>

            {/* Credit Limit */}
            <div className="p-3.5 px-4.5 flex items-center justify-between gap-3">
              <span className="text-muted-foreground font-medium shrink-0">{t('Credit Limit', 'الحد الائتماني')}</span>
              <span className="font-mono font-semibold text-foreground">
                {creditLimit}
              </span>
            </div>

            {/* Role & Status Indicator */}
            <div className="p-3.5 px-4.5 flex items-center justify-between gap-3">
              <span className="text-muted-foreground font-medium shrink-0">{t('Relationship', 'نوع العلاقة')}</span>
              <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                <span>{isCustomer ? t('Customer Account', 'حساب عميل') : t('Supplier Account', 'حساب مورد')}</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Optional Notes Section Banner at bottom */}
      {partyAny.notes && (
        <div className="border-t border-border bg-muted/20 p-3.5 px-4.5 flex items-start gap-2.5">
          <FileText size={14} className="text-primary mt-0.5 shrink-0" />
          <div className="text-xs">
            <span className="font-bold text-foreground">{t('Special Instructions & Notes:', 'ملاحظات وتعليمات خاصة:')} </span>
            <span className="text-muted-foreground whitespace-pre-wrap">{partyAny.notes}</span>
          </div>
        </div>
      )}
    </div>
  );
}
