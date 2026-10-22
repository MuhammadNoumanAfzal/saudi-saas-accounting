import { Link } from 'wouter';
import { ShieldCheck, RefreshCw } from 'lucide-react';
import { useTranslation } from '@/lib/utils';

export function AdminAccessState({ denied, retry, pending = false }: {
  denied: boolean;
  retry: () => unknown;
  pending?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <main className="min-h-screen bg-background p-6 flex items-center justify-center">
      <section className="w-full max-w-md rounded-lg border border-border bg-card p-6 text-center shadow-sm">
        <ShieldCheck aria-hidden="true" className="mx-auto mb-3 h-10 w-10 text-amber-600" />
        <h1 className="text-xl font-bold text-foreground">
          {denied ? t("You don't have access to this page", 'ليس لديك صلاحية الوصول إلى هذه الصفحة')
            : t('Unable to check account access', 'تعذر التحقق من صلاحية الحساب')}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {denied ? t('This page is restricted to platform administrators.', 'هذه الصفحة متاحة لمسؤولي المنصة فقط.')
            : t('Please try again. Your workspace is still available.', 'يرجى المحاولة مرة أخرى. لا تزال مساحة عملك متاحة.')}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {!denied && <button type="button" disabled={pending} onClick={() => { retry(); }}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border px-4 py-2 text-sm font-semibold disabled:cursor-wait disabled:opacity-50">
            <RefreshCw size={16} aria-hidden="true" /> {t('Try again', 'حاول مرة أخرى')}
          </button>}
          <Link href="/finance" className="inline-flex cursor-pointer rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
            {t('Back to workspace', 'العودة إلى مساحة العمل')}
          </Link>
        </div>
      </section>
    </main>
  );
}
