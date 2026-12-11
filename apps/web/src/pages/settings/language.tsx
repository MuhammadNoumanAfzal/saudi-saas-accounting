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
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <h2 className="text-sm font-extrabold text-foreground flex items-center gap-2">
              <Languages size={18} className="text-primary" />
              <span>{t('Interface Language & Layout', 'لغة الواجهة والتنسيق')}</span>
            </h2>
            <span className="text-xs text-muted-foreground">{t('Current Active:', 'النشط حالياً:')} <strong className="text-primary uppercase font-mono">{currentLang}</strong></span>
          </div>
          
          <div className="grid gap-4 md:grid-cols-2">
            <button
              onClick={() => setLanguage('en')}
              className={`relative flex items-start gap-4 p-5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                currentLang === 'en' 
                  ? 'border-primary bg-primary/5 shadow-xs ring-2 ring-primary/20' 
                  : 'border-border bg-card hover:border-primary/40'
              }`}
            >
              <div className={`p-3 rounded-xl font-black text-xl shrink-0 ${currentLang === 'en' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                EN
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-base font-black ${currentLang === 'en' ? 'text-primary' : 'text-foreground'}`}>English</span>
                  {currentLang === 'en' && <CheckCircle2 size={18} className="text-primary" />}
                </div>
                <p className="text-xs text-muted-foreground mb-2 font-medium">Left-to-right (LTR) layout direction</p>
                <div className="p-2.5 rounded-lg bg-muted/40 border border-border text-[11px] font-mono text-muted-foreground">
                  Preview: "KB Daftar — Saudi Accounting Cloud"
                </div>
              </div>
            </button>

            <button
              onClick={() => setLanguage('ar')}
              className={`relative flex items-start gap-4 p-5 rounded-2xl border-2 text-right transition-all cursor-pointer ${
                currentLang === 'ar' 
                  ? 'border-primary bg-primary/5 shadow-xs ring-2 ring-primary/20' 
                  : 'border-border bg-card hover:border-primary/40'
              }`}
              dir="rtl"
            >
              <div className={`p-3 rounded-xl font-black text-xl arabic shrink-0 ${currentLang === 'ar' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                ع
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-base font-black arabic ${currentLang === 'ar' ? 'text-primary' : 'text-foreground'}`}>العربية</span>
                  {currentLang === 'ar' && <CheckCircle2 size={18} className="text-primary" />}
                </div>
                <p className="text-xs text-muted-foreground mb-2 arabic font-medium">تنسيق الواجهة من اليمين إلى اليسار (RTL)</p>
                <div className="p-2.5 rounded-lg bg-muted/40 border border-border text-[11px] arabic text-muted-foreground">
                  معاينة: "منصة خانـباس نكسس للمحاسبة السعودية"
                </div>
              </div>
            </button>
          </div>
        </div>
        
        {/* Regional Defaults Card */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs p-6 space-y-5">
          <h2 className="text-sm font-extrabold text-foreground flex items-center gap-2 border-b border-border pb-4">
            <Globe size={18} className="text-primary" />
            <span>{t('Regional & Currency Baseline', 'المعايير الإقليمية والعملة')}</span>
          </h2>
          
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-muted/40 border border-border flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-primary/10 text-primary shrink-0">
                <DollarSign size={18} />
              </div>
              <div>
                <div className="text-xs font-bold text-muted-foreground uppercase">{t('Default Currency', 'العملة الأساسية')}</div>
                <div className="text-sm font-black text-foreground mt-0.5">SAR — Saudi Riyal</div>
                <div className="text-[11px] text-muted-foreground mt-1 font-semibold">{t('Fixed to 15% ZATCA VAT rate', 'ضريبة 15% معتمدة')}</div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-muted/40 border border-border flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-primary/10 text-primary shrink-0">
                <Clock size={18} />
              </div>
              <div>
                <div className="text-xs font-bold text-muted-foreground uppercase">{t('Standard Timezone', 'المنطقة الزمنية')}</div>
                <div className="text-sm font-black text-foreground mt-0.5">Asia/Riyadh (GMT+3)</div>
                <div className="text-[11px] text-muted-foreground mt-1 font-semibold">{t('Riyadh local audit stamps', 'أختام التوقيت المحلي')}</div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-muted/40 border border-border flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-primary/10 text-primary shrink-0">
                <Calendar size={18} />
              </div>
              <div>
                <div className="text-xs font-bold text-muted-foreground uppercase">{t('Calendar Basis', 'التقويم المعتمد')}</div>
                <div className="text-sm font-black text-foreground mt-0.5">Gregorian & Hijri</div>
                <div className="text-[11px] text-muted-foreground mt-1 font-semibold">{t('Umm al-Qura aligned', 'مطابق لتقويم أم القرى')}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


