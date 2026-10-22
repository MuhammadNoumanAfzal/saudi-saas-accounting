export const FISCAL_YEAR_STARTS = Array.from({ length: 12 }, (_, month) =>
  String(month + 1).padStart(2, '0') + '-01',
);

export function organizationSettingsError(
  input: Record<string, unknown>,
  current?: Record<string, unknown>,
): string | null {
  const fixed = { currency: 'SAR', timezone: 'Asia/Riyadh', invoiceLanguage: 'bilingual', numberFormat: 'western' };
  for (const [field, supported] of Object.entries(fixed)) {
    const value = input[field];
    if (value !== undefined && value !== supported && value !== current?.[field]) {
      return field + ' currently supports only ' + supported + '.';
    }
  }
  if (input.fiscalYearStart !== undefined &&
      !FISCAL_YEAR_STARTS.includes(String(input.fiscalYearStart)) &&
      input.fiscalYearStart !== current?.fiscalYearStart) {
    return 'Fiscal year must start on the first day of a selected month.';
  }
  if (input.legalNameEnglish !== undefined &&
      (typeof input.legalNameEnglish !== 'string' || !input.legalNameEnglish.trim())) {
    return 'Legal name is required.';
  }
  return null;
}
