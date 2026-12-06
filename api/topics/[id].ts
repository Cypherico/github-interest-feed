import type { VercelRequest, VercelResponse } from "@vercel/node";

import { getSessionUser } from "../_lib/auth.js";
import { q } from "../_lib/store.js";

/** Stop following a topic. Only the owner's own row can be removed. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "DELETE") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const user = await getSessionUser(req);
    if (!user)
      return res.status(401).json({ error: "Sign in to edit topics." });

    const body = (req.body ?? {}) as { topicId?: unknown };
    const id = String(req.query.id ?? body.topicId ?? "");
    if (!id) return res.status(400).json({ error: "Missing topic id." });

    const rows = await q(
      `SELECT id, user_id, slug FROM topics WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (rows.length === 0)
      return res.status(200).json({ slug: null, deleted: false });
    const row = rows[0] as { id: string; user_id: string; slug: string };
    if (row.user_id !== user.id) {
      return res.status(200).json({ slug: null, deleted: false });
    }
    await q(`DELETE FROM topics WHERE id = $1`, [id]);
    return res.status(200).json({ slug: row.slug, deleted: true });
  } catch (error) {
    return res.status(500).json({
      error:
        error instanceof Error ? error.message : "Could not remove the topic.",
    });
  }
}
