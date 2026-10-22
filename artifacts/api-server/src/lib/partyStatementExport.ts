import ExcelJS from 'exceljs';
import { generateReportPdf, pdfFontsCss } from './invoicePdf';
import type { PartyStatement } from './partyStatement';

const escape = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]!);
const agingValues = (s: PartyStatement) => [s.aging.current, s.aging.days1to30, s.aging.days31to60, s.aging.days61to90, s.aging.days90plus];
export function safeCsvCell(value: unknown) {
  const text = String(value ?? '');
  return `"${(/^[\s]*[=+@-]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text) ? "'" : '') + text.replace(/"/g, '""')}"`;
}
export function statementExportRows(s: PartyStatement) {
  return [['Statement', s.partyType, s.partyName, s.currency], ['Period', s.startDate, s.endDate],
    ['Opening balance', s.openingBalance], ['Period debit', s.totalDebit], ['Period credit', s.totalCredit], ['Closing balance', s.closingBalance],
    ...(s.agingIncluded === false ? [] : [['Aging', 'Current', '1-30', '31-60', '61-90', '90+'], ['Outstanding', ...agingValues(s)]]),
    [], ['Date', 'Type', 'Reference', 'Description', 'Debit', 'Credit', 'Balance'],
    ...s.entries.map(r => [r.date.slice(0,10),r.type,r.reference,r.description,r.debit,r.credit,r.balance]),
    [], ['Overdue documents', 'Due date', 'Days overdue', 'Outstanding'],
    ...s.overdue.map(r => [r.reference,r.dueDate?.slice(0,10) || '',String(r.daysOverdue),r.outstanding]),
    [], ['Unallocated payments / credits', 'Type', 'Amount'], ...s.unapplied.map(r => [r.reference,r.type,r.amount]),
    ...(s.warnings || []).map(warning=>['Review warning',warning])];
}
export function statementCsv(s: PartyStatement) {
  return '\ufeff' + statementExportRows(s).map(row => row.map(safeCsvCell).join(',')).join('\r\n');
}
export async function statementXlsx(s: PartyStatement) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Statement', { views: [{ state: 'frozen', ySplit: 10 }] });
  sheet.addRows(statementExportRows(s));
  sheet.columns = [22,25,28,55,20,20,20].map(width => ({ width }));
  sheet.eachRow(row => { row.alignment = { vertical: 'top', wrapText: true }; });
  [1,3,4,5,6,7,10].forEach(index => {
    const row = sheet.getRow(index); row.font = { bold: true, color: { argb: 'FF087E60' } };
  });
  const headerRow = s.agingIncluded === false ? 8 : 10;
  sheet.autoFilter = { from: `A${headerRow}`, to: `G${headerRow+s.entries.length}` };
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
export function statementHtml(s: PartyStatement) {
  const cell = (v: unknown) => `<td><bdi dir="auto">${escape(v)}</bdi></td>`;
  const table = (headers: string[], rows: unknown[][]) => `<table><thead><tr>${headers.map(h=>`<th>${escape(h)}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map(r=>`<tr>${r.map(cell).join('')}</tr>`).join('') : `<tr><td colspan="${headers.length}">No entries / \u0644\u0627 \u062a\u0648\u062c\u062f \u062d\u0631\u0643\u0627\u062a</td></tr>`}</tbody></table>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>${pdfFontsCss()}
    body{font:10px Noto,NotoArabic,sans-serif;color:#21342e;line-height:1.5;margin:0}h1{font-size:22px;margin:0}h2{font-size:13px;margin:16px 0 8px;color:#087e60}
    header{border-bottom:2px solid #087e60;padding-bottom:12px}.arabic{font-family:NotoArabic;direction:rtl}p{margin:5px 0;overflow-wrap:anywhere}
    table{width:100%;table-layout:fixed;border-collapse:collapse;margin-bottom:12px}thead{display:table-header-group}th{background:#edf4f1;text-align:left}
    th,td{padding:6px 5px;border-bottom:1px solid #dce5e2;vertical-align:top;overflow-wrap:anywhere}tr{break-inside:avoid}footer{font-size:9px;margin-top:16px;color:#566763}
  </style></head><body><header><h1>${s.partyType === 'CUSTOMER' ? 'Customer' : 'Supplier'} Statement</h1>
    <p class="arabic">\u0643\u0634\u0641 \u062d\u0633\u0627\u0628 ${s.partyType === 'CUSTOMER' ? '\u0627\u0644\u0639\u0645\u064a\u0644' : '\u0627\u0644\u0645\u0648\u0631\u062f'}</p>
    <p>${escape(s.organizationName)}</p><p><strong>${escape(s.partyName)}</strong> <span class="arabic">${escape(s.partyNameAr)}</span></p>
    <p>${escape(s.startDate)} - ${escape(s.endDate)} | ${escape(s.currency)} | Asia/Riyadh</p></header>
    <h2>Balance summary / \u0645\u0644\u062e\u0635 \u0627\u0644\u0623\u0631\u0635\u062f\u0629</h2>${table(['Opening','Debits','Credits','Closing'],[[s.openingBalance,s.totalDebit,s.totalCredit,s.closingBalance]])}
    ${s.agingIncluded === false ? '' : `<h2>Aging as of ${escape(s.endDate)} / \u0623\u0639\u0645\u0627\u0631 \u0627\u0644\u062f\u064a\u0648\u0646</h2>${table(['Current','1-30','31-60','61-90','90+'],[agingValues(s)])}`}
    <h2>Transactions / \u0627\u0644\u062d\u0631\u0643\u0627\u062a</h2>${table(['Date','Type / Reference','Description','Debit','Credit','Balance'],s.entries.map(r=>[r.date.slice(0,10),`${r.type}\n${r.reference}`,r.description,r.debit,r.credit,r.balance]))}
    <h2>Overdue documents / \u0627\u0644\u0645\u0633\u062a\u062d\u0642\u0627\u062a \u0627\u0644\u0645\u062a\u0623\u062e\u0631\u0629</h2>${table(['Reference','Due date','Days overdue','Outstanding'],s.overdue.map(r=>[r.reference,r.dueDate?.slice(0,10) || '-',r.daysOverdue,r.outstanding]))}
    <h2>Unallocated payments / credits</h2>${table(['Reference','Type','Amount'],s.unapplied.map(r=>[r.reference,r.type,r.amount]))}
    <footer>Posted control-account movements only. Credits are not automatically allocated. Documents without a due date are current.
    ${s.unpostedDocumentCount ? `${s.unpostedDocumentCount} issued documents have no posted control-account movements; review posting.` : ''}
    ${(s.warnings || []).map(escape).join('<br>')}</footer></body></html>`;
}
export async function statementPdf(s: PartyStatement) { return generateReportPdf(statementHtml(s)); }
