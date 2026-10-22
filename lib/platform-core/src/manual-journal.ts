export type JournalAmountLine = {accountId:string;debit:string|number;credit:string|number};
export function journalCents(value:string|number):bigint|null {
 const text=String(value || '0');
 if(!/^\d{1,16}(\.\d{1,2})?$/.test(text))return null;
 const [whole,fraction='']=text.split('.');return BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
}
export function journalAmountText(cents:bigint) {
 const abs=cents<0n?-cents:cents;return `${cents<0n?'-':''}${abs/100n}.${String(abs%100n).padStart(2,'0')}`;
}
export function journalBalance(lines:readonly JournalAmountLine[]) {
 let debit=0n,credit=0n,valid=true;
 for(const line of lines){const d=journalCents(line.debit),c=journalCents(line.credit);if(d===null||c===null){valid=false;continue;}debit+=d;credit+=c;if((d>0n)===(c>0n))valid=false;}
 return {debit:journalAmountText(debit),credit:journalAmountText(credit),difference:journalAmountText(debit>credit?debit-credit:credit-debit),balanced:valid&&lines.length>=2&&debit>0n&&debit===credit};
}
export function openingBalanceWarnings(lines:readonly JournalAmountLine[],accounts:readonly {id:string;code:string;type:string;nameEnglish?:string}[],isOpeningBalance=false) {
 if(!isOpeningBalance&&!lines.some(line=>accounts.find(account=>account.id===line.accountId)?.code==='30300'))return [];
 const totals=new Map<string,bigint>();
 for(const line of lines){const d=journalCents(line.debit),c=journalCents(line.credit);if(d!==null&&c!==null)totals.set(line.accountId,(totals.get(line.accountId)||0n)+d-c);}
 return accounts.flatMap(account=>{
  const net=totals.get(account.id)||0n;
  const side=account.type==='ASSET'?'Debit':['LIABILITY','EQUITY'].includes(account.type)?'Credit':null;
  if(!side||account.code==='30300'||(side==='Debit'?net>=0n:net<=0n))return [];
  return [`${account.nameEnglish||account.code} (${account.code}) normally requires a ${side} balance for opening ${account.type.toLowerCase()}. Are you sure you want to ${side==='Debit'?'Credit':'Debit'} it?`];
 });
}
