import type { VercelRequest, VercelResponse } from "@vercel/node";

import { getSessionUser } from "../_lib/auth.js";
import { toProject } from "../_lib/models.js";
import { countBy, facets } from "../_lib/ranking.js";
import { allRepos, interactionsForUser } from "../_lib/store.js";

/**
 * The catalog: every project fetched so far, hidden ones aside, so old
 * discoveries stay browsable and searchable.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const user = await getSessionUser(req);
    if (!user)
      return res.status(401).json({ error: "Sign in to open the catalog." });

    const interactions = await interactionsForUser(user.id);
    const repos = (await allRepos()).filter(
      (repo) => interactions.get(repo.repoId)?.hidden !== true,
    );

    const languageCounts = new Map<string, number>();
    const topicCounts = new Map<string, number>();
    for (const repo of repos) {
      if (repo.language) countBy([repo.language], languageCounts);
      countBy(repo.topics, topicCounts);
    }

    return res.status(200).json({
      items: repos.map((repo) =>
        toProject(repo, interactions.get(repo.repoId) ?? null),
      ),
      total: repos.length,
      rated: repos.filter(
        (repo) => typeof interactions.get(repo.repoId)?.value === "number",
      ).length,
      languages: facets(languageCounts, 8),
      topics: facets(topicCounts, 14),
    });
  } catch (error) {
    return res.status(500).json({
      error:
        error instanceof Error ? error.message : "Could not load the catalog.",
    });
  }
}
