import {describe,it,expect} from 'vitest';
import {classifyZatcaResponse,clearedXmlMatches,retryDelay} from './zatcaAcceptance';
import {exactDecimal,formatDecimal,scaledDecimal} from './zatcaDecimal';
const uuid='test-uuid',vat='399999999900003';
const artifact=(id=uuid,v=vat)=>Buffer.from(`<Invoice xmlns:cbc="urn:cbc" xmlns:cac="urn:cac" xmlns:ds="urn:ds"><cbc:UUID>${id}</cbc:UUID><cac:AccountingSupplierParty><cac:Party><cac:PartyTaxScheme><cbc:CompanyID>${v}</cbc:CompanyID></cac:PartyTaxScheme></cac:Party></cac:AccountingSupplierParty><ds:SignatureValue>proof</ds:SignatureValue></Invoice>`).toString('base64');
describe('Explicit gateway acceptance policy',()=>{
 it.each([200,202,204,208])('does not accept HTTP %s alone',http=>expect(classifyZatcaResponse(http,{},'CLEARANCE',uuid,vat).state).toBe('UNCERTAIN'));
 it('requires matching cleared XML, UUID and seller VAT',()=>{
  expect(classifyZatcaResponse(200,{clearanceStatus:'CLEARED',clearedInvoice:artifact()},'CLEARANCE',uuid,vat).state).toBe('ACCEPTED');
  for(const clearedInvoice of [undefined,artifact('foreign'),artifact(uuid,'310998877600003'),'not-base64'])expect(classifyZatcaResponse(200,{clearanceStatus:'CLEARED',clearedInvoice},'CLEARANCE',uuid,vat).state).toBe('UNCERTAIN');
 });
 it('accepts the documented clearance duplicate only with matching XML',()=>expect(classifyZatcaResponse(208,{clearedInvoice:artifact()},'CLEARANCE',uuid,vat)).toMatchObject({state:'ACCEPTED',duplicate:true}));
 it('preserves reporting warnings and explicit REPORTED status',()=>expect(classifyZatcaResponse(202,{reportingStatus:'REPORTED',validationResults:{warningMessages:[{code:'WARN'}]}},'REPORTING',uuid,vat)).toMatchObject({state:'ACCEPTED',warnings:true}));
 it('does not confuse reporting with clearance',()=>expect(classifyZatcaResponse(200,{reportingStatus:'REPORTED'},'CLEARANCE',uuid,vat).state).toBe('UNCERTAIN'));
 it('keeps conflicting acceptance/error evidence uncertain instead of allowing a fresh payload',()=>expect(classifyZatcaResponse(200,{reportingStatus:'REPORTED',validationResults:{errorMessages:[{code:'certificate-permissions',message:'VAT mismatch'}]}},'REPORTING',uuid,vat).state).toBe('UNCERTAIN'));
 it('distinguishes duplicate reporting evidence from arbitrary conflicts',()=>{
  expect(classifyZatcaResponse(409,{validationResults:{errorMessages:[{code:'invoice-already-reported',message:'Invoice already reported successfully'}]}},'REPORTING',uuid,vat).state).toBe('ACCEPTED');
  expect(classifyZatcaResponse(409,{error:'Conflict'},'REPORTING',uuid,vat).state).toBe('UNCERTAIN');
 });
 it.each([303,408,500,502,503,504])('blocks automatic retries for ambiguous HTTP %s',http=>expect(classifyZatcaResponse(http,{},'REPORTING',uuid,vat).state).toBe('UNCERTAIN'));
 it('rate limits with bounded exponential delay and Retry-After',()=>{
  expect(classifyZatcaResponse(429,{},'REPORTING',uuid,vat).state).toBe('RETRY');
  expect(retryDelay(1,null)).toBe(15);expect(retryDelay(2,'120')).toBe(120);
  expect(retryDelay(99,'999999')).toBe(3600);expect(retryDelay(1,'broken')).toBe(15);
 });
 it('rejects external entity and malformed artifacts',()=>{
  expect(clearedXmlMatches(Buffer.from('<!DOCTYPE Invoice [<!ENTITY secret SYSTEM "file:///x">]><Invoice/>').toString('base64'),uuid,vat)).toBe(false);
  expect(clearedXmlMatches('a'.repeat(4*1024*1024+1),uuid,vat)).toBe(false);
 });
 it('keeps large monetary amounts exact without floating point',()=>{
  expect(exactDecimal('9999999999999999.99',2)).toBe('9999999999999999.99');
  expect(formatDecimal(scaledDecimal('0.30',2)-scaledDecimal('0.10',2),2)).toBe('0.20');
  expect(exactDecimal('1.0001',4)).toBe('1.0001');expect(()=>exactDecimal('bad',2)).toThrow();
 });
});
