import { Router, type IRouter } from "express";
import { requireAuthentication } from "../middlewares/auth";
import { requireModule } from "../middlewares/moduleEntitlement";
import { partyStatementHandler } from "../lib/partyStatementHandler";
import { financialReportHandler } from "../lib/financialReportHandler";
import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { isUuid } from '../lib/partyStatement';
import { reportOptions } from '../lib/financialReports';

const router: IRouter = Router();
router.use(requireAuthentication);
router.use("/organizations/:organizationId", requireModule("reports", ['/reports']));
router.get('/organizations/:organizationId/reports/ledger-accounts',async(req,res)=>{
  try {
    const org=String(req.params.organizationId);
    if(!isUuid(org)) return void res.status(400).json({error:'A valid organization id is required.'});
    if(!['owner','admin','accountant','viewer'].includes(res.locals.partyMembership?.role))return void res.status(403).json({error:'Your role cannot view financial reports.'});
    const o=reportOptions(req.query);
    const result=await db.execute(sql`with owned as (select id as "accountId",code,name_english as "nameEnglish",name_arabic as "nameArabic"
      from accounts where organization_id=${org}) select jsonb_build_object('total',(select count(*) from owned),'items',
      coalesce((select jsonb_agg(to_jsonb(p) order by p.code,p."accountId") from
        (select * from owned order by code,"accountId" limit ${o.pageSize} offset ${(o.page-1)*o.pageSize}) p),'[]'::jsonb)) as report`);
    res.setHeader('Cache-Control','private, no-store');res.json(result.rows[0].report);
  } catch(error){res.status(400).json({error:error instanceof Error?error.message:'Account filters are invalid.'});}
});
router.get("/organizations/:organizationId/reports/profit-and-loss", financialReportHandler("profit-and-loss"));
router.get("/organizations/:organizationId/reports/balance-sheet", financialReportHandler("balance-sheet"));
router.get("/organizations/:organizationId/reports/zatca-vat-return", financialReportHandler("zatca-vat-return"));
router.get("/organizations/:organizationId/reports/account-ledger", financialReportHandler("account-ledger"));
router.get("/organizations/:organizationId/reports/customer-statement", partyStatementHandler("customer"));
router.get("/organizations/:organizationId/reports/supplier-statement", partyStatementHandler("supplier"));
export default router;
