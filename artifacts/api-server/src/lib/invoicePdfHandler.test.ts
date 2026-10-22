import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createInvoicePdfHandler } from './invoicePdfHandler';
import { sampleInvoicePdf } from './invoicePdf.fixtures';
import { clearedInvoiceQr } from './invoicePdfData';
import { requireModule } from '../middlewares/moduleEntitlement';

vi.mock('./branchScope', () => ({ getActiveBranchId: async () => 'branch-A' }));
vi.mock('../middlewares/auth', () => ({
  getOrCreateLocalUser: async (req: express.Request) => req.header('x-test-auth') ? { id: 'pdf-test-user' } : null,
  getMembership: async (_user: string, organizationId: string) => organizationId === sampleInvoicePdf.organizationId ? { role: 'owner', status:'ACTIVE' } : null,
}));
vi.mock('./moduleEntitlements', () => ({ hasModuleEntitlement: async () => true }));

describe('Invoice PDF endpoint', () => {
  const load = vi.fn(), render = vi.fn();
  const app = express();
  app.get('/organizations/:organizationId/invoices/:invoiceId/pdf', requireModule('sales'), createInvoicePdfHandler(load, render));
  const url = `/organizations/${sampleInvoicePdf.organizationId}/invoices/${sampleInvoicePdf.id}/pdf`;
  beforeEach(() => { load.mockReset().mockResolvedValue(sampleInvoicePdf); render.mockReset().mockResolvedValue(Buffer.from('%PDF-1.7 test')); });

  it('returns PDF attachment with private cache headers and branch-scoped lookup', async () => {
    const response = await request(app).get(url).set('x-test-auth', 'owner');
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/pdf');
    expect(response.headers['content-disposition']).toContain('INV-00124.pdf');
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(load).toHaveBeenCalledWith(sampleInvoicePdf.organizationId, sampleInvoicePdf.id, 'branch-A');
  });
  it('does not load/render for unauthenticated users or unauthorized organizations', async () => {
    expect((await request(app).get(url)).status).toBe(401);
    expect((await request(app).get(url.replace(sampleInvoicePdf.organizationId, '30000000-0000-4000-8000-000000000001')).set('x-test-auth', 'owner')).status).toBe(403);
    expect(load).not.toHaveBeenCalled(); expect(render).not.toHaveBeenCalled();
  });
  it('returns 404 without rendering a missing or cross-tenant invoice', async () => {
    load.mockResolvedValue(null);
    expect((await request(app).get(url).set('x-test-auth', 'owner')).status).toBe(404);
    expect(render).not.toHaveBeenCalled();
  });
  it('rejects invalid IDs before accessing the database', async () => {
    expect((await request(app).get(url.replace(sampleInvoicePdf.id, 'bad-id')).set('x-test-auth', 'owner')).status).toBe(400);
    expect(load).not.toHaveBeenCalled();
  });
  it('does not expose renderer paths or private credentials in error responses', async () => {
    render.mockRejectedValue(new Error('C:/private/ZATCA_SECRET_ENCRYPTION_KEY=private-secret'));
    const response = await request(app).get(url).set('x-test-auth', 'owner');
    expect(response.status).toBe(503);
    expect(response.text).not.toContain('private-secret');
    expect(response.text).not.toContain('C:/private');
  });
  it('extracts only the QR payload from cleared XML and rejects entity declarations', () => {
    const xml = '<Invoice xmlns:cac="urn:cac" xmlns:cbc="urn:cbc"><cac:AdditionalDocumentReference><cbc:ID>QR</cbc:ID><cac:Attachment><cbc:EmbeddedDocumentBinaryObject mimeCode="text/plain">UVI=</cbc:EmbeddedDocumentBinaryObject></cac:Attachment></cac:AdditionalDocumentReference></Invoice>';
    expect(clearedInvoiceQr({ clearedInvoice: Buffer.from(xml).toString('base64') })).toBe('UVI=');
    expect(clearedInvoiceQr({ clearedInvoice: Buffer.from('<!DOCTYPE Invoice []>' + xml).toString('base64') })).toBeNull();
    expect(clearedInvoiceQr({ binarySecurityToken: 'private' })).toBeNull();
  });
});
