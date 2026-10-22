import { Router } from 'express';
import { requireAuthentication } from '../middlewares/auth';
import { requireModule } from '../middlewares/moduleEntitlement';
import { getActiveBranchId } from '../lib/branchScope';
import { loadDashboardAnalytics } from '../lib/dashboardAnalytics';
import { writeAuditLog } from '../lib/audit';
const router=Router();
router.use(requireAuthentication);
router.use('/organizations/:organizationId',requireModule('finance',['/dashboard']));
router.get('/organizations/:organizationId/dashboard/analytics',async(req,res)=>{
 try {
  const org=String(req.params.organizationId),branch=await getActiveBranchId(req,res,org);
  const analytics=await loadDashboardAnalytics(org,branch);
  void writeAuditLog({req,action:'dashboard.analytics_viewed',entityType:'dashboard',organizationId:org}).catch(()=>{});
  res.set('Cache-Control','private, no-store').json(analytics);
 }catch(error:any){res.status(500).json({error:'Failed to fetch dashboard analytics'});}
});
export default router;
