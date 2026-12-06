import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getSessionUser } from "../_lib/auth.js";
import { searchRepos } from "../_lib/github.js";
import {
  markTopicError,
  planSearches,
  recordStarSnapshots,
  saveDiscoveredRepos,
} from "../_lib/store.js";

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

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

/**
 * Pull the next batch of projects into the catalog. The searches come from
 * the user's own topics, the topics of what they rated highly, and a broad
 * pool, so the feed keeps going even when no topics have been followed.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }
  const userId = await viewerId(req);
  if (!userId)
    return res.status(401).json({ error: "Sign in to load your feed." });

  const body = (req.body ?? {}) as { count?: number };
  const { specs } = await planSearches(userId, body.count ?? 2);

  let added = 0;
  let fetched = 0;
  const errors: { topic: string; message: string }[] = [];

  for (const spec of specs) {
    try {
      const repos = await searchRepos(spec);
      fetched += repos.length;
      const saved = await saveDiscoveredRepos(userId, spec.topic, repos);
      added += saved.added;
      // Star counts are recorded whenever we observe them, so growth over
      // time can be diffed later.
      await recordStarSnapshots(
        repos.map((repo) => ({ repoId: repo.repoId, stars: repo.stars })),
      );
    } catch (error) {
      const message = errorMessage(error);
      errors.push({ topic: spec.topic, message });
      try {
        await markTopicError(userId, spec.topic, message);
      } catch {
        // Recording the failure is best effort.
      }
    }
  }

  return res.status(200).json({ added, fetched, errors });
}
