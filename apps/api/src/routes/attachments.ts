import { Router, type IRouter } from "express";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pool } from "@workspace/db";
import { requireAuthentication } from "../middlewares/auth";

const router: IRouter = Router();
router.use(requireAuthentication);

const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads", "attachments");
const MAX_BYTES = 50 * 1024 * 1024; // 50 MB
const ALLOWED_MIMES: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
};

let tableReady = false;
async function ensureAttachmentsTable() {
  if (tableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS document_attachments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL,
      entity_id UUID NOT NULL,
      file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INT NOT NULL,
      storage_path TEXT NOT NULL,
      uploaded_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_doc_attachments_entity ON document_attachments(organization_id, entity_type, entity_id);
  `);
  tableReady = true;
}

// Download / preview attachment (org isolated) — MUST be registered before /:entityType/:entityId
router.get("/organizations/:organizationId/attachments/file/:id", async (req: any, res) => {
  try {
    await ensureAttachmentsTable();
    const { organizationId: orgId, id } = req.params;
    const { rows } = await pool.query(
      `SELECT file_name AS "fileName", mime_type AS "mimeType", storage_path AS "storagePath"
       FROM document_attachments WHERE organization_id = $1 AND id = $2 LIMIT 1`,
      [orgId, id]
    );
    if (!rows.length) return res.status(404).json({ error: "Attachment not found" });

    const fullPath = path.resolve(UPLOAD_ROOT, rows[0].storagePath);
    if (!fullPath.startsWith(UPLOAD_ROOT) || !fs.existsSync(fullPath)) {
      return res.status(404).json({ error: "File not found on disk" });
    }

    res.setHeader("Content-Type", rows[0].mimeType);
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(rows[0].fileName)}"`);
    return fs.createReadStream(fullPath).pipe(res);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to download attachment" });
  }
});

// List attachments for a document
router.get("/organizations/:organizationId/attachments/:entityType/:entityId", async (req: any, res) => {
  try {
    await ensureAttachmentsTable();
    const { organizationId: orgId, entityType, entityId } = req.params;
    const kind = String(entityType || "").toUpperCase();
    if (!["BILL", "EXPENSE", "JOURNAL"].includes(kind)) {
      return res.status(400).json({ error: "Invalid entity type" });
    }
    const { rows } = await pool.query(
      `SELECT id, entity_type AS "entityType", entity_id AS "entityId",
              file_name AS "fileName", mime_type AS "mimeType",
              file_size AS "fileSize", created_at AS "createdAt"
       FROM document_attachments
       WHERE organization_id = $1 AND entity_type = $2 AND entity_id = $3
       ORDER BY created_at DESC`,
      [orgId, kind, entityId]
    );
    return res.json(rows);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load attachments" });
  }
});

// Upload attachment (base64 JSON payload: { fileName, mimeType, dataBase64 })
router.post("/organizations/:organizationId/attachments/:entityType/:entityId", async (req: any, res) => {
  try {
    await ensureAttachmentsTable();
    const { organizationId: orgId, entityType, entityId } = req.params;
    const kind = String(entityType || "").toUpperCase();
    if (!["BILL", "EXPENSE", "JOURNAL"].includes(kind)) {
      return res.status(400).json({ error: "Invalid entity type" });
    }

    const { fileName, mimeType, dataBase64 } = req.body || {};
    const ext = ALLOWED_MIMES[String(mimeType || "").toLowerCase()];
    if (!ext) {
      return res.status(400).json({ error: "Only PDF, PNG, JPG, and WebP files are allowed." });
    }
    if (!dataBase64 || typeof dataBase64 !== "string") {
      return res.status(400).json({ error: "File data is required." });
    }

    const cleanB64 = dataBase64.replace(/^data:[^;]+;base64,/, "");
    const buf = Buffer.from(cleanB64, "base64");
    if (buf.length === 0 || buf.length > MAX_BYTES) {
      return res.status(400).json({ error: "File size must be between 1 byte and 50 MB." });
    }

    const orgDir = path.join(UPLOAD_ROOT, orgId);
    fs.mkdirSync(orgDir, { recursive: true });
    const storedName = `${crypto.randomUUID()}${ext}`;
    const fullPath = path.join(orgDir, storedName);
    fs.writeFileSync(fullPath, buf);

    const safeFileName = String(fileName || `document${ext}`).replace(/[^\w.\-\u0600-\u06FF ]+/g, "_").slice(0, 180);
    const relPath = path.join(orgId, storedName);

    const { rows } = await pool.query(
      `INSERT INTO document_attachments (
        organization_id, entity_type, entity_id, file_name, mime_type, file_size, storage_path, uploaded_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      RETURNING id, entity_type AS "entityType", entity_id AS "entityId",
                file_name AS "fileName", mime_type AS "mimeType",
                file_size AS "fileSize", created_at AS "createdAt"`,
      [orgId, kind, entityId, safeFileName, String(mimeType).toLowerCase(), buf.length, relPath, req.auth?.userId || null]
    );

    return res.status(201).json(rows[0]);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to upload attachment" });
  }
});

// Delete attachment
router.delete("/organizations/:organizationId/attachments/:id", async (req: any, res) => {
  try {
    await ensureAttachmentsTable();
    const { organizationId: orgId, id } = req.params;
    const { rows } = await pool.query(
      `DELETE FROM document_attachments WHERE organization_id = $1 AND id = $2 RETURNING storage_path AS "storagePath"`,
      [orgId, id]
    );
    if (!rows.length) return res.status(404).json({ error: "Attachment not found" });
    const fullPath = path.resolve(UPLOAD_ROOT, rows[0].storagePath);
    if (fullPath.startsWith(UPLOAD_ROOT) && fs.existsSync(fullPath)) {
      try { fs.unlinkSync(fullPath); } catch {}
    }
    return res.status(204).send();
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to delete attachment" });
  }
});

export default router;
