import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { Lock,ArrowUpRight,RefreshCw } from 'lucide-react';
import { FEATURE_PLANS,type FeatureKey } from '@workspace/platform-core';
import { usePlanAccess } from '@/hooks/use-plan-access';
export function PlanLocked({feature}:{feature:FeatureKey}) {
  return <section className="border-y border-border py-8 space-y-3">
    <Lock size={22} className="text-muted-foreground"/>
    <h2 className="text-base font-semibold capitalize">{feature.replaceAll('_',' ')} is locked</h2>
    <p className="text-sm text-muted-foreground capitalize">Available on {FEATURE_PLANS[feature]} and above.</p>
    <Link href="/settings/modules#plans" className="inline-flex items-center gap-2 text-sm font-medium text-primary cursor-pointer">Upgrade plan<ArrowUpRight size={16}/></Link>
  </section>;
}
export function PlanGate({organizationId,feature,moduleKey,children}:{organizationId:string;feature:FeatureKey|null;moduleKey?:string|null;children:ReactNode}) {
  const query=usePlanAccess(organizationId);
  if(!feature)return <>{children}</>;
  if(!organizationId||query.isPending)return <div role="status" className="py-8 text-sm text-muted-foreground">Checking plan access...</div>;
  if(query.isError)return <div role="alert" className="py-8 text-sm text-destructive">Plan access could not be loaded. <button className="inline-flex items-center gap-1 underline cursor-pointer" onClick={()=>void query.refetch()}><RefreshCw size={14}/>Retry</button></div>;
  if(!query.data?.features.includes(feature) || (moduleKey && !query.data.modules.includes(moduleKey)))return <PlanLocked feature={feature}/>;
  return <>{children}</>;
}

