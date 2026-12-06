import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getSessionUser } from "../_lib/auth.js";
import {
  githubHeaders,
  mapItem,
  rateLimitMessage,
  type DiscoveredRepo,
  type GitHubSearchItem,
} from "../_lib/github.js";
import {
  applyStarImport,
  recordStarSnapshots,
  saveDiscoveredRepos,
} from "../_lib/store.js";

/** Star imports are chunked so no single request runs past its limits. */
const SAVE_CHUNK = 100;
const SNAPSHOT_CHUNK = 50;

async function viewerId(req: VercelRequest): Promise<string | null> {
  try {
    const v: unknown = await getSessionUser(req);
    if (!v || typeof v !== "object") return null;
    const record = v as { user?: { _id?: string }; _id?: string };
    return record.user?._id ?? record._id ?? null;
  } catch {
    return null;
  }
}

/**
 * Import a user's public GitHub stars as an instant taste profile: every
 * starred project becomes an implicit 4/5 rating the feed learns from right
 * away, instead of asking for ten manual ratings first.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }
  const userId = await viewerId(req);
  if (!userId)
    return res.status(401).json({ error: "Sign in to import stars." });

  const body = (req.body ?? {}) as { username?: string };
  const clean = (body.username ?? "").trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9-]{1,39}$/.test(clean)) {
    return res
      .status(400)
      .json({ error: "That does not look like a GitHub username." });
  }

  // Stars are public: no OAuth needed. Up to 500, a hundred per page.
  const repos: DiscoveredRepo[] = [];
  for (let page = 1; page <= 5; page += 1) {
    const response = await fetch(
      `https://api.github.com/users/${clean}/starred?per_page=100&page=${page}`,
      { headers: githubHeaders() },
    );
    if (response.status === 404) {
      return res
        .status(404)
        .json({ error: `GitHub has no user called "${clean}".` });
    }
    if (response.status === 403 || response.status === 429) {
      return res.status(429).json({ error: rateLimitMessage(response) });
    }
    if (!response.ok) {
      return res
        .status(502)
        .json({ error: `GitHub responded with ${response.status}.` });
    }
    const items = (await response.json()) as unknown[];
    if (!Array.isArray(items) || items.length === 0) break;
    repos.push(...(items as GitHubSearchItem[]).map(mapItem));
    if (items.length < 100) break;
  }

  if (repos.length === 0) {
    return res.status(200).json({ imported: 0, total: 0, skipped: 0 });
  }

  // Everything is chunked and awaited before the next chunk starts, so a
  // 500-star import never pushes one request past its limits and the counts
  // below are only reported once everything has landed.
  for (let start = 0; start < repos.length; start += SAVE_CHUNK) {
    const chunk = repos.slice(start, start + SAVE_CHUNK);
    await saveDiscoveredRepos(userId, "github-stars", chunk);
    for (let s = 0; s < chunk.length; s += SNAPSHOT_CHUNK) {
      await recordStarSnapshots(
        chunk.slice(s, s + SNAPSHOT_CHUNK).map((repo) => ({
          repoId: repo.repoId,
          stars: repo.stars,
        })),
      );
    }
  }
  let imported = 0;
  let skipped = 0;
  for (let start = 0; start < repos.length; start += SAVE_CHUNK) {
    const result = await applyStarImport(
      userId,
      repos.slice(start, start + SAVE_CHUNK).map((repo) => repo.repoId),
    );
    imported += result.imported;
    skipped += result.skipped;
  }
  return res.status(200).json({ imported, total: repos.length, skipped });
}
