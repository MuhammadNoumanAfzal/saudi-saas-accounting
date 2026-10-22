import { FEATURE_PLANS, PLAN_KEYS, PLANNED_FEATURES, featuresForPlan, type FeatureKey } from '@workspace/platform-core';
import { Check, Lock, ShieldCheck, Sparkles, AlertCircle, RefreshCw } from 'lucide-react';
import { usePlanAccess } from '@/hooks/use-plan-access';
import { useTranslation, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

export function PlanPackaging({ organizationId }: { organizationId: string }) {
  const { t } = useTranslation();
  const query = usePlanAccess(organizationId);

  if (query.data?.planKey === 'open') {
    return null; // The open plan badge is integrated into the executive header
  }

  return (
    <section id="plans" className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs scroll-mt-20">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 bg-muted/20">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <ShieldCheck size={16} />
          </div>
          <div>
            <h2 className="font-bold text-foreground text-sm">
              {t('Plan Access & Feature Entitlements', 'صلاحيات الباقة والمميزات')}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t('Current Plan:', 'الباقة الحالية:')}{' '}
              <strong className="text-foreground capitalize">{query.data?.planKey || 'Enterprise'}</strong>
              {query.data?.grandfathered?.length ? ` (${t('Legacy access preserved', 'الحسابات القديمة محفوظة')})` : ''}
            </p>
          </div>
        </div>
      </div>

      {query.isError && (
        <div className="p-4 m-4 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-semibold flex items-center gap-2">
          <AlertCircle size={15} />
          <span>{t('Unable to load plan access.', 'تعذر تحميل صلاحيات الباقة.')}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()} className="ml-auto text-xs h-7">
            {t('Retry', 'إعادة المحاولة')}
          </Button>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[650px] text-xs">
          <thead className="bg-muted/40 border-b border-border text-left rtl:text-right">
            <tr>
              <th className="px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px]">
                {t('Feature', 'الميزة')}
              </th>
              {PLAN_KEYS.map((plan) => (
                <th key={plan} className="px-5 py-3 font-bold text-muted-foreground uppercase tracking-wider text-[11px] text-center capitalize">
                  {plan}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {(Object.keys(FEATURE_PLANS) as FeatureKey[]).map((feature) => (
              <tr key={feature} className="hover:bg-muted/30 transition-colors">
                <td className="px-5 py-3 font-medium text-foreground capitalize">
                  {feature.replaceAll('_', ' ')}
                  {PLANNED_FEATURES.includes(feature) && (
                    <span className="ml-2 text-[10px] font-bold px-1.5 py-0.2 rounded bg-muted text-muted-foreground">
                      {t('Planned', 'مخطط')}
                    </span>
                  )}
                </td>
                {PLAN_KEYS.map((plan) => (
                  <td key={plan} className="px-5 py-3 text-center">
                    {featuresForPlan(plan).includes(feature) ? (
                      <Check size={15} className="mx-auto text-primary" aria-label="Included" />
                    ) : (
                      <Lock size={13} className="mx-auto text-muted-foreground/40" aria-label="Not included" />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="p-4 px-5 border-t border-border bg-muted/10 text-xs text-muted-foreground">
        {t('Contact your platform administrator to modify plan tier or upgrade capabilities.', 'تواصل مع مدير المنصة لترقية أو تعديل باقة الاشتراك.')}
      </div>
    </section>
  );
}
