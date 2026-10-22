import { createHash } from 'node:crypto';
import { parse } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import yauzl from 'yauzl';

export const MAX_BANK_FILE_BYTES=2*1024*1024;
export const MAX_BANK_ROWS=2000;
export class BankImportError extends Error { constructor(message:string,public statusCode=400){super(message);} }
export type BankMapping={date:number;description?:number;reference?:number;debit?:number;credit?:number;amount?:number;dateFormat:'YYYY-MM-DD'|'DD/MM/YYYY'|'MM/DD/YYYY'};
export type MappedBankRow={rowNumber:number;date:string;description:string;reference:string;amount:string;fingerprint:string;error:string|null;duplicate:boolean};

async function validateZip(buffer:Buffer) {
  await new Promise<void>((resolve,reject)=>yauzl.fromBuffer(buffer,{lazyEntries:true,validateEntrySizes:true},(err,zip)=>{
    if(err || !zip) return reject(new BankImportError('Invalid XLSX archive.'));
    let total=0,count=0,done=false;
    const fail=()=>{if(!done){done=true;zip.close();reject(new BankImportError('XLSX expansion exceeds safety limits.'));}};
    zip.on('error',fail);zip.on('end',()=>{if(!done){done=true;resolve();}});
    zip.on('entry',entry=>{
      total+=entry.uncompressedSize;count++;
      if(total>20*1024*1024 || count>200 || entry.isEncrypted() || (entry.uncompressedSize>1024*1024 && entry.uncompressedSize/Math.max(1,entry.compressedSize)>100)) return fail();
      // Read each entry to validate actual expanded byte counts, not just ZIP metadata.
      zip.openReadStream(entry,(error,stream)=>{
        if(error || !stream) return fail();let bytes=0;
        stream.on('error',fail);stream.on('data',chunk=>{bytes+=chunk.length;if(bytes>entry.uncompressedSize){stream.destroy();fail();}});
        stream.on('end',()=>{if(!done)zip.readEntry();});
      });
    });zip.readEntry();
  }));
}
export async function parseBankFile(buffer:Buffer,filename:string,delimiter=',') {
  if(!buffer.length || buffer.length>MAX_BANK_FILE_BYTES) throw new BankImportError('Upload a CSV/XLSX file up to 2 MB.',413);
  let matrix:string[][]=[];
  if(filename.toLowerCase().endsWith('.csv')) {
    if(![',',';','\t'].includes(delimiter)) throw new BankImportError('Unsupported CSV delimiter.');
    try {matrix=parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer),{bom:true,delimiter,skip_empty_lines:true,max_record_size:16384,relax_column_count:true,to:MAX_BANK_ROWS+2});}
    catch{throw new BankImportError('CSV must be valid UTF-8 with a consistent delimiter and correctly quoted fields.');}
  } else if(filename.toLowerCase().endsWith('.xlsx')) {
    await validateZip(buffer);
    const book=new ExcelJS.Workbook();
    try {await book.xlsx.load(buffer as never);}catch{throw new BankImportError('Could not read XLSX workbook.');}
    const sheet=book.worksheets[0];
    if(!sheet || sheet.rowCount>MAX_BANK_ROWS+1 || sheet.columnCount>50) throw new BankImportError('Use the first worksheet with at most 2000 data rows and 50 columns.');
    sheet.eachRow({includeEmpty:true},row=>{
      const cells:string[]=[];
      for(let col=1;col<=sheet.columnCount;col++) {
        const value=row.getCell(col).value;
        if(value && typeof value==='object' && !(value instanceof Date)) throw new BankImportError('Formula, hyperlink and rich-text cells are not supported. Export plain values.');
        cells.push(value instanceof Date ? value.toISOString().slice(0,10) : String(value ?? ''));
      }matrix.push(cells);
    });
  } else throw new BankImportError('Only .csv and .xlsx files are accepted.');
  if(matrix.length<2 || matrix.length>MAX_BANK_ROWS+1 || matrix.some(row=>row.length>50 || row.some(cell=>cell.length>4000))) throw new BankImportError('Import must contain a header and 1-2000 rows, up to 50 columns and 4000 characters per cell.');
  const columns=matrix[0].map((name,index)=>String(name).trim().slice(0,100) || `Column ${index+1}`);
  return {columns,rows:matrix.slice(1).filter(row=>row.some(cell=>cell.trim()))};
}
export function validateBankMapping(input:unknown,columnCount:number):BankMapping {
  const value=input as BankMapping;
  if(!value || !['YYYY-MM-DD','DD/MM/YYYY','MM/DD/YYYY'].includes(value.dateFormat)) throw new BankImportError('Select an explicit date format.');
  const used:number[]=[];
  for(const key of ['date','description','reference','debit','credit','amount'] as const) {
    const index=value[key];if(index===undefined || index===null)continue;
    if(!Number.isInteger(index) || index<0 || index>=columnCount || used.includes(index)) throw new BankImportError('Map each field to a distinct valid column.');used.push(index);
  }
  if(value.date==null || (value.amount==null && value.debit==null && value.credit==null) || (value.amount!=null && (value.debit!=null || value.credit!=null))) throw new BankImportError('Map date and either signed amount or debit/credit columns.');
  return Object.fromEntries(Object.entries(value).filter(([key,v])=>['date','description','reference','debit','credit','amount','dateFormat'].includes(key) && v!=null)) as BankMapping;
}
export function moneyCents(value:string):bigint {
  const normalized=value.trim();if(!normalized)return 0n;
  if(!/^-?(\d{1,16}|\d{1,3}(,\d{3}){1,5})(\.\d{1,2})?$/.test(normalized)) throw new BankImportError('Amount must be numeric, with dot decimals and at most two decimal places.');
  const [whole,decimal='']=normalized.replace(/,/g,'').replace('-','').split('.');
  const cents=BigInt(whole)*100n+BigInt(decimal.padEnd(2,'0'));
  if(cents>999999999999999999n)throw new BankImportError('Amount exceeds accounting precision.');
  return normalized.startsWith('-')?-cents:cents;
}
export const decimalAmount=(cents:bigint)=>`${cents<0n?'-':''}${(cents<0n?-cents:cents)/100n}.${String((cents<0n?-cents:cents)%100n).padStart(2,'0')}`;
export function bankFingerprint(bankAccountId:string,date:string,amount:string,reference:string) {
  return createHash('sha256').update(JSON.stringify([bankAccountId,date,amount,reference.normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase()])).digest('hex');
}
export function mapBankRows(bankAccountId:string,rows:string[][],mapping:BankMapping):MappedBankRow[] {
  const seen=new Set<string>();
  return rows.map((row,index)=>{
    const result:MappedBankRow={rowNumber:index+2,date:'',description:'',reference:'',amount:'0.00',fingerprint:'',error:null,duplicate:false};
    try {
      const cell=(col:number|undefined)=>col==null?'':String(row[col] ?? '').trim();
      const source=cell(mapping.date);let date=source;
      if(!/^\d{4}-\d{2}-\d{2}$/.test(source) && mapping.dateFormat!=='YYYY-MM-DD') {
        const match=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(source);if(!match)throw new BankImportError('Date does not match the selected format.');
        date=mapping.dateFormat==='DD/MM/YYYY'?`${match[3]}-${match[2]}-${match[1]}`:`${match[3]}-${match[1]}-${match[2]}`;
      }
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date) || date<'1900-01-01' || date>'2100-12-31' || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date) throw new BankImportError('Invalid transaction date.');
      let cents:bigint;
      if(mapping.amount!=null)cents=moneyCents(cell(mapping.amount));
      else {const debit=moneyCents(cell(mapping.debit)),credit=moneyCents(cell(mapping.credit));if(debit<0n || credit<0n || (debit>0n && credit>0n))throw new BankImportError('Debit/credit must be non-negative and only one may be positive.');cents=credit-debit;}
      if(cents===0n)throw new BankImportError('Zero-amount transactions cannot be imported.');
      result.date=date;result.amount=decimalAmount(cents);result.description=cell(mapping.description);result.reference=cell(mapping.reference);
      if(result.description.length>1000 || result.reference.length>200)throw new BankImportError('Description/reference exceeds the allowed length.');
      result.fingerprint=bankFingerprint(bankAccountId,date,result.amount,result.reference);result.duplicate=seen.has(result.fingerprint);seen.add(result.fingerprint);
    }catch(error){result.error=(error as Error).message;}
    return result;
  });
}
