import { sql } from 'drizzle-orm';
import { db } from '@workspace/db';
import { isUuid, StatementValidationError } from './partyStatement';

export type ManualLine = { accountId: string; partyId: string | null; statementCurrency: string; description: string | null; debit: string; credit: string };
export function normalizeManualLines(input: unknown): ManualLine[] {
  if (!Array.isArray(input) || input.length < 2 || input.length > 200) throw new StatementValidationError('Journal must contain 2-200 lines.');
  const amount = (v: unknown) => {
    const value = String(v ?? '0');
    if (!/^\d{1,16}(\.\d{1,2})?$/.test(value)) throw new StatementValidationError('Amounts must be non-negative with at most two decimal places.');
    const [whole,fraction=''] = value.split('.'); return BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
  };
  const formatted = (v: bigint) => `${v/100n}.${String(v%100n).padStart(2,'0')}`;
  let debit=0n,credit=0n;
  const lines = input.map(line => {
    if (!line || !isUuid(String(line.accountId)) || (line.partyId && !isUuid(String(line.partyId)))) throw new StatementValidationError('Valid account and party IDs are required.');
    const d=amount(line.debit),c=amount(line.credit);
    if ((d>0n && c>0n) || d+c===0n) throw new StatementValidationError('Each journal line must have exactly one positive debit or credit.');
    debit+=d;credit+=c;
    const currency=String(line.statementCurrency || 'SAR').toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw new StatementValidationError('Statement currency must be a three-letter code.');
    return { accountId:String(line.accountId),partyId:line.partyId ? String(line.partyId):null,statementCurrency:currency,
      description:line.description ? String(line.description).slice(0,2000):null,debit:formatted(d),credit:formatted(c) };
  });
  if (debit<=0n) throw new StatementValidationError('Total debits must be greater than zero.');
  if (debit!==credit) throw new StatementValidationError('Journal debits and credits must balance exactly.');
  if (debit>999999999999999999n) throw new StatementValidationError('Journal total exceeds the supported accounting precision.');
  const currencies=new Set(lines.map(l=>l.statementCurrency));
  if (currencies.size!==1) throw new StatementValidationError('A manual journal must use one statement currency.');
  return lines;
}
export async function validateManualLineOwnership(organizationId:string,branchId:string|null,lines:ManualLine[],executor:Pick<typeof db,'execute'>=db) {
  const accounts=await executor.execute(sql`select id,code from accounts where organization_id=${organizationId} and id in (${sql.join([...new Set(lines.map(l=>l.accountId))].map(id=>sql`${id}::uuid`),sql`,`)}) and status='ACTIVE'`);
  const partyIds=[...new Set(lines.map(l=>l.partyId).filter((id):id is string=>!!id))];
  const parties=partyIds.length ? await executor.execute(sql`select p.id,r.role from business_parties p join party_roles r on r.party_id=p.id and r.organization_id=p.organization_id
    where p.organization_id=${organizationId} and p.id in (${sql.join(partyIds.map(id=>sql`${id}::uuid`),sql`,`)})
    ${branchId ? sql`and (p.branch_id=${branchId} or p.branch_id is null)` : sql``}`):{rows:[] as Array<Record<string,unknown>>};
  for(const line of lines) {
    const account=accounts.rows.find(a=>a.id===line.accountId);
    if(!account) throw new StatementValidationError('An account is inactive or belongs to another organization.');
    if((account.code==='10300'||account.code==='20100')&&!line.partyId) {
      throw new StatementValidationError(account.code==='10300' ? 'Select a Customer for every Accounts Receivable (10300) line.' : 'Select a Supplier for every Accounts Payable (20100) line.');
    }
    if(line.partyId) {
      const role=account.code==='10300'?'customer':account.code==='20100'?'supplier':null;
      if(!role || !parties.rows.some(p=>p.id===line.partyId && String(p.role).toLowerCase()===role)) throw new StatementValidationError('Party must belong to this organization/branch and match the receivable/payable account role.');
    }
  }
}

export function manualJournalTotal(lines: ManualLine[], side: 'debit'|'credit') {
  const cents=lines.reduce((sum,line)=>sum+BigInt(line[side].replace('.','')),0n);
  return `${cents/100n}.${String(cents%100n).padStart(2,'0')}`;
}
