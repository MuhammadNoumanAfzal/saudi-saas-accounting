import type { RequestHandler } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '@workspace/db';
import ExcelJS from 'exceljs';
import { getActiveBranchId } from './branchScope';
import { isUuid, StatementValidationError } from './partyStatement';
import { aggregateQuery, aggregateReport, ledgerQuery, historyQuery, reportOptions, vatQuery, vatReport, type AccountAggregate, type ReportKind } from './financialReports';
import { safeCsvCell } from './partyStatementExport';
import { generateReportPdf, pdfFontsCss } from './invoicePdf';

export function financialExportRows(kind: ReportKind, report: Record<string, any>): unknown[][] {
  const rows: unknown[][] = [[kind,report.currency],['Period',report.startDate,report.endDate],['As of',report.asOfDate || report.endDate],
    ['Source',report.source],['Branch',report.branchId || 'All accessible branches'],['Timezone','Asia/Riyadh'],
    ...(report.warnings || []).map((warning: string)=>['Review warning',warning])];
  for (const [key,value] of Object.entries(report)) {
    if (typeof value==='string' && /^-?\d+\.\d{2}$/.test(value)) rows.push([key,value]);
  }
  if (kind==='account-ledger') rows.push([],['Date','Reference','Source','Description','Debit','Credit','Running balance'],
    ...report.entries.map((r:any)=>[r.date,r.reference,r.source,r.description,r.debit,r.credit,r.runningBalance]));
  if (kind==='trial-balance') rows.push([],['Code','Account','Type','Debit','Credit','Net balance','Period debit','Period credit'],
    ...report.items.map((r:any)=>[r.code,r.nameEnglish,r.type,r.debit,r.credit,r.netBalance,r.periodDebit,r.periodCredit]));
  for (const key of ['revenueCategories','costOfSalesCategories','expenseCategories','assetsSections','liabilitiesSections','equitySections']) {
    for (const section of report[key] || []) rows.push([],[section.titleEn || section.categoryNameEn,section.totalBalance || section.totalAmount],
      ['Code','Account','Amount'],...(section.accounts || section.items).map((a:any)=>[a.code,a.nameEnglish,a.balance || a.amount]));
  }
  for (const key of ['salesBoxes','purchaseBoxes']) {
    if (report[key]) rows.push([],[key,'Taxable amount','VAT'],...report[key].map((b:any)=>[b.titleEn,b.taxableAmount,b.vatAmount]));
  }
  if (report.classificationNotice) rows.push(['VAT classification notice',report.classificationNotice]);
  return rows;
}
export const financialCsv = (kind: ReportKind, report: Record<string, any>) =>
  '\ufeff'+financialExportRows(kind,report).map(row=>row.map(safeCsvCell).join(',')).join('\r\n');
const escape = (value: unknown) => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]!);
export function financialReportHandler(kind: ReportKind): RequestHandler {
  return async (req,res) => {
    try {
      const org=String(req.params.organizationId);
      if (!isUuid(org)) return void res.status(400).json({error:'A valid organization id is required.'});
      const o=reportOptions(req.query);
      const membership=res.locals.partyMembership;
      if (!['owner','admin','accountant','viewer'].includes(membership?.role)) return void res.status(403).json({error:'Your role cannot view financial reports.'});
      const explicit=String(req.query.branchId || req.headers['x-branch-id'] || '');
      if (explicit && explicit!=='all' && !isUuid(explicit)) return void res.status(400).json({error:'A valid branch id is required.'});
      const branch=explicit==='all' && ['owner','admin'].includes(membership.role) ? null : await getActiveBranchId(req,res,org);
      if (o.format==='pdf' && !res.locals.planAccess?.features?.includes('server_pdfs')) return void res.status(403).json({error:'Server PDF exports require the server PDFs entitlement.',upgradeRequired:true});
      const accountId=String(req.query.accountId || '');
      if (kind==='account-ledger' && !isUuid(accountId)) return void res.status(400).json({error:'Select a valid account.'});
      // Repeatable-read keeps report totals and history diagnostics on the same immutable snapshot.
      const report=await db.transaction(async tx=>{
        await tx.execute(sql`set transaction isolation level repeatable read, read only`);
        let data: Record<string,any>;
        if (kind==='account-ledger') {
          const result=await tx.execute(ledgerQuery(org,accountId,branch,o));
          if (!result.rows.length) return null;
          data={...result.rows[0].report as object,currency:o.currency,startDate:o.startDate,endDate:o.endDate,source:'POSTED_JOURNAL_LINES',timezone:'Asia/Riyadh'};
        } else if (kind==='zatca-vat-return') {
          const result=await tx.execute(vatQuery(org,branch,o));
          data=vatReport(result.rows[0].report as Parameters<typeof vatReport>[0],o);
        } else {
          const result=await tx.execute(aggregateQuery(org,branch,o));
          data=aggregateReport(kind,result.rows as AccountAggregate[],o);
        }
        const diagnostics=(await tx.execute(historyQuery(org,branch,o))).rows[0];
        const historyWarnings=Object.values(diagnostics).some(n=>Number(n)>0)
          ? ['Historical cancellations, missing document postings, or legacy reversed statuses require review. Deleted postings cannot be reconstructed from current document status.'] : [];
        return {...data,branchId:branch,historyDiagnostics:diagnostics,warnings:[...(data.warnings || []),...historyWarnings]};
      });
      if (!report) return void res.status(404).json({error:'Account not found in this organization.'});
      res.setHeader('Cache-Control','private, no-store');
      if (o.format==='json') return void res.json(report);
      const limit=o.format==='pdf'?1000:5000;
      if ('total' in report && Number(report.total)>limit) return void res.status(422).json({error:'Export exceeds '+limit+' rows. Narrow the date range; no partial export was generated.'});
      const filename=kind+'-'+o.endDate+'.'+o.format;
      res.setHeader('Content-Disposition','attachment; filename="'+filename+'"');
      if (o.format==='csv') return void res.type('text/csv').send(financialCsv(kind,report));
      const rows=financialExportRows(kind,report);
      if (o.format==='xlsx') {
        const workbook=new ExcelJS.Workbook(),sheet=workbook.addWorksheet('Report');
        sheet.addRows(rows);sheet.columns=Array.from({length:8},(_,i)=>({width:i===3?50:24}));
        sheet.eachRow(row=>{row.alignment={wrapText:true,vertical:'top'};});
        res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(Buffer.from(await workbook.xlsx.writeBuffer()));return;
      }
      const html='<!doctype html><html><head><meta charset="utf-8"><style>'+pdfFontsCss()+
        'body{font:10px Noto,NotoArabic,sans-serif}table{width:100%;border-collapse:collapse;table-layout:fixed}td{padding:5px;border-bottom:1px solid #ddd;overflow-wrap:anywhere;vertical-align:top}tr{break-inside:avoid}</style></head><body><h1>'+escape(kind)+
        '</h1><table>'+rows.map(row=>'<tr>'+row.map(value=>'<td><bdi dir="auto">'+escape(value)+'</bdi></td>').join('')+'</tr>').join('')+'</table></body></html>';
      res.type('application/pdf').send(await generateReportPdf(html));
    } catch(error) {
      if (error instanceof StatementValidationError) return void res.status(400).json({error:error.message});
      if (error instanceof Error && error.message==='Selected branch is not active for this organization.') return void res.status(403).json({error:error.message});
      console.error('[financial-report]',kind,error);
      res.status(503).json({error:'Report could not be generated. No financial records were changed.'});
    }
  };
}

