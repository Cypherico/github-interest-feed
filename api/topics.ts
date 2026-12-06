import type { VercelRequest, VercelResponse } from "@vercel/node";

import { getSessionUser } from "./_lib/auth.js";
import { searchRepos } from "./_lib/github.js";
import { rowToTopic } from "./_lib/models.js";
import { normalizeTopic } from "./_lib/ranking.js";
import { q } from "./_lib/store.js";
import {
  insertTopic,
  markTopicError,
  recordStarSnapshots,
  saveDiscoveredRepos,
} from "./_lib/store.js";

/** Topics: optional discovery steering. GET lists, POST follows (+fetches). */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const user = await getSessionUser(req);
    if (!user)
      return res.status(401).json({ error: "Sign in to follow topics." });

    if (req.method === "GET") {
      const rows = await q(
        `SELECT * FROM topics WHERE user_id = $1 ORDER BY created_at ASC`,
        [user.id],
      );
      return res.status(200).json(
        rows.map((r) => {
          const topic = rowToTopic(r as Record<string, unknown>);
          return {
            _id: topic.id,
            slug: topic.slug,
            createdAt: topic.createdAt,
            lastSyncedAt: topic.lastSyncedAt ?? null,
            lastSyncError: topic.lastSyncError ?? null,
          };
        }),
      );
    }

    if (req.method === "POST") {
      const body = (req.body ?? {}) as { topic?: unknown };
      const slug = normalizeTopic(String(body.topic ?? ""));
      if (!slug) {
        return res
          .status(400)
          .json({ error: 'Enter a topic like "rust" or "devtools".' });
      }
      const { created } = await insertTopic(user.id, slug);
      // A followed topic is fetched right away, so it shows up immediately.
      // Failures are recorded on the topic, not thrown.
      try {
        const repos = await searchRepos({
          topic: slug,
          sort: "stars",
          page: 1,
          stars: "",
        });
        await saveDiscoveredRepos(user.id, slug, repos);
        await recordStarSnapshots(
          repos.map((repo) => ({ repoId: repo.repoId, stars: repo.stars })),
        );
        return res.status(200).json({ slug, created, error: null });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        try {
          await markTopicError(user.id, slug, message);
        } catch {
          // Recording the failure is best effort.
        }
        return res.status(200).json({ slug, created, error: message });
      }
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    return res.status(500).json({
      error: error instanceof Error ? error.message : "Could not load topics.",
    });
  }
}
