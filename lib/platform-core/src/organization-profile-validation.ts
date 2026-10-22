export function organizationProfileErrors(input: Record<string, unknown>): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    if (typeof value === 'string' && key !== 'logoUrl' && value.length > 500) errors[key] = 'Must be 500 characters or fewer.';
  }
  if ('legalNameEnglish' in input && !String(input.legalNameEnglish ?? '').trim()) errors.legalNameEnglish = 'Legal name is required.';
  const checks: Record<string, [RegExp, string]> = {
    vatNumber: [/^3\d{13}3$/, 'VAT number must contain 15 digits and start and end with 3.'],
    commercialRegistrationNumber: [/^\d{10}$/, 'CR number must contain 10 digits.'],
    postalCode: [/^\d{5}$/, 'Postal code must contain 5 digits.'],
    buildingNumber: [/^\d{4}$/, 'Building number must contain 4 digits.'],
    additionalNumber: [/^\d{4}$/, 'Additional number must contain 4 digits.'],
    email: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address.'],
    phone: [/^\+?[\d ()-]{7,25}$/, 'Enter a valid phone number.'],
  };
  for (const [key, [pattern, message]] of Object.entries(checks)) {
    const value = input[key];
    if (value != null && value !== '' && (typeof value !== 'string' || !pattern.test(value.trim()))) errors[key] = message;
  }
  if (input.website) {
    try { const url = new URL(String(input.website)); if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw Error(); }
    catch { errors.website = 'Enter an HTTP or HTTPS website URL.'; }
  }
  return errors;
}
