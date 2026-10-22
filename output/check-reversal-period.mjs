import pg from '../lib/db/node_modules/pg/lib/index.js';
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL)?false:{rejectUnauthorized:false}});
try {
 const {rows}=await pool.query(`select id,organization_id,branch_id,entry_number,status,entry_date::date::text,posting_date::date::text from journal_entries where id=$1`,['5c2c70aa-1942-4c39-931e-9cf061ad362d']);
 console.log(JSON.stringify(rows));
 if(rows.length){const j=rows[0];for(const date of [j.entry_date,j.posting_date,'2026-10-10']){try{await pool.query('select accounting_assert_date_open($1::uuid,$2::uuid,$3::date)',[j.organization_id,j.branch_id,date]);console.log(JSON.stringify({date,allowed:true}));}catch(e){console.log(JSON.stringify({date,allowed:false,error:e.message}));}}
 console.log(JSON.stringify((await pool.query("select id,entry_number,status from journal_entries where organization_id=$1 and source_document_type='MANUAL_JOURNAL_REVERSAL' and source_document_id=$2",[j.organization_id,j.id])).rows));}
} finally {await pool.end();}
