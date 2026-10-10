import { FEATURE_PLANS,PLAN_KEYS,PLANNED_FEATURES,featuresForPlan,type FeatureKey } from '@workspace/platform-core';
import { Check,Lock } from 'lucide-react';
import { usePlanAccess } from '@/hooks/use-plan-access';
export function PlanPackaging({organizationId}:{organizationId:string}) {
  const query=usePlanAccess(organizationId);
  if(query.data?.planKey==='open')return <section id="plans" className="space-y-2 border-y border-border py-5"><h2 className="text-base font-semibold">All modules included</h2><p className="text-sm text-muted-foreground">All available modules and features are open to every workspace by default. Planned features will become available when released.</p></section>;
  return <section id="plans" className="space-y-4 border-y border-border py-5 scroll-mt-20">
    <header className="flex flex-wrap justify-between gap-3"><h2 className="text-base font-semibold">Plan access</h2><span className="text-sm capitalize">{query.data?.planKey || 'Loading...'}{query.data?.grandfathered.length ? ' / Legacy access preserved' : ''}</span></header>
    {query.isError && <p role="alert" className="text-sm text-destructive">Unable to load plan access. <button className="underline cursor-pointer" onClick={()=>void query.refetch()}>Retry</button></p>}
    <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-xs"><thead className="bg-muted/40"><tr><th className="p-3 text-left">Feature</th>{PLAN_KEYS.map(plan=><th className="p-3 text-center capitalize" key={plan}>{plan}</th>)}</tr></thead><tbody className="divide-y divide-border">
      {(Object.keys(FEATURE_PLANS) as FeatureKey[]).map(feature=><tr key={feature}><td className="p-3 capitalize">{feature.replaceAll('_',' ')}{PLANNED_FEATURES.includes(feature) && <span className="ml-2 text-muted-foreground">Planned</span>}</td>{PLAN_KEYS.map(plan=><td className="p-3 text-center" key={plan}>{featuresForPlan(plan).includes(feature)?<Check size={15} className="mx-auto text-primary" aria-label="Included"/>:<Lock size={13} className="mx-auto text-muted-foreground" aria-label="Not included"/>}</td>)}</tr>)}
    </tbody></table></div>
    <p className="text-sm text-muted-foreground">Contact your platform administrator to upgrade your plan. Plan changes do not activate billing automatically.</p>
  </section>;
}

