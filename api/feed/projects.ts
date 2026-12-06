import type { VercelRequest, VercelResponse } from "@vercel/node";

import { getSessionUser } from "../_lib/auth.js";
import { toProject } from "../_lib/models.js";
import { allRepos, interactionsForUser } from "../_lib/store.js";

/** Full card data for the projects the client is holding, freshest first. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const user = await getSessionUser(req);
    if (!user)
      return res.status(401).json({ error: "Sign in to load your feed." });

    // The client holds a rolling window of cards; this matches its cap.
    const unique = [
      ...new Set(
        String(req.query.ids ?? "")
          .split(",")
          .map((v) => Number(v))
          .filter((v) => Number.isFinite(v) && v > 0),
      ),
    ].slice(0, 160);

    const interactions = await interactionsForUser(user.id);
    // One scan feeds every card — no per-id lookups.
    const byId = new Map((await allRepos()).map((repo) => [repo.repoId, repo]));
    const items = unique.flatMap((repoId) => {
      const repo = byId.get(repoId);
      return repo ? [toProject(repo, interactions.get(repoId) ?? null)] : [];
    });

    return res.status(200).json({ items });
  } catch (error) {
    return res.status(500).json({
      error:
        error instanceof Error ? error.message : "Could not load projects.",
    });
  }
}
