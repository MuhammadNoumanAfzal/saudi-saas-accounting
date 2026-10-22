import pg from '../../../lib/db/node_modules/pg/lib/index.js';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
const p=new pg.Pool({connectionString:process.env.DATABASE_URL}),c=await p.connect(),schema='security_qa_'+randomUUID().replaceAll('-','');
try{
 await c.query(`create schema ${schema};set search_path to ${schema},public;create table users(id uuid primary key)`);
 await c.query(readFileSync(new URL('../../../lib/db/migrations/20261004_security_events.sql',import.meta.url),'utf8'));
 const id=randomUUID();await c.query('insert into users values($1)',[id]);
 await c.query("insert into account_security_events(user_id,action,result,preserve_current) values($1,'sessions.revoke','REQUESTED',false)",[id]);
 await assert.rejects(()=>c.query("update account_security_events set result='COMPLETED'"),/immutable/);
 await assert.rejects(()=>c.query('delete from account_security_events'),/immutable/);
 await assert.rejects(()=>c.query('delete from users where id=$1',[id]),/foreign key/);
 console.log('PASS: additive security migration and immutable audit/FK assertions in an isolated schema.');
}finally{
 await c.query('rollback');await c.query('set search_path to public');if(!/^security_qa_[a-f0-9]{32}$/.test(schema))throw Error('Invalid cleanup');
 await c.query(`drop schema if exists ${schema} cascade`);c.release();await p.end();
}
