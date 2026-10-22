import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../../../lib/db/package.json',import.meta.url));
const {Pool}=require('pg');
if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL is required.');
const pool=new Pool({connectionString:process.env.DATABASE_URL});
try{
 await pool.query(await readFile(new URL('../../../lib/db/migrations/20261003_document_approvals.sql',import.meta.url),'utf8'));
 console.log('Document approval migration applied. Existing posted financial records were not rewritten.');
}finally{await pool.end();}
