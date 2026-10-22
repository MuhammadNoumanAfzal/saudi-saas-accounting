import { pool } from '@workspace/db';
import { featuresForPlan, PLAN_MODULES, MODULE_REGISTRY, PLANNED_FEATURES, normalizePlan, type FeatureKey, type PlanAccess } from '@workspace/platform-core';

export async function loadPlanAccess(organizationId: string, executor: Pick<typeof pool, 'query'> = pool): Promise<PlanAccess> {
  const result = await executor.query(`
    select s.plan_key, s.status, s.suspended_at, p.is_active as plan_active,
      coalesce((select module_keys from organization_plan_legacy_access where organization_id=$1::uuid),'[]'::jsonb) as legacy_modules,
      coalesce((select jsonb_agg(jsonb_build_object('key',module_key,'enabled',enabled,'suspended',suspended_at is not null,'plan',plan_key))
        from organization_modules where organization_id=$1::uuid),'[]'::jsonb) as modules,
      coalesce((select jsonb_agg(feature_key) from organization_feature_grants where organization_id=$1::uuid and enabled),'[]'::jsonb) as grants
    from (select $1::uuid as id) o
    left join organization_subscriptions s on s.organization_id=o.id
    left join subscription_plans p on p.key=s.plan_key
  `, [organizationId]);
  return resolvePlanAccess(result.rows[0]);
}
type AccessRow = { plan_key?: string; status?: string; suspended_at?: unknown; plan_active?: boolean; legacy_modules?: string[]; modules?: {key:string;enabled:boolean;suspended:boolean;plan:string}[];grants?: FeatureKey[] };
export function resolvePlanAccess(row: AccessRow = {}): PlanAccess {
  // Launch policy applies to existing and new workspaces. Membership and role
  // checks remain enforced by the API middleware independently of this policy.
  if (process.env.ALL_MODULES_OPEN_BY_DEFAULT !== 'false') {
    return {
      planKey: 'open', active: true,
      modules: MODULE_REGISTRY.filter(module => module.availableForActivation).map(module => module.key),
      features: featuresForPlan('enterprise').filter(feature => !PLANNED_FEATURES.includes(feature)),
      grandfathered: [],
    };
  }
  const planKey = row.plan_key || 'starter';
  const plan = normalizePlan(planKey);
  const active = !!plan && (!row.plan_key || (row.status === 'ACTIVE' && !row.suspended_at && row.plan_active === true));
  if (!active) return {planKey,active:false,modules:[],features:[],grandfathered:[]};
  const modules = new Set<string>(PLAN_MODULES[plan!]);
  for (const key of row.legacy_modules || []) modules.add(key);
  if (row.grants?.includes('banking')) modules.add('banking');
  for (const item of row.modules || []) {
    if (!item.enabled || item.suspended) modules.delete(item.key);
    else if (!row.plan_key || item.plan === 'manual') modules.add(item.key);
  }
  const grandfathered = (row.grants || []).filter(key => featuresForPlan('enterprise').includes(key));
  const extraModules = [...(row.legacy_modules || []),...(row.modules || []).filter(item=>item.plan==='manual' && item.enabled && !item.suspended).map(item=>item.key)];
  const baseFeatures: Record<string,FeatureKey[]> = {purchases:['purchases'],accounting:['better_ledgers'],banking:['banking','reconciliation']};
  for (const key of extraModules) if(modules.has(key)) grandfathered.push(...(baseFeatures[key] || []));
  return {planKey,active,modules:[...modules],features:[...new Set([...featuresForPlan(planKey),...grandfathered])],grandfathered};
}
