import type { VercelRequest, VercelResponse } from "@vercel/node";

import { getSessionUser } from "./_lib/auth.js";
import { q } from "./_lib/store.js";

/** Mark the projects that have scrolled past, so the feed keeps moving. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const user = await getSessionUser(req);
    // Best effort: an unsigned viewer simply has nothing recorded.
    if (!user) return res.status(200).json({ seen: 0 });

    const body = (req.body ?? {}) as { repoIds?: unknown };
    const unique = Array.isArray(body.repoIds)
      ? [
          ...new Set(
            body.repoIds.map(Number).filter((v) => Number.isFinite(v) && v > 0),
          ),
        ].slice(0, 60)
      : [];
    // Only rows that do not exist yet are inserted: an existing row keeps
    // its timestamps, so views never reorder the library.
    let inserted = 0;
    for (const repoId of unique) {
      const existing = await q(
        `SELECT user_id FROM ratings WHERE user_id = $1 AND repo_id = $2 LIMIT 1`,
        [user.id, repoId],
      );
      if (existing.length > 0) continue;
      const timestamp = Date.now();
      await q(
        `INSERT INTO ratings (user_id, repo_id, seen_at, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5)`,
        [user.id, repoId, timestamp, timestamp, timestamp],
      );
      inserted += 1;
    }
    return res.status(200).json({ seen: inserted });
  } catch (error) {
    return res.status(500).json({
      error: error instanceof Error ? error.message : "Could not record views.",
    });
  }
}
