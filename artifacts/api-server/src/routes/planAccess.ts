import { Router } from 'express';
import { getOrCreateLocalUser,getMembership } from '../middlewares/auth';
import { loadPlanAccess } from '../lib/planAccess';
import { FEATURE_PLANS, PLANNED_FEATURES, PLAN_KEYS } from '@workspace/platform-core';
import { isUuid } from '../lib/partyStatement';
const router=Router();
router.get('/organizations/:organizationId/plan-access',async(req,res,next)=>{
  try {
    const org=String(req.params.organizationId);
    if(!isUuid(org))return void res.status(400).json({error:'Valid organization ID required.'});
    const user=await getOrCreateLocalUser(req);
    if(!user)return void res.status(401).json({error:'Unauthorized'});
    const membership=await getMembership(user.id,org);
    if(!membership || membership.status!=='ACTIVE')return void res.status(403).json({error:'Organization access denied'});
    res.set('Cache-Control','private, no-store').json({...await loadPlanAccess(org),featurePlans:FEATURE_PLANS,plannedFeatures:PLANNED_FEATURES,plans:PLAN_KEYS});
  }catch(error){next(error);}
});
export default router;
