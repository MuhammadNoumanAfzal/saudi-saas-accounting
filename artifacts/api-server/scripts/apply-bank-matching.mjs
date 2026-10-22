import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../../../lib/db/package.json',import.meta.url)),{Pool}=require('pg');
if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL is required.');
const pool=new Pool({connectionString:process.env.DATABASE_URL});
try{await pool.query(fs.readFileSync(new URL('../../../lib/db/migrations/20261004_bank_matching_groups.sql',import.meta.url),'utf8'));console.log('Advanced bank matching migration applied.');}finally{await pool.end();}
