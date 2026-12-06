import { randomUUID } from "node:crypto";

import { getSql } from "./db.js";

/**
 * Parameterized query helper ($1, $2, ... placeholders). Schema bootstrap
 * happens inside getSql(), so every query runs against ready tables.
 */
export async function q<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const sql = await getSql();
  return (await sql.query(text, params)) as T[];
}
import {
  ACTIVE_STARS,
  CANDIDATE_POOL,
  DAY_MS,
  GROWTH_WINDOW_DAYS,
  HISTORY_RETENTION_DAYS,
  PRUNE_BATCH,
  RECENT_SEARCHES,
  STAR_BANDS,
  countBy,
  DEFAULT_TOPICS,
  facets,
  normalizeTopic,
  seededOffset,
} from "./ranking.js";
import type { DiscoveredRepo, RatingRow, RepoRow } from "./models.js";
import {
  dayDiff,
  dayString,
  rowToFeedState,
  rowToRating,
  rowToRepo,
  rowToTopic,
  toJsonList,
} from "./models.js";

const now = () => Date.now();

export async function interactionsForUser(
  userId: string,
): Promise<Map<number, RatingRow>> {
  const rows = await q(`SELECT * FROM ratings WHERE user_id = $1`, [userId]);
  return new Map(
    rows.map((r) => {
      const row = rowToRating(r as Record<string, unknown>);
      return [row.repoId, row] as const;
    }),
  );
}

export async function findRepo(repoId: number): Promise<RepoRow | null> {
  const rows = await q(`SELECT * FROM repos WHERE repo_id = $1 LIMIT 1`, [
    repoId,
  ]);
  if (rows.length === 0) return null;
  return rowToRepo(rows[0] as Record<string, unknown>);
}

/** One scan feeds every card — no per-id lookups. */
export async function allRepos(): Promise<RepoRow[]> {
  const rows = await q(`SELECT * FROM repos`, []);
  return rows.map((r) => rowToRepo(r as Record<string, unknown>));
}

export interface InteractionPatch {
  value?: number | null;
  implicit?: boolean | null;
  saved?: boolean | null;
  hidden?: boolean | null;
  seenAt?: number;
}

export async function upsertInteraction(
  userId: string,
  repoId: number,
  patch: InteractionPatch,
): Promise<void> {
  const timestamp = now();
  const existing = await q(
    `SELECT * FROM ratings WHERE user_id = $1 AND repo_id = $2 LIMIT 1`,
    [userId, repoId],
  );
  if (existing.length > 0) {
    const row = rowToRating(existing[0] as Record<string, unknown>);
    const value = patch.value !== undefined ? patch.value : (row.value ?? null);
    const implicit =
      patch.implicit !== undefined ? patch.implicit : (row.implicit ?? null);
    const saved = patch.saved !== undefined ? patch.saved : (row.saved ?? null);
    const hidden =
      patch.hidden !== undefined ? patch.hidden : (row.hidden ?? null);
    await q(
      `UPDATE ratings SET value = $1, implicit = $2,
      saved = $3, hidden = $4, updated_at = $5
      WHERE user_id = $6 AND repo_id = $7`,
      [value, implicit, saved, hidden, timestamp, userId, repoId],
    );
    return;
  }
  await q(
    `INSERT INTO ratings
    (user_id, repo_id, value, implicit, saved, hidden, seen_at, created_at, updated_at)
    VALUES ($1, $2, $3, $4,
      $5, $6, $7,
      $8, $9)`,
    [
      userId,
      repoId,
      patch.value ?? null,
      patch.implicit ?? null,
      patch.saved ?? null,
      patch.hidden ?? null,
      patch.seenAt ?? timestamp,
      timestamp,
      timestamp,
    ],
  );
}

