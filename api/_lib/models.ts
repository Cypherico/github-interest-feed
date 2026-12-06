/**
 * Shared row shapes and JSON contracts. DB columns are snake_case with JSON
 * TEXT columns for string lists; these interfaces are the camelCase working
 * shapes. rowToRepo() maps raw SQL rows and tolerates either casing.
 */

/** A GitHub repo as scraped from the search API (matches the old validator). */
export interface DiscoveredRepo {
  repoId: number;
  fullName: string;
  owner: string;
  name: string;
  description?: string;
  url: string;
  homepage?: string;
  stars: number;
  forks: number;
  openIssues: number;
  language?: string;
  topics: string[];
  license?: string;
  pushedAt?: number;
  archived: boolean;
}

export interface RepoRow extends DiscoveredRepo {
  discoveredVia: string[];
  firstSeenAt: number;
  updatedAt: number;
  readme?: string;
  images: string[];
  readmeFetchedAt?: number;
  starGrowth7d?: number;
  starAccel?: number;
}

export interface RatingRow {
  userId: string;
  repoId: number;
  value?: number | null;
  implicit?: boolean | null;
  saved?: boolean | null;
  hidden?: boolean | null;
  seenAt?: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface TopicRow {
  id: string;
  userId: string;
  slug: string;
  createdAt: number;
  lastSyncedAt?: number | null;
  lastSyncError?: string | null;
}

export interface FeedStateRow {
  userId: string;
  step: number;
  recent: string[];
  updatedAt: number;
}

/** Every project card is rendered from this shape. */
export interface ProjectJson {
  repoId: number;
  fullName: string;
  owner: string;
  name: string;
  description: string | null;
  url: string;
  homepage: string | null;
  stars: number;
  starGrowth7d: number | null;
  forks: number;
  openIssues: number;
  language: string | null;
  license: string | null;
  topics: string[];
  pushedAt: number | null;
  archived: boolean;
  firstSeenAt: number;
  discoveredVia: string[];
  readmeLoaded: boolean;
  images: string[];
  rating: number | null;
  saved: boolean;
  hidden: boolean;
}

export interface UserJson {
  _id: string;
  name: string | null;
  email: string | null;
  isAnonymous: boolean;
}

const num = (v: unknown): number | undefined => {
  if (v === null || v === undefined) return undefined;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : undefined;
};

const str = (v: unknown): string | undefined =>
  typeof v === "string" ? v : undefined;

const bool = (v: unknown): boolean => v === true;

function jsonArray(v: unknown): string[] {
  if (Array.isArray(v))
    return v.filter((x): x is string => typeof x === "string");
  if (typeof v === "string") {
    try {
      const parsed: unknown = JSON.parse(v);
      if (Array.isArray(parsed))
        return parsed.filter((x): x is string => typeof x === "string");
    } catch {
      return [];
    }
  }
  return [];
}

const pick = (raw: Record<string, unknown>, ...keys: string[]): unknown => {
  for (const key of keys) {
    if (raw[key] !== undefined) return raw[key];
  }
  return undefined;
};

/** Map a raw SQL row (snake_case, JSON TEXT lists, BIGINT-as-string) to a RepoRow. */
export function rowToRepo(raw: Record<string, unknown>): RepoRow {
  return {
    repoId: num(pick(raw, "repo_id", "repoId")) ?? 0,
    fullName: str(pick(raw, "full_name", "fullName")) ?? "",
    owner: str(pick(raw, "owner")) ?? "",
    name: str(pick(raw, "name")) ?? "",
    description: str(pick(raw, "description")),
    url: str(pick(raw, "url")) ?? "",
    homepage: str(pick(raw, "homepage")),
    stars: num(pick(raw, "stars")) ?? 0,
    forks: num(pick(raw, "forks")) ?? 0,
    openIssues: num(pick(raw, "open_issues", "openIssues")) ?? 0,
    language: str(pick(raw, "language")),
    topics: jsonArray(pick(raw, "topics")),
    license: str(pick(raw, "license")),
    pushedAt: num(pick(raw, "pushed_at", "pushedAt")),
    archived: bool(pick(raw, "archived")),
    discoveredVia: jsonArray(pick(raw, "discovered_via", "discoveredVia")),
    firstSeenAt: num(pick(raw, "first_seen_at", "firstSeenAt")) ?? 0,
    updatedAt: num(pick(raw, "updated_at", "updatedAt")) ?? 0,
    readme: str(pick(raw, "readme")),
    images: jsonArray(pick(raw, "images")),
    readmeFetchedAt: num(pick(raw, "readme_fetched_at", "readmeFetchedAt")),
    starGrowth7d: num(pick(raw, "star_growth_7d", "starGrowth7d")),
    starAccel: num(pick(raw, "star_accel", "starAccel")),
  };
}

export function rowToRating(raw: Record<string, unknown>): RatingRow {
  const value = num(pick(raw, "value"));
  return {
    userId: str(pick(raw, "user_id", "userId")) ?? "",
    repoId: num(pick(raw, "repo_id", "repoId")) ?? 0,
    value: value ?? null,
    implicit: (pick(raw, "implicit") as boolean | null) ?? null,
    saved: (pick(raw, "saved") as boolean | null) ?? null,
    hidden: (pick(raw, "hidden") as boolean | null) ?? null,
    seenAt: num(pick(raw, "seen_at", "seenAt")),
    createdAt: num(pick(raw, "created_at", "createdAt")) ?? 0,
    updatedAt: num(pick(raw, "updated_at", "updatedAt")) ?? 0,
  };
}

export function rowToTopic(raw: Record<string, unknown>): TopicRow {
  return {
    id: str(pick(raw, "id")) ?? "",
    userId: str(pick(raw, "user_id", "userId")) ?? "",
    slug: str(pick(raw, "slug")) ?? "",
    createdAt: num(pick(raw, "created_at", "createdAt")) ?? 0,
    lastSyncedAt: num(pick(raw, "last_synced_at", "lastSyncedAt")) ?? null,
    lastSyncError: str(pick(raw, "last_sync_error", "lastSyncError")) ?? null,
  };
}

export function rowToFeedState(raw: Record<string, unknown>): FeedStateRow {
  return {
    userId: str(pick(raw, "user_id", "userId")) ?? "",
    step: num(pick(raw, "step")) ?? 0,
    recent: jsonArray(pick(raw, "recent")),
    updatedAt: num(pick(raw, "updated_at", "updatedAt")) ?? 0,
  };
}

/** The shape every project card is rendered from. */
export function toProject(
  repo: RepoRow,
  interaction: RatingRow | null,
): ProjectJson {
  return {
    repoId: repo.repoId,
    fullName: repo.fullName,
    owner: repo.owner,
    name: repo.name,
    description: repo.description ?? null,
    url: repo.url,
    homepage: repo.homepage ?? null,
    stars: repo.stars,
    starGrowth7d: repo.starGrowth7d ?? null,
    forks: repo.forks,
    openIssues: repo.openIssues,
    language: repo.language ?? null,
    license: repo.license ?? null,
    topics: repo.topics,
    pushedAt: repo.pushedAt ?? null,
    archived: repo.archived,
    firstSeenAt: repo.firstSeenAt,
    discoveredVia: repo.discoveredVia,
    // The README text is large, so it is fetched per card instead of being
    // shipped with every list. `readmeLoaded` says whether to bother.
    readmeLoaded: repo.readmeFetchedAt !== undefined,
    images: repo.images ?? [],
    rating: interaction?.value ?? null,
    saved: interaction?.saved === true,
    hidden: interaction?.hidden === true,
  };
}

export const toJsonList = (list: string[]): string => JSON.stringify(list);

export function dayString(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}

/** Whole days between two "YYYY-MM-DD" (UTC) day keys. */
export function dayDiff(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}
