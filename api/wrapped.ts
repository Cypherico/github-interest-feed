import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getSessionUser } from "./_lib/auth.js";
import { allRepos, interactionsForUser } from "./_lib/store.js";

async function viewerId(req: VercelRequest): Promise<string | null> {
  try {
    const user = await getSessionUser(req);
    return user?.id ?? null;
  } catch {
    return null;
  }
}

/** A year in review: the numbers behind someone's taste. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed." });
  }
  const userId = await viewerId(req);
  if (!userId) return res.status(401).json({ error: "Sign in first." });

  const interactions = await interactionsForUser(userId);
  const rows = [...interactions.values()];

  // Imported stars are taste, not deliberate ratings: they get their own
  // line instead of inflating the rating totals.
  const rated = rows.filter(
    (row) => typeof row.value === "number" && row.implicit !== true,
  );
  const imported = rows.filter((row) => row.implicit === true).length;

  // One scan feeds every row — no per-id lookups.
  const byId = new Map((await allRepos()).map((repo) => [repo.repoId, repo]));

  const languageCounts = new Map<string, number>();
  const topicCounts = new Map<string, number>();
  let totalStars = 0;
  for (const row of rated) {
    const repo = byId.get(row.repoId);
    if (!repo) continue;
    totalStars += repo.stars;
    if (repo.language) {
      languageCounts.set(
        repo.language,
        (languageCounts.get(repo.language) ?? 0) + 1,
      );
    }
    if ((row.value ?? 0) >= 4) {
      for (const topic of repo.topics) {
        topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1);
      }
    }
  }

  const topLanguage =
    [...languageCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const topTopics = [...topicCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([topic]) => topic);

  const byAge = [...rated].sort((a, b) => a.createdAt - b.createdAt);
  const first = byAge[0];
  const firstRepo = first ? byId.get(first.repoId) : undefined;
  const topPickRow = [...rated].sort(
    (a, b) => (b.value ?? 0) - (a.value ?? 0) || a.createdAt - b.createdAt,
  )[0];
  const topPickRepo = topPickRow ? byId.get(topPickRow.repoId) : undefined;

  return res.status(200).json({
    totalRated: rated.length,
    saved: rows.filter((row) => row.saved === true).length,
    hidden: rows.filter((row) => row.hidden === true).length,
    imported,
    averageInterest: rated.length
      ? Math.round(
          (rated.reduce((sum, row) => sum + (row.value ?? 0), 0) /
            rated.length) *
            10,
        ) / 10
      : null,
    topLanguage,
    topTopics,
    totalStars,
    firstSighting: firstRepo
      ? {
          fullName: firstRepo.fullName,
          value: first?.value ?? null,
          at: first?.createdAt ?? null,
        }
      : null,
    topPick: topPickRepo
      ? { fullName: topPickRepo.fullName, value: topPickRow?.value ?? null }
      : null,
  });
}
