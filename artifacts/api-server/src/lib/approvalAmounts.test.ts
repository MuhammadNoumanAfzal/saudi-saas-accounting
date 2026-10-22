import {describe,it,expect} from 'vitest';
import {exactBillTotals,decimalUnits} from './approvalAmounts';
import {approvalKind,assertApprovalRole} from './documentApprovals';
import {featureForApi,featureForPath,featuresForPlan} from '@workspace/platform-core';
describe('Approval validation and exact bill arithmetic',()=>{
 it('rounds quantity and VAT in integer units without floating drift',()=>{
  const result=exactBillTotals([{description:'Service',quantity:'3',unitPrice:'0.10',discountAmount:'0.01',taxCategory:'STANDARD'}]);
  expect(result).toMatchObject({subtotal:'0.29',discountAmount:'0.01',taxAmount:'0.04',totalAmount:'0.33'});
  expect(exactBillTotals([{description:'Fraction',quantity:'0.3333',unitPrice:'100.00',taxCategory:'STANDARD'}]).totalAmount).toBe('38.33');
 });
 it('rejects malformed amounts, excessive precision, over-discounts and empty bills',()=>{
  for(const amount of ['-1','NaN','1e3','0.001'])expect(()=>decimalUnits(amount)).toThrow();
  expect(()=>exactBillTotals([])).toThrow();
  expect(()=>exactBillTotals([{description:'A',quantity:'1',unitPrice:'1',discountAmount:'2'}])).toThrow('discount');
  expect(()=>exactBillTotals([{description:'A',quantity:'0',unitPrice:'1'}])).toThrow('quantity');
 });
 it('separates purchasing and journal roles and rejects unsupported document kinds',()=>{
  expect(()=>assertApprovalRole('purchasing','BILL')).not.toThrow();
  expect(()=>assertApprovalRole('purchasing','JOURNAL')).toThrow();
  expect(()=>assertApprovalRole('viewer','BILL')).toThrow();expect(()=>approvalKind('INVOICE')).toThrow();
 });
 it('requires Premium for approval management including case and trailing slash variants',()=>{
  expect(featuresForPlan('plus')).not.toContain('approval_workflows');expect(featuresForPlan('premium')).toContain('approval_workflows');
  expect(featureForApi('POST','/APPROVALS/BILL/test/approve/')).toBe('approval_workflows');
  expect(featureForPath('/accounting/approvals')).toBe('approval_workflows');
 });
});
