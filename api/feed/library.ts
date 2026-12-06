import type { VercelRequest, VercelResponse } from "@vercel/node";

import { getSessionUser } from "../_lib/auth.js";
import { rowToRating, toProject } from "../_lib/models.js";
import { allRepos, q } from "../_lib/store.js";

/** Saved, rated and hidden projects — the user's own library. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const user = await getSessionUser(req);
    if (!user)
      return res.status(401).json({ error: "Sign in to open your library." });

    const kind = String(req.query.kind ?? "");
    if (kind !== "saved" && kind !== "rated" && kind !== "hidden") {
      return res
        .status(400)
        .json({ error: "kind must be saved, rated or hidden." });
    }

    const ratingRows = await q(`SELECT * FROM ratings WHERE user_id = $1`, [
      user.id,
    ]);
    const rows = ratingRows.map((r) =>
      rowToRating(r as Record<string, unknown>),
    );
    const selected = rows
      .filter((row) =>
        kind === "saved"
          ? row.saved === true
          : kind === "hidden"
            ? row.hidden === true
            : typeof row.value === "number",
      )
      .sort((a, b) => b.updatedAt - a.updatedAt);

    // One scan feeds every row — no per-id lookups.
    const repos = new Map(
      (await allRepos()).map((repo) => [repo.repoId, repo]),
    );
    const items = selected.flatMap((row) => {
      const repo = repos.get(row.repoId);
      return repo ? [toProject(repo, row)] : [];
    });

    return res.status(200).json({ items, total: selected.length });
  } catch (error) {
    return res.status(500).json({
      error:
        error instanceof Error ? error.message : "Could not load the library.",
    });
  }
}
