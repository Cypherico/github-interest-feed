import type { VercelRequest, VercelResponse } from "@vercel/node";

import { getSessionUser } from "../_lib/auth.js";
import { rowToRating, rowToTopic } from "../_lib/models.js";
import { allRepos, q } from "../_lib/store.js";

/** Everything the dashboard shows at a glance. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const user = await getSessionUser(req);
    if (!user)
      return res.status(401).json({ error: "Sign in to open your dashboard." });

    const topicRows = await q(
      `SELECT * FROM topics WHERE user_id = $1 ORDER BY created_at ASC`,
      [user.id],
    );
    const topics = topicRows.map((r) =>
      rowToTopic(r as Record<string, unknown>),
    );
    const ratingRows = await q(`SELECT * FROM ratings WHERE user_id = $1`, [
      user.id,
    ]);
    const rows = ratingRows.map((r) =>
      rowToRating(r as Record<string, unknown>),
    );
    const repos = await allRepos();

    const rated = rows.filter(
      (row) => typeof row.value === "number" && row.implicit !== true,
    );
    const averageInterest =
      rated.length > 0
        ? rated.reduce((sum, row) => sum + (row.value ?? 0), 0) / rated.length
        : null;

    const counts: Record<string, number> = {};
    for (const topic of topics) counts[topic.slug] = 0;
    for (const repo of repos) {
      for (const slug of repo.discoveredVia) {
        if (slug in counts) counts[slug] += 1;
      }
    }

    const touched = new Set(rows.map((row) => row.repoId));

    return res.status(200).json({
      catalogSize: repos.length,
      unseen: repos.filter((repo) => !touched.has(repo.repoId)).length,
      rated: rated.length,
      saved: rows.filter((row) => row.saved === true).length,
      hidden: rows.filter((row) => row.hidden === true).length,
      averageInterest,
      counts,
    });
  } catch (error) {
    return res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : "Could not load the dashboard.",
    });
  }
}
