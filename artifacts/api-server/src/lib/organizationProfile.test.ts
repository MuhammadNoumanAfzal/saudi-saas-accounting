import { describe, it, expect } from 'vitest';
import { organizationProfileErrors } from '@workspace/platform-core';
import { validateOrganizationLogo } from './organizationLogo';
import { createRequire } from 'node:module';
const { PNG } = createRequire(import.meta.url)('pngjs');
describe('Organization profile validation', () => {
  it('accepts blank optional details', () => expect(organizationProfileErrors({ legalNameEnglish: 'Company', vatNumber: '', website: '' })).toEqual({}));
  it('rejects invalid identifiers and unsafe URLs', () => {
    expect(Object.keys(organizationProfileErrors({legalNameEnglish:' ',vatNumber:'123',commercialRegistrationNumber:'abc',postalCode:'12',email:'bad',website:'javascript:alert(1)'}))).toHaveLength(6);
  });
  it('accepts real-format values without claiming registration verification', () => {
    expect(organizationProfileErrors({vatNumber:'310123456700003',commercialRegistrationNumber:'1012345678',postalCode:'12345',buildingNumber:'1234',email:'owner@example.test',website:'https://example.test'})).toEqual({});
  });
  it('decodes bounded PNG data and rejects spoofed or oversized uploads', () => {
    const png = new PNG({width:1,height:1});
    const value = 'data:image/png;base64,' + PNG.sync.write(png).toString('base64');
    expect(validateOrganizationLogo(value)).toBeNull();
    expect(validateOrganizationLogo(null)).toBeNull();
    expect(validateOrganizationLogo('data:image/svg+xml;base64,AAAA')).not.toBeNull();
    expect(validateOrganizationLogo('data:image/png;base64,AAAA')).not.toBeNull();
    expect(validateOrganizationLogo('data:image/png;base64,'+'A'.repeat(280001))).not.toBeNull();
  });
});