export async function saveDiscoveredRepos(
  userId: string,
  topicSlug: string,
  repos: DiscoveredRepo[],
): Promise<{ added: number; refreshed: number }> {
  const timestamp = now();
  let added = 0;
  for (const repo of repos) {
    const existing = await q(
      `SELECT repo_id, discovered_via FROM repos WHERE repo_id = $1 LIMIT 1`,
      [repo.repoId],
    );
    if (existing.length > 0) {
      const prev = rowToRepo(existing[0] as Record<string, unknown>);
      const merged = prev.discoveredVia.includes(topicSlug)
        ? prev.discoveredVia
        : [...prev.discoveredVia, topicSlug];
      await q(
        `UPDATE repos SET
        full_name = $1, owner_name = $2, name = $3,
        description = $4, url = $5,
        homepage = $6, stars = $7,
        forks = $8, open_issues = $9,
        language = $10, topics = $11,
        license = $12,
        pushed_at = $13, archived = $14,
        discovered_via = $15, updated_at = $16
        WHERE repo_id = $17`,
        [
          repo.fullName,
          repo.owner,
          repo.name,
          repo.description ?? null,
          repo.url,
          repo.homepage ?? null,
          repo.stars,
          repo.forks,
          repo.openIssues,
          repo.language ?? null,
          toJsonList(repo.topics),
          repo.license ?? null,
          repo.pushedAt ?? null,
          repo.archived,
          toJsonList(merged),
          timestamp,
          repo.repoId,
        ],
      );
    } else {
      added += 1;
      await q(
        `INSERT INTO repos
        (repo_id, full_name, owner_name, name, description, url, homepage, stars,
         forks, open_issues, language, topics, license, pushed_at, archived,
         discovered_via, first_seen_at, updated_at, images)
        VALUES ($1, $2, $3, $4,
          $5, $6, $7,
          $8, $9, $10,
          $11, $12,
          $13, $14, $15,
          $16, $17, $18, $19)`,
        [
          repo.repoId,
          repo.fullName,
          repo.owner,
          repo.name,
          repo.description ?? null,
          repo.url,
          repo.homepage ?? null,
          repo.stars,
          repo.forks,
          repo.openIssues,
          repo.language ?? null,
          toJsonList(repo.topics),
          repo.license ?? null,
          repo.pushedAt ?? null,
          repo.archived,
          toJsonList([topicSlug]),
          timestamp,
          timestamp,
          toJsonList([]),
        ],
      );
    }
  }
  const topic = await q(
    `SELECT id FROM topics WHERE user_id = $1 AND slug = $2 LIMIT 1`,
    [userId, topicSlug],
  );
  if (topic.length > 0) {
    await q(
      `UPDATE topics SET last_synced_at = $1, last_sync_error = NULL WHERE id = $2`,
      [timestamp, topic[0].id],
    );
  }
  return { added, refreshed: repos.length };
}

export async function markTopicError(
  userId: string,
  topicSlug: string,
  message: string,
): Promise<void> {
  const topic = await q(
    `SELECT id FROM topics WHERE user_id = $1 AND slug = $2 LIMIT 1`,
    [userId, topicSlug],
  );
  if (topic.length > 0) {
    await q(`UPDATE topics SET last_sync_error = $1 WHERE id = $2`, [
      message,
      topic[0].id,
    ]);
  }
}

/**
 * Record today's star counts and diff them against a true seven-day window.
 * Growth without history is simply absent — no guesses.
 */
export async function recordStarSnapshots(
  entries: { repoId: number; stars: number }[],
): Promise<{ processed: number }> {
  const timestamp = now();
  const today = dayString(timestamp);
  const anchorDay = dayString(timestamp - GROWTH_WINDOW_DAYS * DAY_MS);
  let processed = 0;
  for (const entry of entries.slice(0, 100)) {
    processed += 1;
    const existing = await q(
      `SELECT repo_id, day, stars FROM star_history WHERE repo_id = $1 AND day = $2 LIMIT 1`,
      [entry.repoId, today],
    );
    if (existing.length > 0) {
      if ((existing[0] as { stars: number }).stars !== entry.stars) {
        await q(
          `UPDATE star_history SET stars = $1 WHERE repo_id = $2 AND day = $3`,
          [entry.stars, entry.repoId, today],
        );
      }
    } else {
      await q(
        `INSERT INTO star_history (repo_id, day, stars) VALUES ($1, $2, $3)`,
        [entry.repoId, today, entry.stars],
      );
    }

    // The closest snapshot at or before the seven-day mark.
    const past = await q(
      `SELECT day, stars FROM star_history WHERE repo_id = $1 AND day <= $2 ORDER BY day DESC LIMIT 1`,
      [entry.repoId, anchorDay],
    );
    if (past.length === 0) continue;
    const pastRow = past[0] as { day: string; stars: number };
    const span = dayDiff(pastRow.day, today);
    if (span < 1) continue;
    // Normalise to a 7-day rate however sparse the history is.
    const growth = Math.round(
      ((entry.stars - Number(pastRow.stars)) * GROWTH_WINDOW_DAYS) / span,
    );
    const earlier = await q(
      `SELECT day, stars FROM star_history WHERE repo_id = $1 AND day < $2 ORDER BY day DESC LIMIT 1`,
      [entry.repoId, pastRow.day],
    );
    let accel: number | null = null;
    if (earlier.length > 0) {
      const earlierRow = earlier[0] as { day: string; stars: number };
      const previousSpan = dayDiff(earlierRow.day, pastRow.day);
      if (previousSpan >= 1) {
        const previousGrowth = Math.round(
          ((Number(pastRow.stars) - Number(earlierRow.stars)) *
            GROWTH_WINDOW_DAYS) /
            previousSpan,
        );
        accel = growth - previousGrowth;
      }
    }
    await q(
      `UPDATE repos SET star_growth_7d = $1, star_accel = $2 WHERE repo_id = $3`,
      [growth, accel, entry.repoId],
    );
  }
  return { processed };
}

