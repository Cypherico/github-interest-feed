import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createSession, setSessionCookie } from "../_lib/auth.js";
import { getSql, newId, toDbUser, toUserJson } from "../_lib/db.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }
  const sql = await getSql();
  const now = Date.now();
  const rows = await sql.query(
    `INSERT INTO users (id, name, email, email_verified_at, is_anonymous, role, created_at)
     VALUES ($1, NULL, NULL, NULL, TRUE, 'user', $2)
     RETURNING id, name, email, email_verified_at, is_anonymous, role, created_at`,
    [newId(), now],
  );
  const user = toDbUser(rows[0] as Record<string, unknown>);
  const token = await createSession(user.id);
  setSessionCookie(res, token);
  return res.status(200).json({ user: toUserJson(user) });
}
