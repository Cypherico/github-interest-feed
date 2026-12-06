import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getSql } from "./_lib/db.js";
import { getSessionUser } from "./_lib/auth.js";

async function viewerId(req: VercelRequest): Promise<string | null> {
  try {
    const user = await getSessionUser(req);
    return user?.id ?? null;
  } catch {
    return null;
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const userId = await viewerId(req);
  if (!userId) return res.status(401).json({ error: "Sign in first." });
  const sql = await getSql();

  if (req.method === "GET") {
    const rows = (await sql.query(
      "SELECT is_public, bio FROM profiles WHERE user_id = $1 LIMIT 1",
      [userId],
    )) as unknown as { is_public: boolean | null; bio: string | null }[];
    const profile = rows[0];
    return res.status(200).json({
      isPublic: profile?.is_public === true,
      bio: profile?.bio ?? null,
    });
  }

  if (req.method === "PATCH") {
    const body = (req.body ?? {}) as { isPublic?: boolean; bio?: string };
    if (typeof body.isPublic !== "boolean") {
      return res.status(400).json({ error: "isPublic must be true or false." });
    }
    const bio = (body.bio ?? "").trim().slice(0, 200) || null;
    const now = Date.now();
    const existing = (await sql.query(
      "SELECT user_id FROM profiles WHERE user_id = $1 LIMIT 1",
      [userId],
    )) as unknown as { user_id: string }[];
    if (existing.length > 0) {
      await sql.query(
        "UPDATE profiles SET is_public = $1, bio = $2, updated_at = $3 WHERE user_id = $4",
        [body.isPublic, bio, now, userId],
      );
    } else {
      await sql.query(
        "INSERT INTO profiles (user_id, is_public, bio, updated_at) VALUES ($1, $2, $3, $4)",
        [userId, body.isPublic, bio, now],
      );
    }
    return res.status(200).json({ isPublic: body.isPublic });
  }

  res.setHeader("Allow", "GET, PATCH");
  return res.status(405).json({ error: "Method not allowed." });
}
