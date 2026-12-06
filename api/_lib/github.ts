/**
 * GitHub REST helpers: search, star counts, README + screenshot extraction.
 * Ported from the old Convex actions (git history a63b543:src/convex/github.ts
 * and src/convex/lib/readme.ts). Raw-host README fetches stay outside the
 * REST API rate limit, so enrichment never touches api.github.com.
 */

export interface SearchSpec {
  topic: string;
  sort: "stars" | "updated";
  page: number;
  /** GitHub `stars:` qualifier chosen by the planner, e.g. " stars:25..500". */
  stars: string;
}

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

export interface GitHubSearchItem {
  id: number;
  full_name: string;
  name: string;
  description: string | null;
  html_url: string;
  homepage: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  language: string | null;
  topics?: string[];
  pushed_at: string | null;
  archived?: boolean;
  owner?: { login?: string } | null;
  license?: { spdx_id?: string | null } | null;
}

const GITHUB_SEARCH_URL = "https://api.github.com/search/repositories";
const USER_AGENT = "gitbook";
const RESULTS_PER_SEARCH = 30;

export function githubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": USER_AGENT,
    "X-GitHub-Api-Version": "2022-11-28",
  };
  // Optional: a personal access token raises GitHub's rate limit from
  // 10 to 30 searches per minute. Discovery works without it.
  const token = process.env.GITHUB_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export function rateLimitMessage(response: Response): string {
  const reset = Number(response.headers.get("x-ratelimit-reset"));
  if (Number.isFinite(reset) && reset > 0) {
    const minutes = Math.max(
      1,
      Math.ceil((reset * 1000 - Date.now()) / 60_000),
    );
    return `GitHub is limiting searches. Try again in about ${minutes} minute${
      minutes === 1 ? "" : "s"
    }, or add a GITHUB_TOKEN for a higher limit.`;
  }
  return "GitHub is limiting searches right now. The feed will try again shortly.";
}

export function mapItem(item: GitHubSearchItem): DiscoveredRepo {
  return {
    repoId: item.id,
    fullName: item.full_name,
    owner: item.owner?.login ?? item.full_name.split("/")[0] ?? "",
    name: item.name,
    description: item.description || undefined,
    url: item.html_url,
    homepage: item.homepage || undefined,
    stars: item.stargazers_count ?? 0,
    forks: item.forks_count ?? 0,
    openIssues: item.open_issues_count ?? 0,
    language: item.language || undefined,
    topics: Array.isArray(item.topics) ? item.topics.slice(0, 12) : [],
    license:
      item.license?.spdx_id && item.license.spdx_id !== "NOASSERTION"
        ? item.license.spdx_id
        : undefined,
    pushedAt: item.pushed_at ? Date.parse(item.pushed_at) : undefined,
    archived: Boolean(item.archived),
  };
}

export async function searchRepos(spec: SearchSpec): Promise<DiscoveredRepo[]> {
  const url = new URL(GITHUB_SEARCH_URL);
  url.searchParams.set("q", `topic:${spec.topic}${spec.stars}`);
  url.searchParams.set("sort", spec.sort);
  url.searchParams.set("order", "desc");
  url.searchParams.set("per_page", String(RESULTS_PER_SEARCH));
  url.searchParams.set("page", String(spec.page));

  const response = await fetch(url.toString(), { headers: githubHeaders() });

  if (response.status === 403 || response.status === 429) {
    throw new Error(rateLimitMessage(response));
  }
  if (!response.ok) {
    throw new Error(
      `GitHub responded with ${response.status} for topic "${spec.topic}".`,
    );
  }

  const payload = (await response.json()) as { items?: GitHubSearchItem[] };
  return (payload.items ?? []).map(mapItem);
}

/* ------------------------------------------------------------------ *
 * README + screenshots (raw host, outside the REST rate limit)        *
 * ------------------------------------------------------------------ */

const README_NAMES = ["README.md", "readme.md", "Readme.md", "README.rst"];

/** Text we never want to render as a "screenshot". */
const BADGE_MARKERS = [
  "shields.io",
  "badgen.net",
  "badge.fury.io",
  "img.shields",
  "travis-ci",
  "circleci.com",
  "codecov.io",
  "coveralls.io",
  "sonarcloud.io",
  "snyk.io",
  "opencollective.com",
  "discord.gg",
  "gitter.im",
  "deepwiki.com",
  "star-history.com",
  "/actions/workflows/",
  "/badge.svg",
  "badge.png",
  "camo.githubusercontent.com/.*badge",
];