/** Fastest movers and newest arrivals first — where growth is most likely. */
export async function reposToRefresh(
  limit: number,
): Promise<{ repoId: number; fullName: string }[]> {
  const repos = await allRepos();
  const movers = [...repos]
    .sort((a, b) => b.stars - a.stars)
    .slice(0, Math.ceil(limit / 2));
  const fresh = [...repos]
    .sort((a, b) => b.firstSeenAt - a.firstSeenAt)
    .slice(0, Math.floor(limit / 2));
  const seen = new Set<number>();
  const out: { repoId: number; fullName: string }[] = [];
  for (const repo of [...movers, ...fresh]) {
    if (seen.has(repo.repoId)) continue;
    seen.add(repo.repoId);
    out.push({ repoId: repo.repoId, fullName: repo.fullName });
  }
  return out;
}

/** Backfill a taste profile: starred projects become implicit 4/5 ratings. */
export async function applyStarImport(
  userId: string,
  repoIds: number[],
): Promise<{ imported: number; skipped: number }> {
  const timestamp = now();
  let imported = 0;
  let skipped = 0;
  for (const repoId of [...new Set(repoIds)].slice(0, 100)) {
    const existing = await q(
      `SELECT user_id FROM ratings WHERE user_id = $1 AND repo_id = $2 LIMIT 1`,
      [userId, repoId],
    );
    if (existing.length > 0) {
      // Explicit beats imported: never overwrite what the user did.
      skipped += 1;
      continue;
    }
    await q(
      `INSERT INTO ratings
      (user_id, repo_id, value, implicit, seen_at, created_at, updated_at)
      VALUES ($1, $2, 4, TRUE, $3, $4, $5)`,
      [userId, repoId, timestamp, timestamp, timestamp],
    );
    imported += 1;
  }
  return { imported, skipped };
}

/** Repositories still missing their README, limited to what was asked for. */
export async function projectsToEnrich(
  repoIds: number[],
): Promise<{ repoId: number; fullName: string }[]> {
  const unique = [...new Set(repoIds)].slice(0, 8);
  const out: { repoId: number; fullName: string }[] = [];
  for (const repoId of unique) {
    const repo = await findRepo(repoId);
    if (repo && repo.readmeFetchedAt === undefined) {
      out.push({ repoId: repo.repoId, fullName: repo.fullName });
    }
  }
  return out;
}

export async function saveEnrichment(
  entries: { repoId: number; readme: string | null; images: string[] }[],
): Promise<number> {
  const timestamp = now();
  for (const entry of entries) {
    const repo = await findRepo(entry.repoId);
    if (!repo) continue;
    await q(
      `UPDATE repos SET images = $1,
      readme_fetched_at = $2, updated_at = $3
      WHERE repo_id = $4`,
      [toJsonList(entry.images), timestamp, timestamp, entry.repoId],
    );
    const text = entry.readme ? entry.readme.slice(0, 12_000) : null;
    const record = await q(
      `SELECT repo_id FROM repo_readmes WHERE repo_id = $1 LIMIT 1`,
      [entry.repoId],
    );
    if (record.length > 0) {
      await q(`UPDATE repo_readmes SET readme = $1 WHERE repo_id = $2`, [
        text,
        entry.repoId,
      ]);
    } else {
      await q(`INSERT INTO repo_readmes (repo_id, readme) VALUES ($1, $2)`, [
        entry.repoId,
        text,
      ]);
    }
  }
  return entries.length;
}

export interface SearchSpec {
  topic: string;
  sort: "stars" | "updated";
  page: number;
  /** GitHub `stars:` qualifier chosen by the planner. */
  stars: string;
}

/**
 * Decide what to search next: the user's own topics first, then the topics of
 * projects they rated highly, then a broad pool so discovery never stalls.
 */
