import crypto from "node:crypto";
import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import {
  clearSessionCookie,
  createSession,
  ensureLocalAuthSchema,
  hashPassword,
  resolveLocalSession,
  revokeSessionByToken,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  validatePasswordStrength,
  verifyPassword,
} from "../lib/localAuth";

const router: IRouter = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.post("/auth/register", async (req, res) => {
  try {
    await ensureLocalAuthSchema();
    const fullName = String(req.body?.fullName ?? "").trim();
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");
    const confirmPassword = String(req.body?.confirmPassword ?? "");

    if (fullName.length < 2) {
      res.status(400).json({ error: "Please enter your full name (at least 2 characters)." });
      return;
    }
    if (!EMAIL_RE.test(email)) {
      res.status(400).json({ error: "Please enter a valid email address." });
      return;
    }
    const pwErr = validatePasswordStrength(password);
    if (pwErr) {
      res.status(400).json({ error: pwErr });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: "Passwords do not match." });
      return;
    }

    const existing = await pool.query(
      `SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1`,
      [email],
    );
    if (existing.rows.length > 0) {
      res.status(409).json({ error: "An account with this email already exists. Please sign in." });
      return;
    }

    const passwordHash = await hashPassword(password);
    const id = crypto.randomUUID();
    const localUserId = `local_${id}`;
    const { rows } = await pool.query(
      `INSERT INTO users (id, clerk_user_id, email, display_name, password_hash)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, clerk_user_id, email, display_name`,
      [id, localUserId, email, fullName, passwordHash],
    );
    const user = rows[0];
    const { rawToken } = await createSession(user.id, req);
    setSessionCookie(res, rawToken);

    res.status(201).json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
      },
    });
  } catch (err) {
    res.status(500).json({ error: "Unable to create account right now. Please try again." });
  }
});

router.post("/auth/login", async (req, res) => {
  try {
    await ensureLocalAuthSchema();
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");

    if (!EMAIL_RE.test(email) || !password) {
      res.status(400).json({ error: "Please enter your email and password." });
      return;
    }

    const { rows } = await pool.query(
      `SELECT id, clerk_user_id, email, display_name, password_hash
       FROM users
       WHERE LOWER(email) = $1
       LIMIT 1`,
      [email],
    );
    const user = rows[0];
    if (!user || !user.password_hash) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }

    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }

    const { rawToken } = await createSession(user.id, req);
    setSessionCookie(res, rawToken);

    res.json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
      },
    });
  } catch {
    res.status(500).json({ error: "Unable to sign in right now. Please try again." });
  }
});

router.post("/auth/logout", async (req, res) => {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (rawToken && typeof rawToken === "string") {
      await revokeSessionByToken(rawToken);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  } catch {
    clearSessionCookie(res);
    res.json({ ok: true });
  }
});

router.get("/auth/me", async (req, res) => {
  const session = await resolveLocalSession(req);
  if (!session) {
    res.json({ authenticated: false, user: null });
    return;
  }
  res.json({
    authenticated: true,
    user: {
      id: session.userId,
      email: session.email,
      displayName: session.displayName,
    },
  });
});

export default router;
