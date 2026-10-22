import {describe,it,expect} from 'vitest';
import {matchingCents,matchingText,matchingInput} from './bankMatchingAmounts';
const id=(n:number)=>`93000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const base=()=>({requestKey:id(1),reason:'Reviewed settlement',statements:[{id:id(2),amount:'100.00'}],lines:[{id:id(3),amount:'100.00'}]});
describe('Exact matching allocations',()=>{
 it('round trips large signed amounts without floating point',()=>{expect(matchingText(matchingCents('-9999999999999999.99'))).toBe('-9999999999999999.99');expect(matchingCents('0.1')).toBe(10n);});
 it('rejects zero, extra precision, duplicate IDs and excess selections',()=>{expect(()=>matchingCents('0.001')).toThrow();expect(()=>matchingInput({...base(),lines:[{id:id(3),amount:'0'}]})).toThrow();expect(()=>matchingInput({...base(),lines:[...base().lines,...base().lines]})).toThrow();expect(()=>matchingInput({...base(),lines:Array.from({length:51},(_,n)=>({id:id(n+10),amount:'1'}))})).toThrow();});
 it('rejects differences and mixed directions',()=>{expect(()=>matchingInput({...base(),lines:[{id:id(3),amount:'99.99'}]})).toThrow('balance exactly');expect(()=>matchingInput({...base(),statements:[{id:id(2),amount:'-100'}]})).toThrow('same direction');});
 it('supports reviewed one-to-many and many-to-one totals',()=>{expect(matchingInput({...base(),lines:[{id:id(3),amount:'40'},{id:id(4),amount:'60'}]}).lines).toHaveLength(2);expect(matchingInput({...base(),statements:[{id:id(2),amount:'40'},{id:id(4),amount:'60'}]}).statements).toHaveLength(2);});
 it('requires explicit fee totals and VAT evidence',()=>{const input={...base(),lines:[{id:id(3),amount:'111.50'}],fee:{net:'10',vat:'1.50',expenseAccountId:id(5),vatAccountId:id(6),date:'2026-10-04',taxInvoiceReference:'BANK-TAX-1'}};expect(matchingInput(input).fee?.vat).toBe('1.50');expect(()=>matchingInput({...input,fee:{...input.fee,vat:'1.49'}})).toThrow();expect(()=>matchingInput({...input,fee:{...input.fee,taxInvoiceReference:''}})).toThrow('tax invoice');});
});
