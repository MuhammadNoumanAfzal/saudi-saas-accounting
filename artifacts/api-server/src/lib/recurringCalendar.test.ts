import {describe,it,expect} from 'vitest';
import {occurrenceDate,recurringDate,recurringTotals,riyadhToday} from './recurringCalendar';
describe('Recurring calendar and exact accounting',()=>{
 it('anchors month ends and does not drift through February',()=>{
  expect(occurrenceDate('2024-01-31','MONTHLY',1)).toBe('2024-02-29');expect(occurrenceDate('2024-01-31','MONTHLY',2)).toBe('2024-03-31');
  expect(occurrenceDate('2025-01-30','MONTHLY',1)).toBe('2025-02-28');expect(occurrenceDate('2025-01-30','MONTHLY',2)).toBe('2025-03-30');
  expect(occurrenceDate('2024-02-29','YEARLY',1)).toBe('2025-02-28');
  expect(occurrenceDate('2025-04-30','QUARTERLY',1)).toBe('2025-07-31');
 });
 it('handles daily/weekly year boundaries and Riyadh midnight',()=>{
  expect(occurrenceDate('2025-12-31','DAILY',1)).toBe('2026-01-01');expect(occurrenceDate('2025-12-31','WEEKLY',1)).toBe('2026-01-07');
  expect(riyadhToday(new Date('2026-10-02T21:00:00Z'))).toBe('2026-10-03');
  expect(()=>recurringDate('2025-02-29')).toThrow();expect(()=>recurringDate('2026-02-30')).toThrow();
 });
 it('uses exact quantities and rounds VAT half up without binary floats',()=>{
  const result=recurringTotals([{description:'Service',quantity:'1.2345',unitPrice:'10.25',discountAmount:'0.01',taxCategory:'STANDARD'}]);
  expect(result.subtotal).toBe('12.64');expect(result.taxAmount).toBe('1.90');expect(result.totalAmount).toBe('14.54');
  expect(recurringTotals([{description:'Large',quantity:'1',unitPrice:'99999999999999.99',taxCategory:'ZERO'}]).totalAmount).toBe('99999999999999.99');
  expect(recurringTotals([{description:'Full precision',quantity:'1',unitPrice:'9999999999999999.99',taxCategory:'ZERO'}]).totalAmount).toBe('9999999999999999.99');
 });
 it('rejects excessive discounts, unsupported categories and invalid decimals',()=>{
  for(const line of [{quantity:'0',unitPrice:'1'},{quantity:'1',unitPrice:'1e3'},{quantity:'1',unitPrice:'1',discountAmount:'2'},{quantity:'1',unitPrice:'1',taxCategory:'INVALID'}])expect(()=>recurringTotals([{description:'Test',...line}])).toThrow();
  expect(()=>recurringTotals([])).toThrow();
 });
});