const IMAGE_EXTENSION = /\.(png|jpe?g|gif|webp|avif)(?:[?#]|$)/i;

/** Raw GitHub paths for each README name, most likely first. */
export function readmeUrls(fullName: string): string[] {
  return README_NAMES.map(
    (name) => `https://raw.githubusercontent.com/${fullName}/HEAD/${name}`,
  );
}

function attribute(tag: string, name: string): string | null {
  const match = tag.match(new RegExp(`${name}\\s*=\\s*["']([^"']+)["']`, "i"));
  return match ? match[1] : null;
}

/** `github.com/owner/repo/blob/HEAD/path` -> `raw.githubusercontent.com/...` */
function toRawGithubUrl(url: string): string {
  const match = url.match(
    /^https?:\/\/github\.com\/([^/\s]+)\/([^/\s]+)\/(?:blob|raw)\/([^\s?#]+)(?:\?[^\s]*)?$/i,
  );
  if (!match) return url;
  const [, owner, repo, path] = match;
  return `https://raw.githubusercontent.com/${owner}/${repo}/${path}`;
}

function resolveImageUrl(raw: string, fullName: string): string | null {
  const trimmed = raw.trim().replace(/^<|>$/g, "");
  if (!trimmed || trimmed.startsWith("data:")) return null;

  let absolute: string;
  try {
    absolute = new URL(
      trimmed,
      `https://raw.githubusercontent.com/${fullName}/HEAD/`,
    ).toString();
  } catch {
    return null;
  }
  absolute = toRawGithubUrl(absolute);
  if (!absolute.startsWith("https://")) return null;
  if (BADGE_MARKERS.some((marker) => new RegExp(marker, "i").test(absolute))) {
    return null;
  }

  const isAttachment = /github\.com\/(user-attachments|assets)\//.test(
    absolute,
  );
  // SVG in a README is almost always a badge or a wordmark, not a screenshot.
  if (!isAttachment && !IMAGE_EXTENSION.test(absolute)) return null;
  if (absolute.endsWith(".svg")) return null;
  return absolute;
}

/**
 * Pull up to `limit` screenshot URLs out of a README, in the order they appear.
 * Relative paths resolve against the repository's default branch.
 */
export function extractImages(
  markdown: string,
  fullName: string,
  limit = 3,
): string[] {
  const found: string[] = [];
  const push = (candidate: string | undefined | null) => {
    if (!candidate) return;
    const url = resolveImageUrl(candidate, fullName);
    if (url && !found.includes(url)) found.push(url);
  };

  // <img src="..."> and <source srcset="... 1x, ... 2x">
  for (const tag of markdown.match(/<img\b[^>]*>/gi) ?? []) {
    push(attribute(tag, "src"));
    const srcset = attribute(tag, "srcset");
    if (srcset) push(srcset.split(",")[0]?.trim().split(/\s+/)[0]);
  }
  // ![alt](url "title")
  for (const match of markdown.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)>?/g)) {
    push(match[1]);
  }

  return found.slice(0, limit);
}

/** Read a README straight from GitHub's raw host (outside the API rate limit). */
export async function fetchReadme(fullName: string): Promise<string | null> {
  for (const url of readmeUrls(fullName).slice(0, 3)) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": USER_AGENT },
      });
      if (response.ok) return await response.text();
      // Only a missing file is worth another guess at the file name.
      if (response.status !== 404) return null;
    } catch {
      return null;
    }
  }
  return null;
}

/** When a rate-limited response says the budget lifts, or a sane default. */
const SNAPSHOT_RETRY_DEFAULT_MS = 15 * 60 * 1000;

export function rateLimitResetAt(response: Response): number {
  const retryAfter = Number(response.headers.get("retry-after"));
  if (Number.isFinite(retryAfter) && retryAfter > 0) {
    return Date.now() + retryAfter * 1000;
  }
  const reset = Number(response.headers.get("x-ratelimit-reset"));
  if (Number.isFinite(reset) && reset > 0) return reset * 1000;
  return Date.now() + SNAPSHOT_RETRY_DEFAULT_MS;
}
