import { useState } from 'react';
import { useLocalAuth } from '@/lib/auth';
import { useTranslation } from '@/lib/utils';
import { showAlert } from '@/lib/alerts';
import { queryClient } from '@/lib/queryClient';
import { ShieldCheck, Lock, Mail, LogOut, CheckCircle2 } from 'lucide-react';

export function SecuritySettings() {
  const { user, logout } = useLocalAuth();
  const { t } = useTranslation();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    const confirmed = await showAlert.confirm(
      t('Sign out from this device?', 'هل تريد تسجيل الخروج من هذا الجهاز؟'),
      t('Sign Out', 'تسجيل الخروج'),
      t('Yes, Sign Out', 'نعم، تسجيل الخروج'),
      t('Cancel', 'إلغاء')
    );
    if (!confirmed) return;
    setSigningOut(true);
    try {
      await logout();
      queryClient.clear();
      sessionStorage.clear();
    } finally {
      window.location.replace('/sign-in');
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 fade-up pb-16">
      {/* Minimal Clean Header */}
      <div className="px-1">
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
          {t('Account Security', 'أمان الحساب')}
        </h1>
      </div>

      {/* 3 Clean Summary Cards — 2-in-a-row on Mobile, 3-col on Desktop */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
        <div className="col-span-2 sm:col-span-1 rounded-xl border border-border bg-card p-3.5 sm:p-4 shadow-xs min-w-0">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            <Mail className="w-3.5 h-3.5 text-primary shrink-0" />
            <span>{t('Account Email', 'البريد الإلكتروني')}</span>
          </div>
          <div className="mt-1.5 text-sm font-bold text-foreground truncate">
            {user?.email || t('Not available', 'غير متوفر')}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-3.5 sm:p-4 shadow-xs min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="truncate">{t('Authentication', 'نظام المصادقة')}</span>
          </div>
          <div className="mt-1.5 text-xs sm:text-sm font-bold text-foreground leading-snug">
            {t('Email & Password', 'البريد الإلكتروني وكلمة المرور')}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-3.5 sm:p-4 shadow-xs min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            <Lock className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="truncate">{t('Account Protection', 'حماية الحساب')}</span>
          </div>
          <div className="mt-1.5 text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400 leading-snug">
            {t('Encrypted & Protected', 'مشفر ومحمي بالكامل')}
          </div>
        </div>
      </div>

      {/* Active Session Card */}
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-primary" />
            <span>{t('Active Session', 'الجلسة النشطة')}</span>
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-3 h-3" />
            {t('Active', 'نشطة')}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="text-sm font-bold text-foreground">
              {user?.displayName || t('Current Device', 'الجهاز الحالي')}
            </div>
            <div className="text-xs text-muted-foreground">
              {t(
                'Your account is securely signed in on this device. Sign out anytime if you are using a shared computer.',
                'حسابك مسجل دخوله بأمان على هذا الجهاز. يمكنك تسجيل الخروج في أي وقت إذا كنت تستخدم جهازاً مشتركاً.'
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOut}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 hover:bg-destructive hover:text-white text-destructive font-bold text-xs px-4 py-2.5 transition-all cursor-pointer shrink-0 disabled:opacity-60"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{signingOut ? t('Signing out...', 'جاري الخروج...') : t('Sign Out Device', 'تسجيل الخروج')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
