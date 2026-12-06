import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  createSession,
  getSessionUser,
  isValidEmail,
  setSessionCookie,
  verifyOtp,
} from "../_lib/auth.js";
import { getSql, newId, toDbUser, toUserJson } from "../_lib/db.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }
  const email = String(req.body?.email ?? "")
    .trim()
    .toLowerCase();
  const code = String(req.body?.code ?? "").trim();
  if (!isValidEmail(email) || !code) {
    return res
      .status(400)
      .json({ error: "Enter the email and the six-digit code." });
  }
  const result = await verifyOtp(email, code);
  if (result === "missing" || result === "locked") {
    return res.status(400).json({
      error: "That code is no longer valid. Send a new one and try again.",
    });
  }
  if (result === "expired") {
    return res
      .status(410)
      .json({ error: "That code expired. Send a new one and try again." });
  }
  if (result === "mismatch") {
    return res.status(400).json({
      error: "That code doesn't match. Check the six digits and try again.",
    });
  }

  const sql = await getSql();
  const now = Date.now();
  const existing = await sql.query(
    "SELECT id, name, email, email_verified_at, is_anonymous, role, created_at FROM users WHERE email = $1",
    [email],
  );
  let userId: string;
  if (existing.length > 0) {
    const row = toDbUser(existing[0] as Record<string, unknown>);
    userId = row.id;
    await sql.query(
      "UPDATE users SET email_verified_at = $1, is_anonymous = FALSE WHERE id = $2",
      [now, userId],
    );
  } else {
    // A guest who verifies an email keeps their history: the anonymous
    // account is upgraded in place instead of starting over.
    const guest = await getSessionUser(req);
    if (guest && guest.isAnonymous) {
      userId = guest.id;
      await sql.query(
        "UPDATE users SET email = $1, email_verified_at = $2, is_anonymous = FALSE WHERE id = $3",
        [email, now, userId],
      );
    } else {
      userId = newId();
      await sql.query(
        `INSERT INTO users (id, name, email, email_verified_at, is_anonymous, role, created_at)
         VALUES ($1, NULL, $2, $3, FALSE, 'user', $4)`,
        [userId, email, now, now],
      );
    }
  }
  const rows = await sql.query(
    "SELECT id, name, email, email_verified_at, is_anonymous, role, created_at FROM users WHERE id = $1",
    [userId],
  );
  const user = toDbUser(rows[0] as Record<string, unknown>);
  const token = await createSession(user.id);
  setSessionCookie(res, token);
  return res.status(200).json({ user: toUserJson(user) });
}
