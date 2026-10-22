import {BankImportError} from './bankImportParser';
import {isUuid} from './partyStatement';
export function matchingCents(value:unknown):bigint {
 const text=String(value??'');
 if(!/^-?\d{1,16}(\.\d{1,2})?$/.test(text))throw new BankImportError('Use exact amounts with at most two decimal places.');
 const [whole,fraction='']=text.replace('-','').split('.');
 const cents=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
 return text.startsWith('-')?-cents:cents;
}
export const matchingText=(amount:bigint)=>`${amount<0n?'-':''}${(amount<0n?-amount:amount)/100n}.${String((amount<0n?-amount:amount)%100n).padStart(2,'0')}`;
export type MatchAllocation={id:string;amount:string};
export function matchingInput(input:any){
 if(!isUuid(String(input?.requestKey||'')))throw new BankImportError('A valid idempotency request key is required.');
 const reason=typeof input.reason==='string'?input.reason.trim():'';
 if(reason.length<5||reason.length>1000)throw new BankImportError('Review reason must contain 5-1000 characters.');
 const parse=(rows:unknown):MatchAllocation[]=>{
  if(!Array.isArray(rows)||rows.length<1||rows.length>50)throw new BankImportError('Select 1-50 items on each side.');
  const seen=new Set<string>();return rows.map(row=>{
   if(!isUuid(String(row?.id))||seen.has(row.id))throw new BankImportError('Each selected item must have a unique valid ID.');seen.add(row.id);
   const amount=matchingCents(row.amount);if(amount===0n)throw new BankImportError('Allocation cannot be zero.');return {id:String(row.id),amount:matchingText(amount)};
  }).sort((a,b)=>a.id.localeCompare(b.id));
 };
 const statements=parse(input.statements),lines=parse(input.lines);
 const direction=matchingCents(statements[0].amount)>0n;
 if([...statements,...lines].some(row=>(matchingCents(row.amount)>0n)!==direction))throw new BankImportError('Select movements with the same direction; do not net unrelated receipts and payments.');
 let fee:null|{net:string;vat:string;expenseAccountId:string;vatAccountId:string|null;taxInvoiceReference:string;date:string}=null;
 if(input.fee){
  const net=matchingCents(input.fee.net),vat=matchingCents(input.fee.vat??'0');
  if(net<=0n||vat<0n||vat!==0n&&vat!==(net*15n+50n)/100n)throw new BankImportError('Fee net must be positive; VAT must be zero or exactly 15% rounded to two decimals.');
  if(!isUuid(input.fee.expenseAccountId)||vat>0n&&!isUuid(input.fee.vatAccountId))throw new BankImportError('Valid expense and input VAT accounts are required.');
  const reference=String(input.fee.taxInvoiceReference||'').trim();
  if(reference.length>200||vat>0n&&reference.length<3)throw new BankImportError('A supporting tax invoice reference is required for recoverable fee VAT.');
  fee={net:matchingText(net),vat:matchingText(vat),expenseAccountId:input.fee.expenseAccountId,vatAccountId:vat>0n?input.fee.vatAccountId:null,taxInvoiceReference:reference,date:String(input.fee.date||'')};
 }
 const sum=(rows:MatchAllocation[])=>rows.reduce((total,row)=>total+matchingCents(row.amount),0n);
 if(sum(statements)!==sum(lines)-(fee?matchingCents(fee.net)+matchingCents(fee.vat):0n))throw new BankImportError('Allocation totals must balance exactly. Review the explicit fee or change allocations; differences are never written off.');
 return {requestKey:String(input.requestKey),reason,statements,lines,fee};
}
