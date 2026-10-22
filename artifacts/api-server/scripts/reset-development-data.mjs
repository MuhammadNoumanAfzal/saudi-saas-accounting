import {createRequire} from 'node:module';
const require=createRequire(new URL('../../../lib/db/package.json',import.meta.url));
const {Pool}=require('pg');
if(!process.argv.includes('--confirm-development-reset-no-backup'))throw Error('Explicit development reset confirmation required.');
if(process.env.NODE_ENV==='production'||!process.env.CLERK_SECRET_KEY?.startsWith('sk_test_'))throw Error('Refusing reset: Clerk test credentials and development environment required.');
if(!process.env.DATABASE_URL)throw Error('DATABASE_URL required.');
async function clerk(path,method='GET'){
 const r=await fetch('https://api.clerk.com/v1/'+path,{method,headers:{Authorization:'Bearer '+process.env.CLERK_SECRET_KEY},signal:AbortSignal.timeout(30000)});
 const b=r.status===204?null:await r.json();
 if(!r.ok){if(path.startsWith('organizations?')&&b?.errors?.some(e=>e.code==='organization_not_enabled_in_instance'))return {data:[],disabled:true};throw Error(`Clerk ${method} ${path.split('?')[0]} failed: HTTP ${r.status}`);}return b;
}
const rows=b=>Array.isArray(b)?b:b.data;
async function clear(resource){let deleted=0;for(let batch=0;batch<1000;batch++){
 const b=await clerk(resource+'?limit=100&offset=0'+(resource==='invitations'?'&status=pending':'')),items=rows(b);
 if(!Array.isArray(items))throw Error('Unexpected Clerk response');if(!items.length)return {deleted,disabled:!!b.disabled};
 for(const item of items){if(!/^[a-z]+_[A-Za-z0-9]+$/.test(item.id))throw Error('Invalid resource ID');await clerk(resource+'/'+encodeURIComponent(item.id)+(resource==='invitations'?'/revoke':''),resource==='invitations'?'POST':'DELETE');deleted++;}
 }throw Error('Reset batch limit exceeded');}
const pool=new Pool({connectionString:process.env.DATABASE_URL}),quote=s=>'"'+s.replaceAll('"','""')+'"';
try{
 await clerk('users?limit=1');await clerk('organizations?limit=1');await clerk('invitations?limit=1&status=pending');
 const tables=(await pool.query("select tablename from pg_tables where schemaname='public' order by tablename")).rows.map(r=>r.tablename);
 if(!['organizations','invoices','users'].every(t=>tables.includes(t)))throw Error('Connected database does not match application');
 const c=await pool.connect();try{await c.query('BEGIN');await c.query("SET LOCAL lock_timeout='10s';SET LOCAL statement_timeout='60s'");
 // No CASCADE: unexpected managed-schema dependencies must abort safely.
 await c.query('TRUNCATE TABLE '+tables.map(t=>'public.'+quote(t)).join(',')+' RESTART IDENTITY');await c.query('COMMIT');
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 console.log(JSON.stringify({applicationTablesCleared:tables.length,backupCreated:false}));
 console.log(JSON.stringify({clerkOrganizations:await clear('organizations'),clerkInvitations:await clear('invitations'),clerkUsers:await clear('users')}));
 const counts=await pool.query(tables.map(t=>`select count(*)::int as count from public.${quote(t)}`).join(' UNION ALL '));
 if(counts.rows.some(r=>r.count!==0)||rows(await clerk('users?limit=1')).length||rows(await clerk('organizations?limit=1')).length||rows(await clerk('invitations?limit=1&status=pending')).length)throw Error('Reset verification failed');
 console.log(JSON.stringify({verifiedEmpty:true,applicationTables:tables.length,clerkUsers:0,clerkOrganizations:0,pendingClerkInvitations:0}));
}finally{await pool.end();}
