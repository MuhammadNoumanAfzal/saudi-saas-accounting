import {approvalError} from './documentApprovals';
export function decimalUnits(input:unknown,scale=2){
 const text=String(input??'0');if(!new RegExp(`^\\d{1,14}(\\.\\d{1,${scale}})?$`).test(text))throw approvalError(`Amounts must be non-negative with at most ${scale} decimal places.`);
 const [whole,fraction='']=text.split('.');return BigInt(whole)*10n**BigInt(scale)+BigInt(fraction.padEnd(scale,'0'));
}
export function decimalText(value:bigint,scale=2){const divisor=10n**BigInt(scale);return `${value/divisor}.${String(value%divisor).padStart(scale,'0')}`;}
export function exactBillTotals(input:unknown){
 if(!Array.isArray(input)||input.length<1||input.length>200)throw approvalError('A bill must contain 1-200 lines.');
 let subtotal=0n,tax=0n,discount=0n;
 const items=input.map((item,index)=>{
  const qty=decimalUnits(item.quantity??'1',4),price=decimalUnits(item.unitPrice),disc=decimalUnits(item.discountAmount);
  if(qty===0n||!String(item.description||'').trim()||String(item.description).length>2000)throw approvalError('Each line needs a positive quantity and a description of at most 2000 characters.');
  const category=String(item.taxCategory||'STANDARD');if(!['STANDARD','ZERO_RATED','EXEMPT','OUT_OF_SCOPE','ZERO'].includes(category))throw approvalError('Invalid VAT category.');
  const gross=(qty*price+5000n)/10000n;if(disc>gross)throw approvalError('Line discount cannot exceed its gross amount.');
  const net=gross-disc,lineTax=category==='STANDARD'?(net*15n+50n)/100n:0n;
  subtotal+=net;tax+=lineTax;discount+=disc;
  return {catalogItemId:item.catalogItemId||null,itemCode:item.itemCode||null,description:String(item.description).trim(),descriptionAr:item.descriptionAr||null,unitId:item.unitId||null,
   quantity:decimalText(qty,4),unitPrice:decimalText(price),discountAmount:decimalText(disc),taxCategory:category,taxRate:category==='STANDARD'?'15.00':'0.00',taxAmount:decimalText(lineTax),lineTotal:decimalText(net+lineTax),sortOrder:index};
 });
 if(subtotal+tax<=0n||subtotal+tax>999999999999999999n)throw approvalError('Bill total must be positive and within the supported precision.');
 return {subtotal:decimalText(subtotal),discountAmount:decimalText(discount),taxAmount:decimalText(tax),totalAmount:decimalText(subtotal+tax),items};
}
