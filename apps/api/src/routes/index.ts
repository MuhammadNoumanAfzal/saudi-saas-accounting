import { Router, type IRouter } from "express";
import healthRouter from "./health";
import qaTrackerRouter from "./qaTracker";
import securityRouter from './security';
import foundationRouter from "./foundation";
import settingsAdminRouter from "./settingsAdmin";
import partiesRouter from "./parties";
import storageRouter from "./storage";
import catalogRouter from "./catalog";
import quotationsRouter from "./quotations";
import invoicesRouter from "./invoices";
import purchasesRouter from "./purchases";
import accountingRouter from "./accounting";
import accountingPeriodsRouter from './accountingPeriods';
import reportsRouter from "./reports";
import dashboardRouter from "./dashboard";
import auditLogsRouter from "./auditLogs";
import zatcaRouter from "./zatca";
import zatcaBulkRouter from './zatcaBulk';
import platformAdminRouter from "./platformAdmin";
import bankingRouter from "./banking";
import bankStatementsRouter from "./bankStatements";
import { enforcePlanFeature } from '../middlewares/planFeature';
import planAccessRouter from './planAccess';
import recurringInvoicesRouter from './recurringInvoices';
import approvalsRouter from './approvals';

const router: IRouter = Router();
router.use('/organizations/:organizationId', enforcePlanFeature);

router.use(healthRouter);
router.use(qaTrackerRouter);
router.use(securityRouter);
router.use(planAccessRouter);
router.use(platformAdminRouter);
router.use(settingsAdminRouter);
router.use(foundationRouter);
router.use(catalogRouter);
router.use(partiesRouter);
router.use(quotationsRouter);
router.use(invoicesRouter);
router.use(recurringInvoicesRouter);
router.use(approvalsRouter);
router.use(purchasesRouter);
router.use(accountingRouter);
router.use(accountingPeriodsRouter);
router.use(bankingRouter);
router.use(bankStatementsRouter);
router.use(reportsRouter);
router.use(dashboardRouter);
router.use(auditLogsRouter);
router.use(zatcaBulkRouter);
router.use(zatcaRouter);
router.use(storageRouter);



export default router;
