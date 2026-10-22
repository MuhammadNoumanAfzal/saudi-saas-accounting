export const recurringError=(message:string,statusCode=400)=>Object.assign(new Error(message),{statusCode});
export const FREQUENCIES=['DAILY','WEEKLY','MONTHLY','QUARTERLY','YEARLY'] as const;
export type Frequency=typeof FREQUENCIES[number];
export function recurringDate(value:unknown):string {
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value||value<'2000-01-01'||value>'2099-12-31')throw recurringError('Use a valid date between 2000 and 2099.');
 return value;
}
export function riyadhToday(now=new Date()):string {
 return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}
export function occurrenceDate(start:string,frequency:Frequency,index:number):string {
 const [y,m,d]=start.split('-').map(Number);
 if(frequency==='DAILY'||frequency==='WEEKLY')return new Date(Date.UTC(y,m-1,d+index*(frequency==='DAILY'?1:7))).toISOString().slice(0,10);
 const months=index*(frequency==='MONTHLY'?1:frequency==='QUARTERLY'?3:12),target=new Date(Date.UTC(y,m-1+months,1));
 const last=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate();
 const anchorEnd=d===new Date(Date.UTC(y,m,0)).getUTCDate();
 target.setUTCDate(anchorEnd?last:Math.min(d,last));return target.toISOString().slice(0,10);
}
const decimal=(value:unknown,scale:number,label:string)=>{
 const text=String(value??'0');if(!new RegExp(`^\\d{1,${18-scale}}(?:\\.\\d{1,${scale}})?$`).test(text))throw recurringError(`${label} must be a nonnegative decimal with at most ${scale} decimal places.`);
 const [a,b='']=text.split('.');return BigInt(a+b.padEnd(scale,'0'));
};
const money=(n:bigint)=>`${n/100n}.${String(n%100n).padStart(2,'0')}`;
export function recurringTotals(input:unknown) {
 if(!Array.isArray(input)||input.length<1||input.length>200)throw recurringError('Provide 1-200 invoice lines.');
 let subtotal=0n,tax=0n,discount=0n;
 const items=input.map((line,i)=>{
  if(!line||typeof line.description!=='string'||!line.description.trim()||line.description.length>2000)throw recurringError('Each line needs a description of up to 2000 characters.');
  const quantity=decimal(line.quantity,4,'Quantity'),price=decimal(line.unitPrice,2,'Unit price'),disc=decimal(line.discountAmount??'0',2,'Discount');
  const gross=(quantity*price+5000n)/10000n;
  if(quantity<=0n||disc>gross||quantity>999999999999999999n)throw recurringError('Quantity must be positive and discount cannot exceed the line amount.');
  const category=line.taxCategory||'STANDARD';if(!['STANDARD','ZERO','EXEMPT','OUT_OF_SCOPE'].includes(category))throw recurringError('Invalid tax category.');
  const net=gross-disc,vat=category==='STANDARD'?(net*15n+50n)/100n:0n;
  subtotal+=net;tax+=vat;discount+=disc;
  if(subtotal+tax>999999999999999999n||discount>999999999999999999n)throw recurringError('Invoice exceeds supported accounting precision.');
  return {description:line.description.trim(),descriptionAr:typeof line.descriptionAr==='string'?line.descriptionAr.slice(0,2000):null,
   quantity:`${quantity/10000n}.${String(quantity%10000n).padStart(4,'0')}`,unitPrice:money(price),discountAmount:money(disc),
   taxCategory:category,taxRate:category==='STANDARD'?'15.00':'0.00',taxAmount:money(vat),lineTotal:money(net+vat),sortOrder:i};
 });
 if(subtotal+tax<=0n)throw recurringError('Recurring invoice total must be positive.');
 return {subtotal:money(subtotal),taxAmount:money(tax),discountAmount:money(discount),totalAmount:money(subtotal+tax),items};
}
