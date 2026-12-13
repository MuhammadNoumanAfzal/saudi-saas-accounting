import { useGetCurrentSession, useUpdateUserPreferences, getGetCurrentSessionQueryKey } from '@workspace/api-client-react';
import { useTranslation, Button, setGlobalLanguage } from '@/lib/utils';
import { queryClient } from '@/lib/queryClient';
import { showAlert } from '@/lib/alerts';
import { Languages, Globe, CheckCircle2, Clock, DollarSign, Calendar, ShieldCheck, RefreshCw } from 'lucide-react';

export function LanguageSettings() {
  const { data: session, refetch } = useGetCurrentSession({
    query: { queryKey: getGetCurrentSessionQueryKey(), staleTime: 10 * 60 * 1000 }
  });
  const { t, lang } = useTranslation();
  const update = useUpdateUserPreferences();

  const currentLang = (session?.preferences?.language as 'en' | 'ar') || lang || 'en';

  const setLanguage = (language: 'en' | 'ar') => {
    setGlobalLanguage(language);
    update.mutate({ data: { language } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetCurrentSessionQueryKey() });
        showAlert.toast(
          language === 'ar' 
            ? 'تم تغيير اللغة إلى العربية بنجاح.' 
            : 'Language switched to English successfully.',
          'success'
        );
      }
    });
  };

  return (
    <div className="space-y-6 fade-up pb-16 print:p-0 print:m-0 print:space-y-0">
      {/* Minimal Clean Header */}
      <div className="print:hidden px-1">
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
          {t('Language & Region', 'اللغة والإعدادات الإقليمية')}
        </h1>
      </div>

      <div className="space-y-6">
        {/* Language Selection Card */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-3 sm:pb-4">
            <h2 className="text-xs sm:text-sm font-extrabold text-foreground flex items-center gap-1.5 sm:gap-2 min-w-0">
              <Languages size={18} className="text-primary shrink-0" />
              <span className="truncate">{t('Interface Language & Layout', 'لغة الواجهة والتنسيق')}</span>
            </h2>
            <span className="text-[11px] sm:text-xs text-muted-foreground shrink-0 whitespace-nowrap">{t('Current Active:', 'النشط حالياً:')} <strong className="text-primary uppercase font-mono">{currentLang}</strong></span>
          </div>
          
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
            <button
              onClick={() => setLanguage('en')}
              className={`relative flex flex-col sm:flex-row items-stretch sm:items-start gap-2.5 sm:gap-4 p-3 sm:p-5 rounded-2xl border-2 text-left transition-all cursor-pointer min-w-0 ${
                currentLang === 'en' 
                  ? 'border-primary bg-primary/5 shadow-xs ring-2 ring-primary/20' 
                  : 'border-border bg-card hover:border-primary/40'
              }`}
            >
              <div className="flex items-center justify-between sm:block shrink-0">
                <div className={`px-2.5 py-2 sm:p-3 rounded-xl font-black text-base sm:text-xl leading-none ${currentLang === 'en' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                  EN
                </div>
                {currentLang === 'en' && <CheckCircle2 size={16} className="text-primary sm:hidden" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-sm sm:text-base font-black ${currentLang === 'en' ? 'text-primary' : 'text-foreground'}`}>English</span>
                  {currentLang === 'en' && <CheckCircle2 size={18} className="text-primary hidden sm:block" />}
                </div>
                <p className="text-[11px] sm:text-xs text-muted-foreground mb-2 font-medium leading-snug">Left-to-right (LTR) layout direction</p>
                <div className="p-2 sm:p-2.5 rounded-lg bg-muted/40 border border-border text-[10px] sm:text-[11px] font-mono text-muted-foreground leading-snug">
                  Preview: "KB Daftar — Saudi Accounting Cloud"
                </div>
              </div>
            </button>

            <button
              onClick={() => setLanguage('ar')}
              className={`relative flex flex-col sm:flex-row items-stretch sm:items-start gap-2.5 sm:gap-4 p-3 sm:p-5 rounded-2xl border-2 text-right transition-all cursor-pointer min-w-0 ${
                currentLang === 'ar' 
                  ? 'border-primary bg-primary/5 shadow-xs ring-2 ring-primary/20' 
                  : 'border-border bg-card hover:border-primary/40'
              }`}
              dir="rtl"
            >
              <div className="flex items-center justify-between sm:block shrink-0">
                <div className={`px-3 py-2 sm:p-3 rounded-xl font-black text-base sm:text-xl arabic leading-none ${currentLang === 'ar' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                  ع
                </div>
                {currentLang === 'ar' && <CheckCircle2 size={16} className="text-primary sm:hidden" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-sm sm:text-base font-black arabic ${currentLang === 'ar' ? 'text-primary' : 'text-foreground'}`}>العربية</span>
                  {currentLang === 'ar' && <CheckCircle2 size={18} className="text-primary hidden sm:block" />}
                </div>
                <p className="text-[11px] sm:text-xs text-muted-foreground mb-2 arabic font-medium leading-snug">تنسيق الواجهة من اليمين إلى اليسار (RTL)</p>
                <div className="p-2 sm:p-2.5 rounded-lg bg-muted/40 border border-border text-[10px] sm:text-[11px] arabic text-muted-foreground leading-snug">
                  معاينة: "منصة خانـباس نكسس للمحاسبة السعودية"
                </div>
              </div>
            </button>
          </div>
        </div>
        
        {/* Regional Defaults Card */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs p-4 sm:p-6 space-y-4 sm:space-y-5">
          <h2 className="text-xs sm:text-sm font-extrabold text-foreground flex items-center gap-2 border-b border-border pb-3 sm:pb-4">
            <Globe size={18} className="text-primary shrink-0" />
            <span>{t('Regional & Currency Baseline', 'المعايير الإقليمية والعملة')}</span>
          </h2>
          
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
            <div className="p-3 sm:p-4 rounded-xl bg-muted/40 border border-border flex flex-col sm:flex-row items-start gap-2 sm:gap-3 min-w-0">
              <div className="p-2 sm:p-2.5 rounded-lg bg-primary/10 text-primary shrink-0">
                <DollarSign size={16} className="sm:w-[18px] sm:h-[18px]" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] sm:text-xs font-bold text-muted-foreground uppercase">{t('Default Currency', 'العملة الأساسية')}</div>
                <div className="text-xs sm:text-sm font-black text-foreground mt-0.5 leading-snug">SAR — Saudi Riyal</div>
                <div className="text-[10px] sm:text-[11px] text-muted-foreground mt-1 font-semibold leading-snug">{t('Fixed to 15% ZATCA VAT rate', 'ضريبة 15% معتمدة')}</div>
              </div>
            </div>

            <div className="p-3 sm:p-4 rounded-xl bg-muted/40 border border-border flex flex-col sm:flex-row items-start gap-2 sm:gap-3 min-w-0">
              <div className="p-2 sm:p-2.5 rounded-lg bg-primary/10 text-primary shrink-0">
                <Clock size={16} className="sm:w-[18px] sm:h-[18px]" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] sm:text-xs font-bold text-muted-foreground uppercase">{t('Standard Timezone', 'المنطقة الزمنية')}</div>
                <div className="text-xs sm:text-sm font-black text-foreground mt-0.5 leading-snug">Asia/Riyadh (GMT+3)</div>
                <div className="text-[10px] sm:text-[11px] text-muted-foreground mt-1 font-semibold leading-snug">{t('Riyadh local audit stamps', 'أختام التوقيت المحلي')}</div>
              </div>
            </div>

            <div className="col-span-2 sm:col-span-1 p-3 sm:p-4 rounded-xl bg-muted/40 border border-border flex items-start gap-3 min-w-0">
              <div className="p-2 sm:p-2.5 rounded-lg bg-primary/10 text-primary shrink-0">
                <Calendar size={16} className="sm:w-[18px] sm:h-[18px]" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] sm:text-xs font-bold text-muted-foreground uppercase">{t('Calendar Basis', 'التقويم المعتمد')}</div>
                <div className="text-xs sm:text-sm font-black text-foreground mt-0.5 leading-snug">Gregorian & Hijri</div>
                <div className="text-[10px] sm:text-[11px] text-muted-foreground mt-1 font-semibold leading-snug">{t('Umm al-Qura aligned', 'مطابق لتقويم أم القرى')}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


