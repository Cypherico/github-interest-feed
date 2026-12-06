import type { VercelRequest, VercelResponse } from "@vercel/node";

import { getSessionUser } from "../_lib/auth.js";
import { findRepo, q } from "../_lib/store.js";

/** The README for one project, fetched only by cards near the viewport. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const user = await getSessionUser(req);
    if (!user)
      return res.status(401).json({ error: "Sign in to load your feed." });

    const repoId = Number(req.query.repoId);
    if (!Number.isFinite(repoId) || repoId <= 0) {
      return res.status(400).json({ error: "Missing repoId." });
    }
    const repo = await findRepo(repoId);
    if (!repo) return res.status(404).json({ error: "Project not found." });

    const records = await q(
      `SELECT readme FROM repo_readmes WHERE repo_id = $1 LIMIT 1`,
      [repoId],
    );
    const readme =
      records.length > 0
        ? ((records[0] as { readme: string | null }).readme ?? null)
        : null;
    return res.status(200).json({
      readme,
      readmeLoaded: repo.readmeFetchedAt !== undefined,
      images: repo.images ?? [],
    });
  } catch (error) {
    return res.status(500).json({
      error:
        error instanceof Error ? error.message : "Could not load the README.",
    });
  }
}
