/** Catalog uses ZERO_RATED; document lines use ZERO. */
export function catalogDocumentTax(category: string | null | undefined) {
  const taxCategory = category === 'ZERO_RATED' || category === 'ZERO' ? 'ZERO'
    : category === 'EXEMPT' ? 'EXEMPT'
    : category === 'OUT_OF_SCOPE' ? 'OUT_OF_SCOPE' : 'STANDARD';
  return { taxCategory, taxRate: taxCategory === 'STANDARD' ? '15.00' : '0.00' } as const;
}
