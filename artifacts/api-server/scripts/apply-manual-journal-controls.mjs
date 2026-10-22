import {readFile} from 'node:fs/promises';
import pg from '../../../lib/db/node_modules/pg/lib/index.js';
if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL is required.');
const local=/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL);
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,ssl:local?false:{rejectUnauthorized:false}});
try {
 await pool.query(await readFile(new URL('../../../lib/db/migrations/20261010_manual_journal_controls.sql',import.meta.url),'utf8'));
 console.log('Manual journal controls applied. Existing entries and period definitions were preserved.');
}finally{await pool.end();}
