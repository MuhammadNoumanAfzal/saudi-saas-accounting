import { useTranslation } from '@/lib/utils';
import type { PartyDetail } from '@workspace/api-client-react';
import { Building2, User, CreditCard, ShieldCheck, Phone, Mail, Globe, FileText, CheckCircle2 } from 'lucide-react';

export function OverviewTab({ data, orgId, isCustomer }: { data: PartyDetail, orgId: string, isCustomer: boolean }) {
  const { t } = useTranslation();
  const partyAny = data as any;
  const displayNameEn = partyAny.businessNameEnglish || partyAny.legalNameEnglish || data.displayName || '-';
  const displayNameAr = partyAny.businessNameArabic || partyAny.legalNameArabic || partyAny.arabicName || '';

  return (
    <div className="grid md:grid-cols-2 gap-3">
      <div className="space-y-3">
        {/* Business Information Card */}
        <div className="bg-card border border-border rounded-xl p-4 shadow-xs space-y-3 hover:border-primary/40 transition-colors">
          <div className="flex items-center gap-2 pb-2.5 border-b border-border">
            <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Building2 className="w-3.5 h-3.5" />
            </div>
            <h3 className="font-bold text-xs text-foreground uppercase tracking-wide">{t('Business Information', 'معلومات المنشأة')}</h3>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="grid grid-cols-3 gap-2 items-center">
              <span className="text-muted-foreground font-medium">{t('Legal Name (En)', 'الاسم (إنجليزي)')}</span>
              <span className="col-span-2 font-semibold text-foreground text-xs">{displayNameEn}</span>
            </div>
            {displayNameAr && (
              <div className="grid grid-cols-3 gap-2 items-center">
                <span className="text-muted-foreground font-medium">{t('Legal Name (Ar)', 'الاسم (عربي)')}</span>
                <span className="col-span-2 font-semibold text-foreground text-xs arabic" dir="rtl">{displayNameAr}</span>
              </div>
            )}
            <div className="grid grid-cols-3 gap-2 items-center">
              <span className="text-muted-foreground font-medium">{t('Type', 'النوع')}</span>
              <span className="col-span-2 font-semibold text-foreground inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                {data.partyType === 'organization' ? t('Organization', 'منشأة تجارية') : t('Individual', 'فرد')}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 items-center">
              <span className="text-muted-foreground font-medium">{t('City', 'المدينة')}</span>
              <span className="col-span-2 font-semibold text-foreground">{data.city || partyAny.city || partyAny.addresses?.[0]?.city || partyAny.addresses?.find((a: any) => a.city)?.city || '-'}</span>
            </div>
          </div>
        </div>

        {/* Tax & Registration Card */}
        <div className="bg-card border border-border rounded-xl p-4 shadow-xs space-y-3 hover:border-primary/40 transition-colors">
          <div className="flex items-center gap-2 pb-2.5 border-b border-border">
            <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <ShieldCheck className="w-3.5 h-3.5" />
            </div>
            <h3 className="font-bold text-xs text-foreground uppercase tracking-wide">{t('Tax & Registration', 'الضريبة والسجل التجاري')}</h3>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="grid grid-cols-3 gap-2 items-center">
              <span className="text-muted-foreground font-medium">{t('VAT Number', 'الرقم الضريبي')}</span>
              <span className="col-span-2 font-mono font-bold text-foreground">
                {data.vatNumber ? (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/20 text-xs">
                    <CheckCircle2 size={12} />
                    {data.vatNumber}
                  </span>
                ) : '-'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 items-center">
              <span className="text-muted-foreground font-medium">{t('CR Number', 'السجل التجاري')}</span>
              <span className="col-span-2 font-mono font-bold text-foreground">
                {partyAny.commercialRegistrationNumber ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-muted text-foreground border border-border text-xs">
                    {partyAny.commercialRegistrationNumber}
                  </span>
                ) : '-'}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {/* Contact Information Card */}
        <div className="bg-card border border-border rounded-xl p-4 shadow-xs space-y-3 hover:border-primary/40 transition-colors">
          <div className="flex items-center gap-2 pb-2.5 border-b border-border">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Mail className="w-3.5 h-3.5" />
            </div>
            <h3 className="font-bold text-xs text-foreground uppercase tracking-wide">{t('Contact Information', 'معلومات الاتصال')}</h3>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="grid grid-cols-3 gap-2 items-center">
              <span className="text-muted-foreground font-medium">{t('Email', 'البريد')}</span>
              <span className="col-span-2 font-semibold text-foreground truncate">
                {data.primaryEmail ? (
                  <a href={`mailto:${data.primaryEmail}`} className="text-primary hover:underline flex items-center gap-1 cursor-pointer">
                    <Mail size={12} />
                    <span>{data.primaryEmail}</span>
                  </a>
                ) : '-'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 items-center">
              <span className="text-muted-foreground font-medium">{t('Phone', 'الهاتف')}</span>
              <span className="col-span-2 font-mono font-semibold text-foreground">
                {data.primaryPhone ? (
                  <a href={`tel:${data.primaryPhone}`} className="hover:text-primary flex items-center gap-1 cursor-pointer">
                    <Phone size={12} />
                    <span>{data.primaryPhone}</span>
                  </a>
                ) : '-'}
              </span>
            </div>
            {partyAny.website && (
              <div className="grid grid-cols-3 gap-2 items-center">
                <span className="text-muted-foreground font-medium">{t('Website', 'الموقع')}</span>
                <a href={partyAny.website} target="_blank" rel="noreferrer" className="col-span-2 font-semibold text-primary hover:underline truncate flex items-center gap-1 cursor-pointer">
                  <Globe size={12} />
                  <span>{partyAny.website}</span>
                </a>
              </div>
            )}
          </div>
        </div>

        {/* Commercial Terms Card */}
        <div className="bg-card border border-border rounded-xl p-4 shadow-xs space-y-3 hover:border-primary/40 transition-colors">
          <div className="flex items-center gap-2 pb-2.5 border-b border-border">
            <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <CreditCard className="w-3.5 h-3.5" />
            </div>
            <h3 className="font-bold text-xs text-foreground uppercase tracking-wide">{t('Commercial Terms', 'الشروط التجارية والائتمان')}</h3>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="grid grid-cols-3 gap-2 items-center">
              <span className="text-muted-foreground font-medium">{t('Payment Terms', 'شروط الدفع')}</span>
              <span className="col-span-2 font-semibold text-foreground">
                <span className="px-2 py-0.5 rounded-md bg-muted border border-border text-foreground font-mono text-xs">
                  {data.roles[0]?.paymentTerms || 'Net 30'}
                </span>
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 items-center">
              <span className="text-muted-foreground font-medium">{t('Credit Limit', 'الحد الائتماني')}</span>
              <span className="col-span-2 font-mono font-semibold text-foreground">
                {data.roles[0]?.creditLimit ? `SAR ${Number(data.roles[0].creditLimit).toLocaleString()}` : '-'}
              </span>
            </div>
          </div>
        </div>

        {partyAny.notes && (
          <div className="bg-card border border-border rounded-xl p-4 shadow-xs space-y-2">
            <h3 className="font-bold text-xs text-foreground uppercase tracking-wide flex items-center gap-1.5">
              <FileText size={14} className="text-primary" />
              <span>{t('Notes & Special Instructions', 'ملاحظات وتعليمات خاصة')}</span>
            </h3>
            <p className="text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed">{partyAny.notes}</p>
          </div>
        )}
      </div>
    </div>
  );
}
