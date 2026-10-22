import {describe,it,expect} from 'vitest';
import {redactSecurityFields} from './securityRedaction';
describe('Security audit redaction',()=>{
 it('removes nested credentials without rewriting ordinary audit facts',()=>{
  const value={status:'ACTIVE',role:'accountant',invoiceNumber:'INV-1',nested:[{private_key:'key',secret:'secret',binarySecurityToken:'token',authorization:'bearer',amount:'10.00'}]};
  const out=redactSecurityFields(value);
  expect((out as any).nested[0]).toMatchObject({private_key:'[REDACTED]',secret:'[REDACTED]',binarySecurityToken:'[REDACTED]',authorization:'[REDACTED]'});
  expect(out).toMatchObject({status:'ACTIVE',role:'accountant',invoiceNumber:'INV-1',nested:[{amount:'10.00'}]});
  expect(value.nested[0].private_key).toBe('key');
 });
});
