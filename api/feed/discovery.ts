import type { VercelRequest, VercelResponse } from "@vercel/node";

import { getSessionUser } from "../_lib/auth.js";
import { rowToRating } from "../_lib/models.js";
import {
  CANDIDATE_POOL,
  EXPLORE_SLOTS,
  FEED_WINDOW,
  buildSignals,
  facetsOf,
  interleave,
  scoreProject,
  selectWindow,
  unexploredness,
} from "../_lib/ranking.js";
import type { Scored } from "../_lib/ranking.js";
import { allRepos, q } from "../_lib/store.js";

/**
 * The next window of the feed: projects the user has never been shown, ranked
 * by a mix of popularity, freshness and what they have rated highly before.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const user = await getSessionUser(req);
    if (!user)
      return res.status(401).json({ error: "Sign in to load your feed." });

    const exclude = String(req.query.exclude ?? "")
      .split(",")
      .map((v) => Number(v))
      .filter((v) => Number.isFinite(v) && v > 0);
    const limitRaw = Number(req.query.limit);
    const limit = Number.isFinite(limitRaw)
      ? Math.max(1, Math.min(limitRaw, FEED_WINDOW))
      : FEED_WINDOW;

    const ratingRows = await q(`SELECT * FROM ratings WHERE user_id = $1`, [
      user.id,
    ]);
    const rows = ratingRows.map((r) =>
      rowToRating(r as Record<string, unknown>),
    );
    const touched = new Set(rows.map((row) => row.repoId));
    const repos = await allRepos();
    const byId = new Map(repos.map((repo) => [repo.repoId, repo]));

    const signals = buildSignals(rows, byId, Date.now());

    const excluded = new Set(exclude);
    const candidates = repos.filter(
      (repo) => !touched.has(repo.repoId) && !excluded.has(repo.repoId),
    );

    const scored: Scored[] = candidates.map((repo) => ({
      repo,
      score: scoreProject(repo, signals),
      explore: unexploredness(repo, signals),
      facets: facetsOf(repo),
    }));

    const pool = scored
      .sort((a, b) => b.score - a.score || a.repo.repoId - b.repo.repoId)
      .slice(0, CANDIDATE_POOL);

    // A slice of every window is chosen for exploration rather than for
    // score. The slice cools as impressions accumulate.
    const exploreCool = Math.max(0.5, 1 - signals.totalImpressions / 300);
    const exploreSlots = Math.min(
      EXPLORE_SLOTS,
      Math.max(1, Math.floor((limit / 3) * exploreCool)),
    );
    const explorers = selectWindow(
      pool
        .filter((entry) => entry.explore >= 1)
        .sort((a, b) => b.explore - a.explore || b.score - a.score)
        .slice(0, exploreSlots * 4),
      exploreSlots,
    );
    const exploreIds = new Set(explorers.map((entry) => entry.repo.repoId));
    const ranked = selectWindow(
      pool.filter((entry) => !exploreIds.has(entry.repo.repoId)),
      limit - explorers.length,
    );
    const window = interleave(explorers, ranked, limit);

    return res.status(200).json({
      repoIds: window.map((entry) => entry.repo.repoId),
      remaining: Math.max(0, candidates.length - window.length),
      catalogSize: repos.length,
      rated: rows.filter(
        (row) => typeof row.value === "number" && row.implicit !== true,
      ).length,
    });
  } catch (error) {
    return res.status(500).json({
      error:
        error instanceof Error ? error.message : "Could not load the feed.",
    });
  }
}
