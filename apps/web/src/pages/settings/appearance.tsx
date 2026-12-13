import { useGetCurrentSession, useUpdateUserPreferences, getGetCurrentSessionQueryKey } from '@workspace/api-client-react';
import { useTranslation, Button } from '@/lib/utils';
import { queryClient } from '@/lib/queryClient';
import { showAlert } from '@/lib/alerts';
import { Moon, Sun, Monitor, Type, LayoutGrid, CheckCircle2, Paintbrush, Palette, ShieldCheck, RefreshCw } from 'lucide-react';
import { AppearanceKpiCards } from '@/components/settings/appearance-kpi-cards';

export function AppearanceSettings() {
  const { data: session, isLoading, refetch } = useGetCurrentSession({
    query: { queryKey: getGetCurrentSessionQueryKey(), staleTime: 10 * 60 * 1000 }
  });
  const { t, isRtl } = useTranslation();
  const update = useUpdateUserPreferences();

  const prefs = session?.preferences;
  const currentTheme = prefs?.appearance || 'light';

  const setAppearance = (appearance: 'light' | 'dark' | 'system') => {

    let isDark = false;
    if (appearance === 'dark') {
      isDark = true;
    } else if (appearance === 'system') {
      isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    } else {
      isDark = false;
    }

    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }

    queryClient.setQueryData(getGetCurrentSessionQueryKey(), (oldData: any) => {
      if (!oldData) return oldData;
      return {
        ...oldData,
        preferences: {
          ...oldData.preferences,
          appearance
        }
      };
    });

    update.mutate({ data: { appearance } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetCurrentSessionQueryKey() });
        showAlert.toast(
          appearance === 'dark' 
            ? t('Dark theme enabled.', 'تم تفعيل السمة الداكنة.') 
            : appearance === 'light'
            ? t('Light theme enabled.', 'تم تفعيل السمة الفاتحة.')
            : t('System theme enabled.', 'تم تفعيل سمة النظام.'),
          'success'
        );
      }
    });
  };

  const setDensity = (density: 'compact' | 'comfortable') => {
    update.mutate({ data: { density } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetCurrentSessionQueryKey() });
        showAlert.toast(t('Interface density updated.', 'تم تحديث كثافة الواجهة.'), 'success');
      }
    });
  };

  return (
    <div className="space-y-6 fade-up pb-16 print:p-0 print:m-0 print:space-y-0">
      {/* Minimal Clean Header */}
      <div className="print:hidden px-1">
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
          {t('Appearance', 'المظهر')}
        </h1>
      </div>

      <div className="space-y-6">
        {/* Theme Selection */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="flex items-center justify-between border-b border-border pb-3 sm:pb-4">
            <h2 className="text-xs sm:text-sm font-extrabold text-foreground flex items-center gap-2">
              <Paintbrush size={16} className="text-primary shrink-0" />
              <span>{t('Theme Mode', 'وضع السمة')}</span>
            </h2>
            <span className="text-[11px] sm:text-xs text-muted-foreground">{t('Active:', 'النشط:')} <strong className="text-primary capitalize font-mono">{currentTheme}</strong></span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
            {[
              { 
                id: 'light', 
                label: t('Saudi Emerald (Light)', 'زمردي فاتح'), 
                desc: t('Crisp light workspace with high contrast text', 'مساحة عمل فاتحة بتباين عالٍ'),
                icon: Sun,
                headerColor: 'bg-white border-b border-gray-200',
                sidebarColor: 'bg-[#1b755a]',
                cardColor: 'bg-amber-50/60 border-amber-200/50'
              },
              { 
                id: 'dark', 
                label: t('Saudi Midnight (Dark)', 'منتصف الليل الداكن'), 
                desc: t('Deep dark emerald slate with glowing accents', 'زمردي داكن فخم مع إضاءة ذهبية'),
                icon: Moon,
                headerColor: 'bg-[#11201d] border-b border-[#192f2a]',
                sidebarColor: 'bg-[#081815]',
                cardColor: 'bg-[#11201d] border-[#192f2a]'
              },
              { 
                id: 'system', 
                label: t('System Sync', 'مزامنة الجهاز'), 
                desc: t('Automatically match your operating system theme', 'مطابقة سمة نظام التشغيل تلقائياً'),
                icon: Monitor,
                headerColor: 'bg-gradient-to-r from-white to-[#11201d]',
                sidebarColor: 'bg-gradient-to-b from-[#1b755a] to-[#081815]',
                cardColor: 'bg-muted/40 border-border'
              }
            ].map(theme => {
              const active = currentTheme === theme.id;
              const Icon = theme.icon;
              return (
                <button
                  key={theme.id}
                  onClick={() => setAppearance(theme.id as any)}
                  className={`group relative flex flex-col p-3 sm:p-5 rounded-2xl border-2 text-start transition-all overflow-hidden cursor-pointer min-w-0 ${
                    theme.id === 'system' ? 'col-span-2 md:col-span-1' : ''
                  } ${
                    active 
                      ? 'border-primary bg-primary/5 shadow-xs ring-2 ring-primary/20' 
                      : 'border-border bg-card hover:border-primary/40 hover:bg-muted/30'
                  }`}
                >
                  {/* Miniature Visual App Preview Mockup */}
                  <div className="w-full h-20 sm:h-24 rounded-xl border border-border/60 overflow-hidden mb-2.5 sm:mb-4 shadow-xs flex flex-col pointer-events-none">
                    <div className={`h-5 sm:h-6 w-full ${theme.headerColor} flex items-center px-2 justify-between`}>
                      <div className="h-2 w-10 sm:w-12 rounded bg-primary/30" />
                      <div className="h-2 w-2 rounded-full bg-accent" />
                    </div>
                    <div className="flex-1 flex min-h-0">
                      <div className={`w-1/3 h-full ${theme.sidebarColor} p-1 space-y-1`}>
                        <div className="h-2 w-full rounded bg-white/30" />
                        <div className="h-2 w-3/4 rounded bg-white/20" />
                        <div className="h-2 w-1/2 rounded bg-white/20" />
                      </div>
                      <div className="flex-1 p-1.5 sm:p-2 space-y-1.5 bg-background">
                        <div className={`h-2.5 sm:h-3 w-full rounded ${theme.cardColor}`} />
                        <div className="h-2 w-4/5 rounded bg-muted" />
                        <div className="h-2 w-2/3 rounded bg-muted/60" />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2 mb-1">
                    <Icon size={16} className={`shrink-0 sm:w-[18px] sm:h-[18px] ${active ? 'text-primary' : 'text-muted-foreground'}`} />
                    <span className="text-xs sm:text-sm font-black text-foreground leading-snug">{theme.label}</span>
                  </div>

                  <p className="text-[11px] sm:text-xs text-muted-foreground leading-relaxed font-medium">
                    {theme.desc}
                  </p>

                  {active && (
                    <div className="absolute top-2.5 end-2.5 sm:top-3 sm:end-3 p-0.5 sm:p-1 rounded-full bg-primary text-primary-foreground">
                      <CheckCircle2 size={14} className="sm:w-4 sm:h-4" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
}


