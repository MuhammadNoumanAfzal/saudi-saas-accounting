import { describe, expect, it } from 'vitest';
import { catalogDocumentTax } from '@workspace/platform-core';

describe('Catalog VAT mapping to document lines', () => {
  it.each(['ZERO_RATED', 'ZERO', 'EXEMPT', 'OUT_OF_SCOPE'])('preserves zero VAT for %s', category => {
    const mapped = catalogDocumentTax(category);
    expect(mapped.taxCategory).toBe(category === 'ZERO_RATED' ? 'ZERO' : category);
    expect(mapped.taxRate).toBe('0.00');
  });
  it('calculates 75 SAR VAT and 1575 SAR total for a 500 standard and 1000 zero-rated item', () => {
    const lines = [{ price: 500, category: 'STANDARD' }, { price: 1000, category: 'ZERO_RATED' }];
    const vat = lines.reduce((sum, line) => sum + line.price * Number(catalogDocumentTax(line.category).taxRate) / 100, 0);
    expect(vat).toBe(75);
    expect(lines.reduce((sum, line) => sum + line.price, 0) + vat).toBe(1575);
  });
  it('restores standard VAT when switching from a zero-rated item', () => {
    expect(catalogDocumentTax('STANDARD')).toEqual({ taxCategory: 'STANDARD', taxRate: '15.00' });
  });
});
