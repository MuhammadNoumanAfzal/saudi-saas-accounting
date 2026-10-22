import {describe,it,expect} from 'vitest';
import {moneyUnits,moneyText,paymentInput} from './accountingMoney';
import {exactBillTotals} from './approvalAmounts';
describe('Exact accounting amounts',()=>{
 it('preserves cents and large numeric amounts',()=>{expect(moneyUnits('99999999999999.99')).toBe(9999999999999999n);expect(moneyText(10n+20n)).toBe('0.30');expect(moneyText(-1n)).toBe('-0.01');});
 it('rejects hidden rounding, negative and nonfinite inputs',()=>{for(const v of ['1.001','-1','1e3','NaN','Infinity'])expect(()=>moneyUnits(v)).toThrow();});
 it('calculates discounted VAT lines exactly',()=>{expect(exactBillTotals([{description:'Service',quantity:'3',unitPrice:'0.10',discountAmount:'0.01'}])).toMatchObject({subtotal:'0.29',taxAmount:'0.04',totalAmount:'0.33'});});
 it('validates payment dates, positive amounts and retry identity',()=>{expect(()=>paymentInput({amount:0},'bad')).toThrow();expect(()=>paymentInput({amount:1,paymentDate:'invalid'},'95000000-0000-4000-8000-000000000001')).toThrow('date');});
});
