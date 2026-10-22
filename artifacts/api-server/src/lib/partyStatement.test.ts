import { describe, it, expect } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import { pool } from '@workspace/db';
import { statementQuery, statementOptions } from './partyStatement';
import { normalizeManualLines, manualJournalTotal } from './manualJournalValidation';
import { safeCsvCell, statementHtml, statementXlsx, statementExportRows } from './partyStatementExport';
import type { PartyStatement } from './partyStatement';

const id=(n:number)=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const options=statementOptions({startDate:'2026-10-01',endDate:'2026-10-03',pageSize:1});
describe('Advanced statements',()=>{
  it('validates dates, pagination and currency',()=>{
    for(const q of [{startDate:'2026-02-30'},{startDate:'2027-01-01',endDate:'2026-01-01'},{page:'NaN'},{pageSize:101},{currency:'X'},{format:'html'}]) expect(()=>statementOptions(q)).toThrow();
  });
  it('balances journal decimals exactly and rejects malformed amounts',()=>{
    const lines=normalizeManualLines([{accountId:id(1),debit:'0.10'},{accountId:id(2),debit:'0.20'},{accountId:id(3),credit:'0.30'}]);
    expect(manualJournalTotal(lines,'debit')).toBe('0.30');
    for(const amount of ['-1','1.001','NaN']) expect(()=>normalizeManualLines([{accountId:id(1),debit:amount},{accountId:id(2),credit:'1'}])).toThrow();
  });
  it('escapes spreadsheet formulas and HTML',async()=>{
    expect(safeCsvCell('=SUM(A1)')).toBe('"\'=SUM(A1)"');
    const s={partyType:'CUSTOMER',partyName:'<script>bad</script>',organizationName:'Seller',currency:'SAR',startDate:'2026-01-01',endDate:'2026-10-03',aging:{current:'0',days1to30:'0',days31to60:'0',days61to90:'0',days90plus:'0'},entries:[],overdue:[],unapplied:[],openingBalance:'0',closingBalance:'0',totalDebit:'0',totalCredit:'0'} as unknown as PartyStatement;
    expect(statementHtml(s)).not.toContain('<script>');
    const shuffled={...s,aging:{days90plus:'5',days61to90:'4',days31to60:'3',days1to30:'2',current:'1'}};
    expect(statementExportRows(shuffled)[7]).toEqual(['Outstanding','1','2','3','4','5']);
    expect((await statementXlsx(s)).subarray(0,2).toString()).toBe('PK');
  });
  it('executes SQL with exact opening, as-of aging, credits, advances and paginated running balances',async()=>{
    const client=await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`create temp table invoices(id uuid,organization_id uuid,branch_id uuid,customer_id uuid,invoice_number text,issue_date timestamptz,due_date timestamptz,invoice_type text,original_invoice_id uuid,currency text,status text);
        create temp table purchase_bills(id uuid,organization_id uuid,branch_id uuid,supplier_id uuid,bill_number text,bill_date timestamptz,due_date timestamptz,currency text,status text);
        create temp table accounts(id uuid,organization_id uuid,code text);
        create temp table journal_entries(id uuid,organization_id uuid,branch_id uuid,entry_date timestamptz,source_document_type text,source_document_id uuid,status text,reference_number text,entry_number text,description text,created_at timestamptz default now());
        create temp table journal_entry_lines(id uuid,journal_entry_id uuid,account_id uuid,party_id uuid,statement_currency text,debit numeric,credit numeric,description text,sort_order integer default 0);`);
      await client.query('insert into accounts values($1,$2,\'10300\'),($3,$2,\'20100\')',[id(10),id(1),id(11)]);
      let seq=100;
      async function doc(n:number,due:string,type='STANDARD',original:number|null=null,branch=2,currency='SAR') {
        await client.query('insert into invoices values($1,$2,$3,$4,$5,\'2026-09-01\',$6,$7,$8,$9,\'ISSUED\')',[id(n),id(1),id(branch),id(3),'INV-'+n,due,type,original?id(original):null,currency]);
      }
      async function movement(docId:number|null,value:number,date:string,type='INVOICE',status='POSTED',branch=2,supplier=false) {
        const entry=id(seq++),line=id(seq++);
        await client.query('insert into journal_entries(id,organization_id,branch_id,entry_date,source_document_type,source_document_id,status,reference_number,entry_number,description) values($1,$2,$3,$4,$5,$6,$7,\'REF\',\'JE\',\'Movement\')',[entry,id(1),id(branch),date,type,docId?id(docId):null,status]);
        await client.query('insert into journal_entry_lines(id,journal_entry_id,account_id,party_id,statement_currency,debit,credit,description) values($1,$2,$3,$4,\'SAR\',$5,$6,\'Movement\')',[line,entry,id(supplier?11:10),docId?null:id(3),supplier?Math.max(-value,0):Math.max(value,0),supplier?Math.max(value,0):Math.max(-value,0)]);
      }
      await doc(20,'2026-09-03');await movement(20,100,'2026-09-01T12:00:00+03:00');
      await movement(20,-20,'2026-09-30T12:00:00+03:00','CUSTOMER_PAYMENT');await movement(20,-10,'2026-10-01T12:00:00+03:00','CUSTOMER_PAYMENT');
      await doc(21,'2026-10-03','CREDIT_NOTE',20);await movement(21,-15,'2026-10-02T12:00:00+03:00');
      for(const [n,due,value] of [[22,'2026-10-03',300],[23,'2026-09-02',400],[24,'2026-08-03',200],[25,'2026-07-04',500]] as const) {await doc(n,due);await movement(n,value,'2026-10-01T12:00:00+03:00');}
      await movement(null,-25,'2026-10-02T12:00:00+03:00','MANUAL_JOURNAL');
      await movement(20,-999,'2026-10-04T00:00:00+03:00','CUSTOMER_PAYMENT');await movement(20,-999,'2026-10-02','CUSTOMER_PAYMENT','REVERSED');
      await doc(26,'2026-09-01','STANDARD',null,4);await movement(26,999,'2026-10-01','INVOICE','POSTED',4);
      await doc(27,'2026-09-01','STANDARD',null,2,'USD');await movement(27,999,'2026-10-01');
      await client.query("update journal_entry_lines set statement_currency='USD' where journal_entry_id in (select id from journal_entries where source_document_id=$1)",[id(27)]);
      const run=async(kind:'customer'|'supplier'='customer',o=options,branch=2)=>{const q=new PgDialect().sqlToQuery(statementQuery(kind,id(1),id(3),id(branch),o));return (await client.query(q.sql,q.params)).rows[0].report as PartyStatement;};
      const s=await run();expect(s.openingBalance).toBe('80.00');expect(s.closingBalance).toBe('1430.00');expect(s.totalDebit).toBe('1400.00');expect(s.totalCredit).toBe('50.00');
      expect(s.aging).toEqual({current:'300.00',days1to30:'55.00',days31to60:'400.00',days61to90:'200.00',days90plus:'500.00'});
      expect(s.unappliedAmount).toBe('25.00');expect(s.entries).toHaveLength(1);expect(s.total).toBe(7);
      const all=await run('customer',{...options,pageSize:100});const page2=await run('customer',{...options,page:2});expect(page2.entries[0]).toEqual(all.entries[1]);
      expect((await run('customer',{...options,currency:'USD'})).closingBalance).toBe('999.00');expect((await run('customer',options,4)).closingBalance).toBe('999.00');
      await client.query('insert into purchase_bills values($1,$2,$3,$4,\'BILL\',\'2026-09-01\',\'2026-09-03\',\'SAR\',\'RECEIVED\')',[id(30),id(1),id(2),id(3)]);
      await movement(30,120,'2026-09-01','PURCHASE_BILL','POSTED',2,true);await movement(30,-20,'2026-10-01','SUPPLIER_PAYMENT','POSTED',2,true);
      const supplier=await run('supplier');expect(supplier.openingBalance).toBe('120.00');expect(supplier.closingBalance).toBe('100.00');
      // A late journal repair must retain the invoice's chronology ahead of same-day midnight-dated payments.
      await client.query('truncate journal_entry_lines,journal_entries,invoices,purchase_bills');
      await doc(50,'2026-10-03');
      await client.query("update invoices set issue_date='2026-10-03T10:00:00+03:00' where id=$1",[id(50)]);
      await movement(50,575,'2026-10-03T10:00:00+03:00');
      await movement(50,-375,'2026-10-03','CUSTOMER_PAYMENT');
      await movement(50,-200,'2026-10-03','CUSTOMER_PAYMENT');
      await client.query("update journal_entries set created_at=case when source_document_type='INVOICE' then '2026-10-03T18:00:00+03:00'::timestamptz else '2026-10-03T12:00:00+03:00'::timestamptz end");
      const chronological=await run('customer',{...options,pageSize:100});
      expect(chronological.entries.map(e=>e.balance)).toEqual(['575.00','200.00','0.00']);
      expect(chronological.entries[0].type).toBe('INVOICE');
      expect((await run('customer',{...options,page:2})).entries[0].balance).toBe('200.00');
      expect(chronological.entries.at(-1)?.balance).toBe(chronological.closingBalance);
      const exported=await run('customer',{...options,format:'csv'});
      expect(exported.entries).toEqual(chronological.entries);
      await client.query("insert into purchase_bills values($1,$2,$3,$4,'BILL-60','2026-10-03T09:00:00+03:00','2026-10-03','SAR','RECEIVED'),($5,$2,$3,$4,'BILL-61','2026-10-03T10:00:00+03:00','2026-10-03','SAR','RECEIVED')",[id(60),id(1),id(2),id(3),id(61)]);
      await movement(60,1150,'2026-10-03T09:00:00+03:00','PURCHASE_BILL','POSTED',2,true);
      await movement(61,230,'2026-10-03T10:00:00+03:00','PURCHASE_BILL','POSTED',2,true);
      await movement(61,-100,'2026-10-03','SUPPLIER_PAYMENT','POSTED',2,true);
      await movement(61,-130,'2026-10-03','SUPPLIER_PAYMENT','POSTED',2,true);
      await client.query("update journal_entries set created_at='2026-10-03T12:00:00+03:00' where source_document_type='SUPPLIER_PAYMENT'");
      const supplierOrdered=await run('supplier',{...options,pageSize:100});
      expect(supplierOrdered.entries.map(e=>e.balance)).toEqual(['1150.00','1380.00','1280.00','1150.00']);
      expect(supplierOrdered.entries.at(-1)?.balance).toBe(supplierOrdered.closingBalance);
    } finally {await client.query('ROLLBACK');client.release();}
  },120000);
});