export async function planSearches(
  userId: string,
  count: number,
): Promise<{ specs: SearchSpec[] }> {
  const topicRows = await q(
    `SELECT * FROM topics WHERE user_id = $1 ORDER BY created_at ASC`,
    [userId],
  );
  const topics = topicRows.map((r) => rowToTopic(r as Record<string, unknown>));
  const ratingRows = await q(`SELECT * FROM ratings WHERE user_id = $1`, [
    userId,
  ]);
  const ratings = ratingRows.map((r) =>
    rowToRating(r as Record<string, unknown>),
  );

  const learned = new Map<string, number>();
  for (const row of ratings) {
    if ((row.value ?? 0) < 4) continue;
    const repo = await findRepo(row.repoId);
    if (!repo) continue;
    countBy(repo.topics, learned);
    if (repo.language) countBy([normalizeTopic(repo.language)], learned);
  }

  const pool = [
    ...new Set([
      ...topics.map((topic) => topic.slug),
      ...facets(learned, 6).map((entry) => entry.name),
      ...DEFAULT_TOPICS,
    ]),
  ].filter(Boolean);

  const stateRows = await q(
    `SELECT * FROM feed_state WHERE user_id = $1 LIMIT 1`,
    [userId],
  );
  const state =
    stateRows.length > 0
      ? rowToFeedState(stateRows[0] as Record<string, unknown>)
      : null;
  const step = state?.step ?? 0;

  const requested = Math.max(1, Math.min(count, 4));
  const start = seededOffset(userId, pool.length);
  const recentList = state?.recent ?? [];
  const recentSet = new Set(recentList);
  const candidates = Array.from({ length: requested * 4 }, (_, offset) => {
    const index = step + offset;
    // Alternate the ordering so the feed is not just the famous few.
    const sort = index % 2 === 0 ? ("stars" as const) : ("updated" as const);
    const topic = pool[(start + index) % pool.length];
    return {
      key: `${topic}|${sort}`,
      offset,
      spec: {
        topic,
        sort,
        // Popularity-sorted searches rotate through star bands so smaller
        // projects are reachable at all.
        stars:
          sort === "updated"
            ? ACTIVE_STARS
            : STAR_BANDS[Math.floor(index / 2) % STAR_BANDS.length],
        page: Math.floor(index / pool.length) + 1,
      },
    };
  });
  const fresh = candidates.filter((entry) => !recentSet.has(entry.key));
  const chosen = [
    ...fresh,
    ...candidates.filter((entry) => recentSet.has(entry.key)),
  ].slice(0, requested);
  const specs = chosen.map((entry) => entry.spec);
  const consumed = Math.max(...chosen.map((entry) => entry.offset)) + 1;
  const chosenKeys = new Set(chosen.map((entry) => entry.key));
  const recent = [
    ...recentList.filter((key) => !chosenKeys.has(key)),
    ...chosen.map((entry) => entry.key),
  ].slice(-24);

  const timestamp = now();
  if (state) {
    await q(
      `UPDATE feed_state SET step = $1,
      recent = $2, updated_at = $3
      WHERE user_id = $4`,
      [step + consumed, toJsonList(recent), timestamp, userId],
    );
  } else {
    await q(
      `INSERT INTO feed_state (user_id, step, recent, updated_at)
      VALUES ($1, $2, $3, $4)`,
      [userId, consumed, toJsonList(recent), timestamp],
    );
  }
  return { specs };
}

/** Star history only needs a few weeks of runway — prune the rest. */
export async function pruneStarHistory(): Promise<{ deleted: number }> {
  const cutoff = dayString(now() - HISTORY_RETENTION_DAYS * 86_400_000);
  const stale = await q(
    `SELECT repo_id, day FROM star_history
    WHERE day < $1 LIMIT $2`,
    [cutoff, PRUNE_BATCH],
  );
  for (const row of stale) {
    const r = row as { repo_id: number | string; day: string };
    await q(`DELETE FROM star_history WHERE repo_id = $1 AND day = $2`, [
      r.repo_id,
      r.day,
    ]);
  }
  return { deleted: stale.length };
}

/** Insert a topic follow for a user; returns the row id. */
export async function insertTopic(
  userId: string,
  slug: string,
): Promise<{ id: string; created: boolean; slug: string }> {
  const existing = await q(
    `SELECT id, slug FROM topics WHERE user_id = $1 AND slug = $2 LIMIT 1`,
    [userId, slug],
  );
  if (existing.length > 0) {
    return {
      id: (existing[0] as { id: string }).id,
      created: false,
      slug,
    };
  }
  const id = randomUUID();
  await q(
    `INSERT INTO topics (id, user_id, slug, created_at)
    VALUES ($1, $2, $3, $4)`,
    [id, userId, slug, now()],
  );
  return { id, created: true, slug };
}

export { RECENT_SEARCHES, CANDIDATE_POOL };
