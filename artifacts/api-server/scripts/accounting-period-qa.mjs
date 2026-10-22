import pg from '../../../lib/db/node_modules/pg/lib/index.js';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const schema = 'period_qa_' + randomUUID().replaceAll('-', '');
const client = await pool.connect();
let checks = 0;
const org = randomUUID(), otherOrg = randomUUID(), branch = randomUUID(), otherBranch = randomUUID();
const owner = randomUUID(), accountant = randomUUID(), admin = randomUUID();
async function fails(run, pattern) {
  await assert.rejects(run, pattern); checks++;
}
async function actor(id) { await client.query("select set_config('app.period_actor_id',$1,false)", [id]); }
async function period(start, end, scope = null) {
  await actor(owner);
  const p = (await client.query(`insert into accounting_periods(organization_id,branch_id,name,start_date,end_date,last_reason,created_by)
    values($1,$2,'QA period',$3,$4,'Reviewed QA definition',$5) returning *`, [org,scope,start,end,owner])).rows[0];
  await actor(accountant);
  await client.query("update accounting_periods set status='REVIEWED',last_reason='Accountant review' where id=$1", [p.id]);
  await actor(owner);
  await client.query("update accounting_periods set status='CLOSED',last_reason='Owner approved close' where id=$1", [p.id]);
  return p.id;
}
async function journal(date, type = 'MANUAL_JOURNAL', source = randomUUID(), scope = branch, status = 'POSTED', posting = date, connection = client) {
  return (await connection.query(`insert into journal_entries(id,organization_id,branch_id,entry_date,posting_date,status,source_document_type,source_document_id)
    values($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [randomUUID(),org,scope,date,posting,status,type,source])).rows[0].id;
}
async function connect() { const c=await pool.connect();await c.query(`set search_path to ${schema},public`);return c; }
try {
  await client.query(`create schema ${schema};set search_path to ${schema},public;
    create table organizations(id uuid primary key);
    create table users(id uuid primary key);
    create table organization_branches(id uuid primary key,organization_id uuid,status text);
    create table organization_memberships(organization_id uuid,user_id uuid,branch_id uuid,role text,status text);
    create table journal_entries(id uuid primary key,organization_id uuid,branch_id uuid,entry_date timestamptz,posting_date timestamptz,status text,source_document_type text,source_document_id uuid);
    create table invoices(id uuid primary key,organization_id uuid,branch_id uuid,issue_date timestamptz);
    create table purchase_bills(id uuid primary key,organization_id uuid,branch_id uuid,bill_date timestamptz);
    create table expenses(id uuid primary key,organization_id uuid,branch_id uuid,expense_date timestamptz);`);
  await client.query('insert into organizations values($1),($2)', [org,otherOrg]);
  await client.query('insert into users values($1),($2),($3)', [owner,accountant,admin]);
  await client.query("insert into organization_branches values($1,$2,'ACTIVE'),($3,$4,'ACTIVE')", [branch,org,otherBranch,otherOrg]);
  await client.query("insert into organization_memberships values($1,$2,null,'owner','ACTIVE'),($1,$3,null,'accountant','ACTIVE'),($1,$4,null,'admin','ACTIVE')", [org,owner,accountant,admin]);
  await client.query(readFileSync(new URL('../../../lib/db/migrations/20261004_accounting_periods.sql', import.meta.url), 'utf8'));
  const jan = await period('2026-01-01','2026-01-31');
  for (const type of ['INVOICE','PURCHASE_BILL','EXPENSE','CUSTOMER_PAYMENT','SUPPLIER_PAYMENT','MANUAL_JOURNAL','BANK_ADJUSTMENT','BANK_MATCH_FEE'])
    await fails(()=>journal('2026-01-15T12:00:00Z',type), /ACCOUNTING_PERIOD_CLOSED/);
  await fails(()=>journal('2026-02-05T12:00:00Z','MANUAL_JOURNAL',randomUUID(),branch,'POSTED','2026-01-15T12:00:00Z'), /ACCOUNTING_PERIOD_CLOSED/);
  const draft = await journal('2026-01-15T12:00:00Z','MANUAL_JOURNAL',randomUUID(),branch,'DRAFT');
  await client.query("update journal_entries set entry_date='2026-02-10',posting_date='2026-02-10' where id=$1", [draft]);
  await fails(()=>client.query("update journal_entries set status='POSTED' where id=$1",[draft]), /ACCOUNTING_PERIOD_CLOSED/);
  for (const [table,column,type] of [['invoices','issue_date','INVOICE'],['purchase_bills','bill_date','PURCHASE_BILL'],['expenses','expense_date','EXPENSE']]) {
    const id=randomUUID();await client.query(`insert into ${table} values($1,$2,$3,'2026-01-15')`,[id,org,branch]);
    await client.query(`update ${table} set ${column}='2026-02-15' where id=$1`,[id]);
    await fails(()=>journal('2026-02-15',type,id), /ACCOUNTING_PERIOD_CLOSED/);
    await journal('2026-02-16','CUSTOMER_PAYMENT',id);
  }
  await actor(admin);
  await fails(()=>client.query("update accounting_periods set status='OPEN',last_reason='Unauthorized reopen' where id=$1",[jan]), /owner or accountant/);
  await actor(accountant);
  await fails(()=>client.query("update accounting_periods set status='OPEN',last_reason='Unauthorized reopen' where id=$1",[jan]), /Only an owner/);
  await actor(owner);
  await client.query("update accounting_periods set status='OPEN',last_reason='Owner approved reopen' where id=$1",[jan]);
  await journal('2026-01-16');
  await fails(()=>client.query("update accounting_periods set status='CLOSED',last_reason='Skipped review attempt' where id=$1",[jan]), /Invalid accounting period transition/);
  await fails(()=>client.query("update accounting_periods set status='REVIEWED',last_reason='Owner review attempt' where id=$1",[jan]), /accountant must review/);
  await actor(accountant);await client.query("update accounting_periods set status='REVIEWED',last_reason='Second accountant review' where id=$1",[jan]);
  await actor(owner);await client.query("update accounting_periods set status='CLOSED',last_reason='Second owner close' where id=$1",[jan]);
  await fails(()=>client.query('delete from accounting_period_events where period_id=$1',[jan]), /immutable/);
  await fails(()=>client.query("update accounting_date_origins set entry_date='2026-03-01'"), /immutable/);
  await fails(()=>client.query("update accounting_periods set start_date='2026-01-02' where id=$1",[jan]), /immutable/);
  await fails(()=>period('2026-01-20','2026-02-20'), /overlap/);
  await fails(()=>period('2026-03-01','2026-03-31',otherBranch), /does not belong/);
  await period('2026-03-01','2026-03-31',branch);
  await fails(()=>journal('2026-03-15'), /ACCOUNTING_PERIOD_CLOSED/);
  await fails(()=>journal('2026-03-15','MANUAL_JOURNAL',randomUUID(),null), /ACCOUNTING_PERIOD_CLOSED/);
  const openBranch=randomUUID();await client.query("insert into organization_branches values($1,$2,'ACTIVE')",[openBranch,org]);
  await journal('2026-03-15','MANUAL_JOURNAL',randomUUID(),openBranch);
  const original=await journal('2026-04-05');await period('2026-04-01','2026-04-30');
  await fails(()=>journal('2026-05-05','BANK_ADJUSTMENT_REVERSAL',original), /ACCOUNTING_PERIOD_CLOSED/);
  await fails(()=>journal('2026-05-05','BANK_ADJUSTMENT_REVERSAL',randomUUID()), /linked owned posted/);
  const group=randomUUID();await journal('2026-06-05','BANK_MATCH_FEE',group);await period('2026-06-01','2026-06-30');
  await fails(()=>journal('2026-07-05','BANK_MATCH_FEE_REVERSAL',group), /ACCOUNTING_PERIOD_CLOSED/);
  assert.equal((await client.query('select count(*)::int as n from accounting_period_events where period_id=$1',[jan])).rows[0].n,6);checks++;
  // Close/post serialization, including a transaction holding an older RR snapshot.
  const p = await period('2026-08-01','2026-08-31');
  await actor(owner);await client.query("update accounting_periods set status='OPEN',last_reason='Concurrency test reopen' where id=$1",[p]);
  await actor(accountant);await client.query("update accounting_periods set status='REVIEWED',last_reason='Concurrency test review' where id=$1",[p]);
  const a=await connect(),b=await connect();
  try {
    await a.query('begin');await a.query("select set_config('app.period_actor_id',$1,true)",[owner]);
    await a.query("update accounting_periods set status='CLOSED',last_reason='Concurrency test close' where id=$1",[p]);
    const attempted=journal('2026-08-05','MANUAL_JOURNAL',randomUUID(),branch,'POSTED','2026-08-05',b).then(()=>({ok:true}),e=>({error:e}));
    await a.query('commit');const outcome=await attempted;assert.match(outcome.error?.message||'',/ACCOUNTING_PERIOD_CLOSED/);checks++;
    await actor(owner);await client.query("update accounting_periods set status='OPEN',last_reason='Snapshot test reopen' where id=$1",[p]);
    await actor(accountant);await client.query("update accounting_periods set status='REVIEWED',last_reason='Snapshot test review' where id=$1",[p]);
    await b.query('begin isolation level repeatable read');await b.query('select count(*) from accounting_period_mutex');
    await actor(owner);await client.query("update accounting_periods set status='CLOSED',last_reason='Snapshot test close' where id=$1",[p]);
    await fails(()=>journal('2026-08-05','MANUAL_JOURNAL',randomUUID(),branch,'POSTED','2026-08-05',b), /could not serialize/);
    await b.query('rollback');
    await actor(owner);await client.query("update accounting_periods set status='OPEN',last_reason='Post first test reopen' where id=$1",[p]);
    await actor(accountant);await client.query("update accounting_periods set status='REVIEWED',last_reason='Post first test review' where id=$1",[p]);
    await b.query('begin');const posted=await journal('2026-08-10','MANUAL_JOURNAL',randomUUID(),branch,'POSTED','2026-08-10',b);
    await a.query('begin');await a.query("select set_config('app.period_actor_id',$1,true)",[owner]);
    const closing=a.query("update accounting_periods set status='CLOSED',last_reason='Post first test close' where id=$1",[p]);
    await b.query('commit');await closing;await a.query('commit');
    assert.equal((await client.query('select status from journal_entries where id=$1',[posted])).rows[0].status,'POSTED');checks++;
  } finally {await a.query('rollback');await b.query('rollback');await a.query('set search_path to public');await b.query('set search_path to public');a.release();b.release();}
  console.log(`PASS: ${checks} period guard assertions; isolated migration, source dates, roles, branches, reversals, immutable audit and concurrent close/post.`);
} finally {
  await client.query('rollback');await client.query('set search_path to public');
  if (!/^period_qa_[a-f0-9]{32}$/.test(schema)) throw new Error('Invalid cleanup scope');
  await client.query(`drop schema if exists ${schema} cascade`);client.release();await pool.end();
}
