import { describe,it,expect } from 'vitest';
import ExcelJS from 'exceljs';
import { parseBankFile,mapBankRows,validateBankMapping,moneyCents,bankFingerprint,MAX_BANK_FILE_BYTES } from './bankImportParser';
const mapping={date:0,description:1,reference:2,debit:3,credit:4,dateFormat:'YYYY-MM-DD' as const};
describe('Bank import parsing',()=>{
  it('parses quoted UTF-8 CSV, maps bank withdrawal/deposit direction and exact cents',async()=>{
    const parsed=await parseBankFile(Buffer.from('Date,Description,Reference,Debit,Credit\n2026-10-03,"Bank fee, monthly",FEE-1,10.25,\n2026-10-03,\u062a\u062d\u0648\u064a\u0644,PAY-1,,"1,000.10"'),'statement.csv');
    const rows=mapBankRows('bank',parsed.rows,mapping);expect(rows.map(row=>row.amount)).toEqual(['-10.25','1000.10']);expect(rows.every(row=>!row.error)).toBe(true);
    expect(moneyCents('0.10')+moneyCents('0.20')).toBe(30n);
  });
  it('rejects oversized files, wrong extensions, excess rows, malformed UTF-8 and XLSX formulas',async()=>{
    await expect(parseBankFile(Buffer.alloc(MAX_BANK_FILE_BYTES+1),'bank.csv')).rejects.toThrow();
    await expect(parseBankFile(Buffer.from('a\nb'),'bank.exe')).rejects.toThrow();
    await expect(parseBankFile(Buffer.from('Date,Amount\n'+Array(2001).fill('2026-10-01,1').join('\n')),'bank.csv')).rejects.toThrow();
    await expect(parseBankFile(Buffer.from([255,254,1]),'bank.csv')).rejects.toThrow();
    const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('Statement');sheet.addRow(['Date','Amount']);sheet.addRow(['2026-10-01',{formula:'1+1',result:2}]);
    await expect(parseBankFile(Buffer.from(await book.xlsx.writeBuffer()),'bank.xlsx')).rejects.toThrow('Formula');
  });
  it('reads ordinary XLSX dates and plain values',async()=>{
    const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('Statement');sheet.addRow(['Date','Amount']);sheet.addRow([new Date('2026-10-03T00:00:00Z'),15.25]);
    const parsed=await parseBankFile(Buffer.from(await book.xlsx.writeBuffer()),'bank.xlsx');expect(parsed.rows[0]).toEqual(['2026-10-03','15.25']);
  });
  it('validates mapping, leap days, precision, sign and within-file duplicates',()=>{
    for(const input of [{...mapping,date:99},{...mapping,amount:3},{...mapping,reference:0},{...mapping,dateFormat:'auto'}])expect(()=>validateBankMapping(input,5)).toThrow();
    const rows=mapBankRows('bank',[
      ['2026-02-30','bad','A','1',''],['2026-10-03','bad','B','1','2'],['2026-10-03','zero','C','',''],
      ['2026-10-03','fine',' ref  1 ','','10'],['2026-10-03','different description','REF 1','','10'],
    ],mapping);expect(rows.slice(0,3).every(row=>row.error)).toBe(true);expect(rows[4].duplicate).toBe(true);
    expect(bankFingerprint('bank','2026-10-03','10.00',' ref 1 ')).toBe(bankFingerprint('bank','2026-10-03','10.00','REF 1'));
    expect(()=>moneyCents('1.001')).toThrow();expect(()=>moneyCents('1,2')).toThrow();
    const dd=mapBankRows('bank',[['03/10/2026','','A','','1']],{...mapping,dateFormat:'DD/MM/YYYY'});expect(dd[0].date).toBe('2026-10-03');
  });
});
