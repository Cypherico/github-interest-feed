import {
  randomBytes,
  randomInt,
  createHash,
  timingSafeEqual,
} from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getSql, toDbUser, type DbUser } from "./db.js";

/**
 * Cookie sessions plus email OTP codes. Sessions live in Postgres so every
 * serverless instance agrees on who is signed in.
 */

export const SESSION_COOKIE = "gitbook_session";
const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

export function parseCookies(req: VercelRequest): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (name) out[name] = decodeURIComponent(value);
  }
  return out;
}

function cookieFlags(maxAgeSeconds: number | null): string {
  const secure = process.env.VERCEL === "1" ? "; Secure" : "";
  const expiry =
    maxAgeSeconds === null
      ? "; Expires=Thu, 01 Jan 1970 00:00:00 GMT"
      : `; Max-Age=${maxAgeSeconds}`;
  return `Path=/; HttpOnly; SameSite=Lax${secure}${expiry}`;
}

export function setSessionCookie(res: VercelResponse, token: string): void {
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; ${cookieFlags(Math.floor(SESSION_TTL_MS / 1000))}`,
  );
}

export function clearSessionCookie(res: VercelResponse): void {
  res.setHeader("Set-Cookie", `${SESSION_COOKIE}=; ${cookieFlags(null)}`);
}

/** Create a session row and return its token. */
export async function createSession(userId: string): Promise<string> {
  const sql = await getSql();
  const token = randomBytes(32).toString("hex");
  await sql.query(
    "INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, $3)",
    [token, userId, Date.now() + SESSION_TTL_MS],
  );
  return token;
}

/** The signed-in user for this request, or null. */
export async function getSessionUser(
  req: VercelRequest,
): Promise<DbUser | null> {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return null;
  const sql = await getSql();
  const rows = await sql.query(
    `SELECT u.id, u.name, u.email, u.email_verified_at, u.is_anonymous, u.role, u.created_at
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = $1 AND s.expires_at > $2`,
    [token, Date.now()],
  );
  if (rows.length === 0) return null;
  return toDbUser(rows[0] as Record<string, unknown>);
}

/** Delete the request's session, if any. */
export async function destroySession(req: VercelRequest): Promise<void> {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return;
  const sql = await getSql();
  await sql.query("DELETE FROM sessions WHERE token = $1", [token]);
}

function hashCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

function codesEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) return false;
  return timingSafeEqual(aBuf, bBuf);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Store a fresh 6-digit code for this email, replacing any previous one. */
export async function createOtp(email: string): Promise<string> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const sql = await getSql();
  await sql.query(
    `INSERT INTO email_otps (email, code_hash, expires_at, attempts)
     VALUES ($1, $2, $3, 0)
     ON CONFLICT (email) DO UPDATE SET code_hash = $2, expires_at = $3, attempts = 0`,
    [email, hashCode(code), Date.now() + OTP_TTL_MS],
  );
  return code;
}

export type OtpResult = "ok" | "missing" | "expired" | "mismatch" | "locked";

/** Check a submitted code. Wrong guesses are counted; five locks the code out. */
export async function verifyOtp(
  email: string,
  code: string,
): Promise<OtpResult> {
  const sql = await getSql();
  const rows = await sql.query(
    "SELECT code_hash, expires_at, attempts FROM email_otps WHERE email = $1",
    [email],
  );
  if (rows.length === 0) return "missing";
  const row = rows[0] as {
    code_hash: string;
    expires_at: number;
    attempts: number;
  };
  if (Number(row.expires_at) <= Date.now()) {
    await sql.query("DELETE FROM email_otps WHERE email = $1", [email]);
    return "expired";
  }
  if (Number(row.attempts) >= OTP_MAX_ATTEMPTS) {
    await sql.query("DELETE FROM email_otps WHERE email = $1", [email]);
    return "locked";
  }
  if (!codesEqual(String(row.code_hash), hashCode(code.trim()))) {
    await sql.query(
      "UPDATE email_otps SET attempts = attempts + 1 WHERE email = $1",
      [email],
    );
    return "mismatch";
  }
  await sql.query("DELETE FROM email_otps WHERE email = $1", [email]);
  return "ok";
}

/** Best-effort viewer id: null when signed out or the lookup fails. */
export async function getViewerId(req: VercelRequest): Promise<string | null> {
  try {
    const user = await getSessionUser(req);
    return user?.id ?? null;
  } catch {
    return null;
  }
}

/** True for Vercel Cron invocations (or a matching shared secret). */
export function isCronRequest(req: VercelRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    return req.headers.authorization === `Bearer ${secret}`;
  }
  // Vercel's documented cron markers. Spoofable, but these endpoints only
  // refresh public data — set CRON_SECRET if you want a shared secret.
  const schedule = req.headers["x-vercel-cron-schedule"];
  if (typeof schedule === "string" && schedule.length > 0) return true;
  const ua = req.headers["user-agent"] ?? "";
  return typeof ua === "string" && ua.startsWith("vercel-cron/");
}
