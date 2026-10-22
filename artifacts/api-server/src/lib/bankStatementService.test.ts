import { beforeAll,beforeEach,afterAll,describe,it,expect,vi } from 'vitest';
import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { pool } from '@workspace/db';
import * as schema from '@workspace/db';
import {reverseBankAdjustment} from './bankAdjustmentReversal';
import { mapImport,commitImport,autoMatchBank,unmatchBankTransaction,adjustBankTransaction,requireImportBank,matchBankTransaction,importLock } from './bankStatementService';
const state=vi.hoisted(()=>({current:null as any,client:null as any,sequence:0}));
vi.mock('@workspace/db',async original=>{
  const actual=await original<Record<string,unknown>>();
  const db=new Proxy({}, {get(_target,key){
    if(key==='transaction')return async(callback:(tx:any)=>Promise<unknown>)=>{
      const name='bank_test_'+(++state.sequence);await state.client.query('SAVEPOINT '+name);
      try {const result=await callback(state.current);await state.client.query('RELEASE SAVEPOINT '+name);return result;}
      catch(error){await state.client.query('ROLLBACK TO SAVEPOINT '+name);await state.client.query('RELEASE SAVEPOINT '+name);throw error;}
    };
    const value=state.current?.[key];return typeof value==='function'?value.bind(state.current):value;
  }});
  return {...actual,db};
});
const id=(n:number)=>`20000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const org=id(1),branch=id(2),bank=id(3),bankAccount=id(4),expense=id(5),batch=id(6),actor='bank-test-user';
const mapping={date:0,description:1,reference:2,amount:3,dateFormat:'YYYY-MM-DD'};
async function seedBatch(rows:string[][]) {
  await state.client.query(`insert into bank_import_batches(id,organization_id,branch_id,bank_account_id,filename,file_hash,columns,raw_rows,row_count,created_by)
    values($1,$2,$3,$4,'bank.csv','hash','["Date","Description","Reference","Amount"]',$5,$6,$7)`,[batch,org,branch,bank,JSON.stringify(rows),rows.length,actor]);
}
async function journal(n:number,amount:string,reference:string,otherBranch=branch,date='2026-10-03T12:00:00+03:00') {
  await state.client.query(`insert into journal_entries(id,organization_id,branch_id,entry_number,entry_date,posting_date,reference_number,description,total_debit,total_credit) values($1,$2,$3,$4,$5,$5,$6,'Test',$7,$7)`,[id(n),org,otherBranch,'JE-'+n,date,reference,amount.replace('-','')]);
  await state.client.query(`insert into journal_entry_lines(id,journal_entry_id,account_id,debit,credit) values($1,$2,$3,$4,$5)`,[id(n+1),id(n),bankAccount,amount.startsWith('-')?'0':amount,amount.startsWith('-')?amount.slice(1):'0']);
}
describe('Bank statement transactional service',{timeout:60000},()=>{
  beforeAll(async()=>{
    state.client=await pool.connect();await state.client.query('BEGIN');
    for(const table of ['accounts','bank_accounts','journal_entries','journal_entry_lines','bank_import_batches','bank_statement_transactions','bank_statement_events','accounting_sequence_counters','bank_adjustment_reversals','bank_adjustment_period_locks']) {
      await state.client.query(`create temp table ${table} (like public.${table} including defaults including constraints including indexes) on commit drop`);
    }
    state.current=drizzle(state.client,{schema});
    await state.client.query('create trigger validate_scope before insert on bank_adjustment_reversals for each row execute function public.validate_bank_reversal_scope()');
    for(const table of ['journal_entries','journal_entry_lines','bank_adjustment_reversals','bank_adjustment_period_locks']) {
      const ops=table==='journal_entry_lines'?'INSERT OR UPDATE OR DELETE':'UPDATE OR DELETE';
      await state.client.query(`create trigger protect_history before ${ops} on ${table} for each row execute function public.protect_bank_financial_history()`);
    }
  },30000);
  beforeEach(async()=>{
    await state.client.query('truncate accounts,bank_accounts,journal_entries,journal_entry_lines,bank_import_batches,bank_statement_transactions,bank_statement_events,accounting_sequence_counters,bank_adjustment_reversals,bank_adjustment_period_locks');
    await state.client.query(`insert into accounts(id,organization_id,code,name_english,name_arabic,type) values($1,$2,'10200','Bank','Bank','ASSET'),($3,$2,'50500','Fees','Fees','EXPENSE')`,[bankAccount,org,expense]);
    await state.client.query(`insert into bank_accounts(id,organization_id,branch_id,account_id,account_code,name) values($1,$2,$3,$4,'10200','Test bank')`,[bank,org,branch,bankAccount]);
  });
  afterAll(async()=>{if(state.client){await state.client.query('ROLLBACK');state.client.release();}});
  it('previews then commits atomically, skips duplicates and retries idempotently',async()=>{
    await seedBatch([['2026-10-03','Payment','P1','10'],['2026-10-03','Again','P1','10']]);
    expect(await mapImport(org,bank,batch,branch,mapping)).toEqual({valid:1,invalid:0,duplicates:1});
    await expect(commitImport(org,bank,batch,branch,0)).rejects.toThrow('Preview changed');
    expect((await commitImport(org,bank,batch,branch,1)).imported).toBe(1);
    expect((await commitImport(org,bank,batch,branch,1)).alreadyCommitted).toBe(true);
    expect((await state.client.query('select count(*) from bank_statement_transactions')).rows[0].count).toBe('1');
  });
  it('rejects invalid rows without partially importing and denies foreign scopes',async()=>{
    await seedBatch([['2026-10-03','Payment','P1','10'],['2026-02-30','Bad','P2','20']]);
    await mapImport(org,bank,batch,branch,mapping);await expect(commitImport(org,bank,batch,branch,1)).rejects.toThrow('invalid rows');
    expect((await state.client.query('select count(*) from bank_statement_transactions')).rows[0].count).toBe('0');
    await expect(requireImportBank(state.current,id(99),bank,branch)).rejects.toThrow();
    await expect(requireImportBank(state.current,org,bank,id(99))).rejects.toThrow();
  });
  it('auto-matches unique amount/date/reference pairs, leaves ambiguity, and audits unmatching',async()=>{
    await seedBatch([['2026-10-03','Payment','P1','10'],['2026-10-03','Ambiguous','P2','20']]);await mapImport(org,bank,batch,branch,mapping);await commitImport(org,bank,batch,branch,1);
    await journal(20,'10','P1');await journal(30,'20','P2');await journal(40,'20','P2');await journal(50,'10','P1',id(99));
    expect((await autoMatchBank(org,bank,branch,actor)).matched).toBe(1);
    const t=(await state.client.query("select * from bank_statement_transactions where reference='P1'")).rows[0];
    expect(t.matched_line_id).toBe(id(21));await unmatchBankTransaction(org,bank,branch,t.id,actor);
    expect((await state.client.query('select reconciled_at from journal_entry_lines where id=$1',[id(21)])).rows[0].reconciled_at).toBeNull();
    expect((await state.client.query('select count(*) from bank_statement_events')).rows[0].count).toBe('2');
  });
  it('manual matching rejects wrong signed amounts and cross-branch lines',async()=>{
    await seedBatch([['2026-10-03','Payment','P1','10']]);await mapImport(org,bank,batch,branch,mapping);await commitImport(org,bank,batch,branch,1);
    const t=(await state.client.query('select id from bank_statement_transactions')).rows[0].id;
    await journal(20,'-10','P1');await journal(30,'10','P1',id(99));
    const b=await requireImportBank(state.current,org,bank,branch);
    await expect(matchBankTransaction(state.current,org,b,branch,t,id(21),actor)).rejects.toThrow();
    await expect(matchBankTransaction(state.current,org,b,branch,t,id(31),actor)).rejects.toThrow();
  });
  it('does not auto-match one journal line claimed by multiple statement rows',async()=>{
    await seedBatch([['2026-10-02','Earlier','P1','10'],['2026-10-03','Later','P1','10']]);
    await mapImport(org,bank,batch,branch,mapping);await commitImport(org,bank,batch,branch,1);await journal(20,'10','P1');
    expect((await autoMatchBank(org,bank,branch,actor)).matched).toBe(0);
  });
  it('rolls back all inserted rows if batch commit fails',async()=>{
    await seedBatch([['2026-10-03','Payment','P1','10']]);await mapImport(org,bank,batch,branch,mapping);
    await state.client.query("alter table bank_import_batches add constraint test_no_commit check(status <> 'COMMITTED')");
    try {
      await expect(commitImport(org,bank,batch,branch,1)).rejects.toThrow();
      expect((await state.client.query('select count(*) from bank_statement_transactions')).rows[0].count).toBe('0');
      expect((await state.client.query('select status from bank_import_batches')).rows[0].status).toBe('PREVIEW');
    } finally {await state.client.query('alter table bank_import_batches drop constraint test_no_commit');}
  });
  async function adjusted(amount='-10.25') {
    await seedBatch([['2026-10-03','Bank fee','FEE1',amount]]);await mapImport(org,bank,batch,branch,mapping);await commitImport(org,bank,batch,branch,1);
    const t=(await state.client.query('select id from bank_statement_transactions')).rows[0].id;
    await adjustBankTransaction(org,bank,branch,t,expense,actor);
    const j=(await state.client.query('select id from journal_entries')).rows[0].id;
    return {t,j};
  }
  it('reverses exact opposite amounts, preserves history, retries safely and requires replacement acknowledgment',async()=>{
    const {t,j}=await adjusted();
    const before=(await state.client.query('select account_id,debit,credit from journal_entry_lines where journal_entry_id=$1 order by account_id',[j])).rows;
    const result=await reverseBankAdjustment(org,bank,branch,t,j,'Incorrect bank fee','2026-10-03',actor);
    expect(result.alreadyReversed).toBe(false);
    expect((await state.client.query('select account_id,debit,credit from journal_entry_lines where journal_entry_id=$1 order by account_id',[j])).rows).toEqual(before);
    expect((await state.client.query('select account_id,debit,credit from journal_entry_lines where journal_entry_id=$1 order by account_id',[result.reversalJournalId])).rows).toEqual(before.map((l:{account_id:string;debit:string;credit:string})=>({...l,debit:l.credit,credit:l.debit})));
    expect((await reverseBankAdjustment(org,bank,branch,t,j,'Incorrect bank fee','2026-10-03',actor)).alreadyReversed).toBe(true);
    await expect(reverseBankAdjustment(org,bank,branch,t,j,'Changed reason','2026-10-03',actor)).rejects.toThrow('different details');
    await expect(adjustBankTransaction(org,bank,branch,t,expense,actor)).rejects.toThrow();
    await adjustBankTransaction(org,bank,branch,t,expense,actor,String(result.reversalId));
    expect((await adjustBankTransaction(org,bank,branch,t,expense,actor,String(result.reversalId))).alreadyAdjusted).toBe(true);
    expect((await state.client.query('select count(*) from journal_entries')).rows[0].count).toBe('3');
    expect((await reverseBankAdjustment(org,bank,branch,t,j,'Incorrect bank fee','2026-10-03',actor)).alreadyReversed).toBe(true);
    expect((await state.client.query('select status from bank_statement_transactions')).rows[0].status).toBe('ADJUSTED');
  });
  it('rejects closed periods, foreign scopes, stale originals, invalid reason and invalid dates without changes',async()=>{
    const {t,j}=await adjusted();
    await expect(reverseBankAdjustment(org,bank,branch,t,j,'x','2026-10-03',actor)).rejects.toThrow('reason');
    await expect(reverseBankAdjustment(org,bank,branch,t,j,'Valid reason','2026-02-30',actor)).rejects.toThrow('date');
    await expect(reverseBankAdjustment(org,bank,branch,t,id(90),'Valid reason','2026-10-03',actor)).rejects.toThrow('changed');
    await expect(reverseBankAdjustment(id(90),bank,branch,t,j,'Valid reason','2026-10-03',actor)).rejects.toThrow();
    await expect(reverseBankAdjustment(org,bank,id(90),t,j,'Valid reason','2026-10-03',actor)).rejects.toThrow();
    await state.client.query("insert into bank_adjustment_period_locks(organization_id,branch_id,start_date,end_date,reason,actor_id) values($1,$2,'2026-10-03','2026-10-03','Month closed',$3)",[org,branch,actor]);
    await expect(reverseBankAdjustment(org,bank,branch,t,j,'Valid reason','2026-10-04',actor)).rejects.toThrow('closed');
    expect((await state.client.query('select count(*) from journal_entries')).rows[0].count).toBe('1');
  });
  it('rolls back reversal posting and statement updates when audit insertion fails',async()=>{
    const {t,j}=await adjusted();
    await state.client.query("alter table bank_statement_events add constraint reject_reversal check(action <> 'REVERSAL')");
    try {
      await expect(reverseBankAdjustment(org,bank,branch,t,j,'Incorrect bank fee','2026-10-03',actor)).rejects.toThrow();
      expect((await state.client.query('select count(*) from journal_entries')).rows[0].count).toBe('1');
      expect((await state.client.query('select count(*) from bank_adjustment_reversals')).rows[0].count).toBe('0');
      expect((await state.client.query('select status from bank_statement_transactions')).rows[0].status).toBe('ADJUSTED');
    }finally{await state.client.query('alter table bank_statement_events drop constraint reject_reversal');}
  });
  it('database rejects deletion and rewriting of posted bank financial history',async()=>{
    const {j}=await adjusted();
    for(const command of [`delete from journal_entries where id='${j}'`,`update journal_entry_lines set debit=999 where journal_entry_id='${j}'`,`insert into journal_entry_lines(journal_entry_id,account_id,debit,credit) values('${j}','${expense}',1,0)`]) {
      await state.client.query('SAVEPOINT immutable_test');
      try{await expect(state.client.query(command)).rejects.toThrow();}finally{await state.client.query('ROLLBACK TO SAVEPOINT immutable_test');await state.client.query('RELEASE SAVEPOINT immutable_test');}
    }
  });
  it('reverses incoming bank adjustments without floating point rounding',async()=>{
    const {t,j}=await adjusted('1234567890.12');
    await reverseBankAdjustment(org,bank,branch,t,j,'Wrong incoming item','2026-10-03',actor);
    expect((await state.client.query('select sum(debit-credit)::text as balance from journal_entry_lines where account_id=$1',[bankAccount])).rows[0].balance).toBe('0.00');
  });
  it('rejects a closed reversal date and excludes reversed journals from statement matching',async()=>{
    const {t,j}=await adjusted();
    await state.client.query("insert into bank_adjustment_period_locks(organization_id,branch_id,start_date,end_date,reason,actor_id) values($1,$2,'2026-10-04','2026-10-04','Month closed',$3)",[org,branch,actor]);
    await expect(reverseBankAdjustment(org,bank,branch,t,j,'Incorrect bank fee','2026-10-04',actor)).rejects.toThrow('closed');
    await reverseBankAdjustment(org,bank,branch,t,j,'Incorrect bank fee','2026-10-03',actor);
    const originalLine=(await state.client.query('select original_bank_line_id from bank_adjustment_reversals')).rows[0].original_bank_line_id;
    await state.client.query('update journal_entry_lines set reconciled_at=null');
    const b=await requireImportBank(state.current,org,bank,branch);
    await expect(matchBankTransaction(state.current,org,b,branch,t,originalLine,actor)).rejects.toThrow();
    expect((await autoMatchBank(org,bank,branch,actor)).matched).toBe(0);
  });
  it('posts a balanced bank fee adjustment once, reconciles it, and prevents unsafe detachment',async()=>{
    await seedBatch([['2026-10-03','Bank fee','FEE1','-10.25']]);await mapImport(org,bank,batch,branch,mapping);await commitImport(org,bank,batch,branch,1);
    const t=(await state.client.query('select id from bank_statement_transactions')).rows[0].id;
    await expect(adjustBankTransaction(org,bank,branch,t,bankAccount,actor)).rejects.toThrow('counter account');
    expect((await adjustBankTransaction(org,bank,branch,t,expense,actor)).adjusted).toBe(true);
    expect((await adjustBankTransaction(org,bank,branch,t,expense,actor)).alreadyAdjusted).toBe(true);
    const j=(await state.client.query('select total_debit,total_credit from journal_entries')).rows;
    expect(j).toEqual([{total_debit:'10.25',total_credit:'10.25'}]);
    await expect(unmatchBankTransaction(org,bank,branch,t,actor)).rejects.toThrow('reversed');
  });
});
