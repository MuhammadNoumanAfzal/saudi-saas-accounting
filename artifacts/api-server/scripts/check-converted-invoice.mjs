import pg from '../../../lib/db/node_modules/pg/lib/index.js';
const pool = new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL)?false:{rejectUnauthorized:false}});
try {
  const result = await pool.query(`select i.id,i.organization_id,i.branch_id,i.invoice_number,i.status,i.issue_date,i.currency,i.subtotal,i.tax_amount,i.total_amount,i.quotation_id,q.status as quotation_status,q.converted_invoice_id,
    (select count(*)::int from journal_entries j where j.organization_id=i.organization_id and j.source_document_type='INVOICE' and j.source_document_id=i.id) as journals
    from invoices i left join quotations q on q.id=i.quotation_id and q.organization_id=i.organization_id where i.invoice_number=$1`,[process.argv[2] || 'INV-00002']);
  console.log(JSON.stringify(result.rows));
  if (result.rows.length === 1) {
    const lines = await pool.query(`select j.entry_number,j.status,j.total_debit,j.total_credit,a.code,l.debit,l.credit,l.party_id
      from journal_entries j join journal_entry_lines l on l.journal_entry_id=j.id join accounts a on a.id=l.account_id
      where j.organization_id=$1 and j.source_document_type='INVOICE' and j.source_document_id=$2 order by l.sort_order`, [result.rows[0].organization_id,result.rows[0].id]);
    console.log(JSON.stringify(lines.rows));
  }
} finally { await pool.end(); }
