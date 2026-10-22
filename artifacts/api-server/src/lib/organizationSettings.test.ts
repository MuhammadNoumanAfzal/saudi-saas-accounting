import { describe, expect, it } from 'vitest';
import { FISCAL_YEAR_STARTS, organizationSettingsError } from '@workspace/platform-core';
import { UpdateOrganizationBody } from '@workspace/api-zod';

describe('Organization accounting settings', () => {
  it('supports all twelve fiscal start months', () => {
    expect(FISCAL_YEAR_STARTS).toHaveLength(12);
    for (const fiscalYearStart of FISCAL_YEAR_STARTS) expect(organizationSettingsError({ fiscalYearStart })).toBeNull();
  });
  it.each([
    { currency: 'USD' }, { timezone: 'Asia/Karachi' }, { invoiceLanguage: 'en' },
    { numberFormat: 'arabic' }, { fiscalYearStart: '13-01' }, { fiscalYearStart: '02-30' },
    { legalNameEnglish: '   ' },
  ])('rejects unsupported or invalid changes: %j', input => {
    expect(organizationSettingsError(input)).not.toBeNull();
  });
  it('preserves existing legacy preferences without enabling new changes', () => {
    expect(organizationSettingsError({ invoiceLanguage: 'ar' }, { invoiceLanguage: 'ar' })).toBeNull();
    expect(organizationSettingsError({ invoiceLanguage: 'en' }, { invoiceLanguage: 'ar' })).not.toBeNull();
  });
  it('does not reset omitted fields in a profile patch', () => {
    const parsed = UpdateOrganizationBody.partial().parse({ city: 'Jeddah' });
    expect(parsed).toEqual({ city: 'Jeddah' });
  });
});
