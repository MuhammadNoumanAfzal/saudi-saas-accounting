import { createHash } from 'node:crypto';
import type { RequestHandler } from 'express';
import { getActiveBranchId } from './branchScope';
import { loadInvoicePdfData } from './invoicePdfData';
import { generateInvoicePdf, invoicePdfFilename } from './invoicePdf';

export function createInvoicePdfHandler(load = loadInvoicePdfData, generate = generateInvoicePdf): RequestHandler {
  return async (req, res, next) => {
    try {
      const organizationId = String(req.params.organizationId), invoiceId = String(req.params.invoiceId);
      const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuid.test(organizationId) || !uuid.test(invoiceId)) { res.status(400).json({ error: 'Invalid organization or invoice ID.' }); return; }
      const branchId = await getActiveBranchId(req, res, organizationId);
      const data = await load(organizationId, invoiceId, branchId);
      if (!data) { res.status(404).json({ error: 'Invoice not found in this organization/branch.' }); return; }
      const buffer = await generate(data);
      const etag = `"${createHash('sha256').update(buffer).digest('hex')}"`;
      res.set({ 'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': `attachment; filename="${invoicePdfFilename(data.invoiceNumber)}"`, ETag: etag });
      res.send(buffer);
    } catch (error: unknown) {
      const failure = error as { statusCode?: number };
      if (failure.statusCode === 503) { res.set('Retry-After', '5').status(503).json({ error: 'PDF service is busy. Please retry shortly.' }); return; }
      // Browser paths and renderer internals must never be returned to clients.
      res.status(503).json({ error: 'PDF generation is temporarily unavailable. Please retry or contact your administrator.' });
      req.log?.error({ err: error }, 'Invoice PDF generation failed');
    }
  };
}
