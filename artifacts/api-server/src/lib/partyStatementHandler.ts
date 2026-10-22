import type { RequestHandler } from 'express';
import { getActiveBranchId } from './branchScope';
import { isUuid, loadPartyStatement, statementOptions, type StatementKind } from './partyStatement';
import { statementCsv, statementPdf, statementXlsx } from './partyStatementExport';

export function partyStatementHandler(kind: StatementKind, load = loadPartyStatement): RequestHandler {
  return async (req, res) => {
    try {
      const organizationId = String(req.params.organizationId), partyId = String(req.query[`${kind}Id`] || '');
      if (!isUuid(organizationId) || !isUuid(partyId)) return void res.status(400).json({ error: `A valid ${kind}Id and organization ID are required.` });
      const options = statementOptions(req.query);
      const branchId = req.query.branchId === 'all' && ['owner','admin'].includes(res.locals.partyMembership?.role)
        ? null : await getActiveBranchId(req, res, organizationId);
      const report = await load(kind, organizationId, partyId, branchId, options);
      if (!report) return void res.status(404).json({ error: `${kind} not found in this organization/branch.` });
      report.agingIncluded = res.locals.planAccess?.features.includes('advanced_aging') ?? true;
      res.set('Cache-Control','private, no-store');
      if (options.format === 'json') return void res.json({...report,aging:report.agingIncluded ? report.aging : undefined});
      const limit = options.format === 'pdf' ? 1000 : 5000;
      if (Math.max(report.total,report.overdueCount,report.unappliedCount) > limit) return void res.status(422).json({ error: `Export exceeds ${limit} rows per section. Narrow the date range or use CSV/Excel for longer statements.` });
      const filename = `${kind}-statement-${partyId}-${options.endDate}.${options.format}`;
      res.set('Content-Disposition',`attachment; filename="${filename}"`).set('X-Content-Type-Options','nosniff');
      if (options.format === 'csv') return void res.type('text/csv; charset=utf-8').send(statementCsv(report));
      if (options.format === 'xlsx') return void res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(await statementXlsx(report));
      return void res.type('application/pdf').send(await statementPdf(report));
    } catch (error) {
      const e = error as { statusCode?: number; message?: string };
      if (e.statusCode === 400) return void res.status(400).json({ error: e.message });
      req.log?.error({ err: error }, 'Party statement generation failed');
      res.status(503).json({ error: 'Statement could not be generated. Please retry or contact your administrator.' });
    }
  };
}
