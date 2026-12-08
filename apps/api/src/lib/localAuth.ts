import crypto from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { pool } from "@workspace/db";

export const SESSION_COOKIE_NAME = "kb_session";
const SESSION_TTL_DAYS = 30;
const isProduction = process.env.NODE_ENV === "production";

let authSchemaReady = false;

export async function ensureLocalAuthSchema(): Promise<void> {
  if (authSchemaReady) return;
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
    CREATE TABLE IF NOT EXISTS auth_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      user_agent TEXT,
      ip_address TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS idx_auth_sessions_token_hash ON auth_sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_id ON auth_sessions(user_id);
  `);
  authSchemaReady = true;
}

export function validatePasswordStrength(password: string): string | null {
  if (typeof password !== "string" || password.length < 8) {
    return "Password must be at least 8 characters long.";
  }
  if (!/[a-zA-Z]/.test(password)) {
    return "Password must contain at least one letter.";
  }
  if (!/[0-9]/.test(password)) {
    return "Password must contain at least one number.";
  }
  if (!/[^a-zA-Z0-9]/.test(password)) {
    return "Password must contain at least one special symbol (e.g. !@#$%).";
  }
  return null;
}

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString("hex");
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(`scrypt:${salt}:${derivedKey.toString("hex")}`);
    });
  });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const parts = storedHash.split(":");
    if (parts.length !== 3 || parts[0] !== "scrypt") {
      resolve(false);
      return;
    }
    const [, salt, keyHex] = parts;
    const keyBuf = Buffer.from(keyHex, "hex");
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      else if (derivedKey.length !== keyBuf.length) resolve(false);
      else resolve(crypto.timingSafeEqual(derivedKey, keyBuf));
    });
  });
}

function sha256(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function setSessionCookie(res: Response, rawToken: string): void {
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
  });
}

export async function createSession(
  userId: string,
  req: Request,
): Promise<{ rawToken: string; sessionId: string }> {
  await ensureLocalAuthSchema();
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = sha256(rawToken);
  const sessionId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  const userAgent = String(req.headers["user-agent"] ?? "").slice(0, 300);
  const ip = String(req.ip ?? req.socket?.remoteAddress ?? "").slice(0, 64);

  await pool.query(
    `INSERT INTO auth_sessions (id, user_id, token_hash, user_agent, ip_address, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [sessionId, userId, tokenHash, userAgent, ip, expiresAt],
  );

  return { rawToken, sessionId };
}

export async function revokeSessionByToken(rawToken: string): Promise<void> {
  await ensureLocalAuthSchema();
  const tokenHash = sha256(rawToken);
  await pool.query(
    `UPDATE auth_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`,
    [tokenHash],
  );
}

export async function resolveLocalSession(req: Request): Promise<{
  sessionId: string;
  userId: string;
  clerkUserId: string;
  email: string;
  displayName: string;
} | null> {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (!rawToken || typeof rawToken !== "string") return null;

  try {
    await ensureLocalAuthSchema();
    const tokenHash = sha256(rawToken);
    const { rows } = await pool.query(
      `SELECT s.id AS session_id, u.id AS user_id, u.clerk_user_id, u.email, u.display_name
       FROM auth_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1
         AND s.revoked_at IS NULL
         AND s.expires_at > NOW()
       LIMIT 1`,
      [tokenHash],
    );
    if (!rows.length) return null;
    const row = rows[0];
    // Fire-and-forget last_active_at update
    pool
      .query(`UPDATE auth_sessions SET last_active_at = NOW() WHERE id = $1`, [row.session_id])
      .catch(() => {});
    return {
      sessionId: row.session_id,
      userId: row.user_id,
      clerkUserId: row.clerk_user_id,
      email: row.email,
      displayName: row.display_name,
    };
  } catch {
    return null;
  }
}

export async function localSessionMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const session = await resolveLocalSession(req);
    if (session) {
      (req as Request & { localAuthUserId?: string; localSessionId?: string }).localAuthUserId =
        session.clerkUserId;
      (req as Request & { localAuthUserId?: string; localSessionId?: string }).localSessionId =
        session.sessionId;
    }
  } catch {
    // Non-fatal: fall through as unauthenticated
  }
  next();
}
