import { db, pool } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { loadPartyStatement, statementOptions } from '../src/lib/partyStatement';
import { ledgerQuery, reportOptions } from '../src/lib/financialReports';
async function main() {
  const org = '91c185a4-6b95-4d36-ad1c-ee17b6327336';
  const accounts = await db.execute(sql`select id from accounts where organization_id=${org}::uuid and code='10300'`);
  if (accounts.rows.length === 1) {
    const result = await db.execute(ledgerQuery(org,String(accounts.rows[0].id),null,reportOptions({startDate:'2026-01-01',endDate:'2026-10-10',pageSize:100})));
    console.log(JSON.stringify({ledger:result.rows[0].report}));
  }
  const parties = await db.execute(sql`select distinct p.id,r.role from business_parties p join party_roles r on r.party_id=p.id and r.organization_id=p.organization_id where p.organization_id=${org}::uuid and (p.display_name ilike 'Acme Saudi%' or p.display_name ilike 'Delta Logistics%') and r.role in ('customer','supplier')`);
  for (const party of parties.rows) {
    const statement = await loadPartyStatement(party.role as 'customer'|'supplier', org, String(party.id), null, statementOptions({startDate:'2026-01-01',endDate:'2026-10-10',pageSize:100}));
    console.log(JSON.stringify({kind:party.role,opening:statement?.openingBalance,closing:statement?.closingBalance,entries:statement?.entries.map(e=>({type:e.type,reference:e.reference,debit:e.debit,credit:e.credit,balance:e.balance}))}));
  }
}
main().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>pool.end());
