import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";

const router: IRouter = Router();

let tableReady = false;
async function ensureTable() {
  if (tableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS qa_tracker_state (
      id TEXT PRIMARY KEY,
      state JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  tableReady = true;
}

router.get("/qa-tracker", async (_req, res) => {
  try {
    await ensureTable();
    const { rows } = await pool.query(
      `SELECT state, updated_at FROM qa_tracker_state WHERE id = 'default' LIMIT 1`,
    );
    if (!rows.length) {
      res.json({ state: {}, updatedAt: null });
      return;
    }
    res.json({ state: rows[0].state ?? {}, updatedAt: rows[0].updated_at });
  } catch (err) {
    res.status(500).json({ error: "Failed to load QA tracker state" });
  }
});

router.put("/qa-tracker", async (req, res) => {
  try {
    await ensureTable();
    const nextState = req.body?.state;
    if (!nextState || typeof nextState !== "object") {
      res.status(400).json({ error: "Invalid state payload" });
      return;
    }
    const { rows } = await pool.query(
      `INSERT INTO qa_tracker_state (id, state, updated_at)
       VALUES ('default', $1::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state, updated_at = NOW()
       RETURNING state, updated_at`,
      [JSON.stringify(nextState)],
    );
    res.json({ state: rows[0].state, updatedAt: rows[0].updated_at });
  } catch (err) {
    res.status(500).json({ error: "Failed to save QA tracker state" });
  }
});

export default router;
