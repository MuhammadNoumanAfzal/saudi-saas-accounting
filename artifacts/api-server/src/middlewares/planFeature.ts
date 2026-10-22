import type { RequestHandler } from 'express';
import { FEATURE_PLANS, featureForApi } from '@workspace/platform-core';
import { getOrCreateLocalUser, getMembership } from './auth';
import { loadPlanAccess } from '../lib/planAccess';
import { isUuid } from '../lib/partyStatement';

export const enforcePlanFeature: RequestHandler = async (req, res, next) => {
  const feature = featureForApi(req.method, req.path, req.query);
  if (!feature) return next();
  try {
    const org = String(req.params.organizationId || '');
    if (!isUuid(org)) return void res.status(400).json({error:'Valid organization ID required.'});
    const user = await getOrCreateLocalUser(req);
    if (!user) return void res.status(401).json({error:'Unauthorized'});
    const membership = await getMembership(user.id, org);
    if (!membership || membership.status !== 'ACTIVE') return void res.status(403).json({error:'Organization access denied'});
    const access = await loadPlanAccess(org);
    res.locals.planAccess = access;
    res.locals.planOrganizationId = org;
    res.locals.partyUser = user; res.locals.partyMembership = membership;
    if (!access.features.includes(feature)) return void res.status(403).json({
      error:access.active ? 'This feature requires a higher plan.' : 'Subscription access is inactive.',
      code:'PLAN_ACCESS_DENIED',featureKey:feature,requiredPlan:FEATURE_PLANS[feature],upgradeRequired:access.active,
    });
    next();
  } catch(error) { next(error); }
};
