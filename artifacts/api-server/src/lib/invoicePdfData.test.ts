import { afterEach, describe, expect, it, vi } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import { db } from '@workspace/db';
import { loadInvoicePdfData } from './invoicePdfData';

afterEach(() => vi.restoreAllMocks());
describe('PDF data isolation', () => {
  it('checks invoice ownership and branch before loading customer or submission data', async () => {
    let params: unknown[] = [];
    const select = vi.spyOn(db, 'select').mockImplementation(() => ({ from: () => ({ where: (condition: any) => {
      params = new PgDialect().sqlToQuery(condition).params;
      return { limit: async () => [] };
    } }) }) as never);
    const data = await loadInvoicePdfData('org-A', 'foreign-invoice', 'branch-A');
    expect(data).toBeNull();
    expect(params).toEqual(['org-A', 'foreign-invoice', 'branch-A']);
    expect(select).toHaveBeenCalledTimes(1);
  });
});
