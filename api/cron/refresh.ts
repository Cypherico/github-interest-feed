import type { VercelRequest, VercelResponse } from "@vercel/node";
import { githubHeaders, rateLimitResetAt } from "../_lib/github.js";
import { recordStarSnapshots, reposToRefresh } from "../_lib/store.js";

/** How many repos one snapshot refresh pass chases at once. */
const SNAPSHOT_TARGETS = 40;
/** Concurrent fetches per snapshot batch. */
const SNAPSHOT_CONCURRENCY = 8;

interface SnapshotTarget {
  repoId: number;
  fullName: string;
}

async function fetchStarCount(target: SnapshotTarget): Promise<{
  target: SnapshotTarget;
  entry: { repoId: number; stars: number } | null;
  retryAt: number | null;
}> {
  try {
    const response = await fetch(
      `https://api.github.com/repos/${target.fullName}`,
      {
        headers: githubHeaders(),
      },
    );
    if (response.status === 403 || response.status === 429) {
      return { target, entry: null, retryAt: rateLimitResetAt(response) };
    }
    if (!response.ok) return { target, entry: null, retryAt: null };
    const payload = (await response.json()) as { stargazers_count?: number };
    if (typeof payload.stargazers_count !== "number") {
      return { target, entry: null, retryAt: null };
    }
    return {
      target,
      entry: { repoId: target.repoId, stars: payload.stargazers_count },
      retryAt: null,
    };
  } catch {
    // Best effort: tomorrow's run catches up.
    return { target, entry: null, retryAt: null };
  }
}

function cronAllowed(req: VercelRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    return req.headers.authorization === `Bearer ${secret}`;
  }
  // Vercel Cron sends this header; without a configured secret it is the
  // only signal that the call came from the scheduler.
  return req.headers["x-vercel-cron"] === "1";
}

/**
 * Daily heartbeat for star velocity: refresh live star counts for the
 * catalog's fastest movers and newest arrivals so growth can be diffed even
 * when nobody is browsing.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed." });
  }
  if (!cronAllowed(req)) {
    return res.status(401).json({ error: "Cron only." });
  }

  const targets = await reposToRefresh(SNAPSHOT_TARGETS);
  const entries: { repoId: number; stars: number }[] = [];
  let deferred = 0;

  for (let start = 0; start < targets.length; start += SNAPSHOT_CONCURRENCY) {
    const batch = targets.slice(start, start + SNAPSHOT_CONCURRENCY);
    const results = await Promise.all(batch.map(fetchStarCount));
    let rateLimited = false;
    for (const result of results) {
      if (result.entry) {
        entries.push(result.entry);
        continue;
      }
      if (result.retryAt !== null) rateLimited = true;
    }
    if (rateLimited) {
      // Nothing later in the list can be fetched either; defer it all.
      deferred = targets.length - start - batch.length;
      break;
    }
  }

  if (entries.length > 0) {
    await recordStarSnapshots(entries);
  }
  return res.status(200).json({ refreshed: entries.length, deferred });
}
