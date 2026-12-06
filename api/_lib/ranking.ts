import type { RatingRow, RepoRow } from "./models.js";

/** GitHub topics are lowercase alphanumerics joined by single hyphens. */
export function normalizeTopic(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 50);
  return cleaned.replace(/^-+/, "").replace(/-+$/, "");
}

/**
 * Broad topics the feed can explore on its own. They keep the discovery feed
 * endless even when the user has followed no topics at all.
 */
export const DEFAULT_TOPICS = [
  "typescript",
  "javascript",
  "python",
  "rust",
  "go",
  "c",
  "cpp",
  "java",
  "kotlin",
  "swift",
  "ruby",
  "php",
  "elixir",
  "haskell",
  "lua",
  "zig",
  "ocaml",
  "scala",
  "clojure",
  "r",
  "julia",
  "dart",
  "csharp",
  "fortran",
  "nim",
  "crystal",
  "webassembly",
  "cli",
  "tui",
  "terminal",
  "shell",
  "zsh",
  "bash",
  "fish-shell",
  "vim",
  "neovim",
  "emacs",
  "text-editor",
  "dotfiles",
  "window-manager",
  "status-bar",
  "tmux",
  "screensaver",
  "wallpaper",
  "fonts",
  "typography",
  "operating-system",
  "kernel",
  "unix",
  "filesystem",
  "embedded",
  "microcontroller",
  "arduino",
  "raspberry-pi",
  "firmware",
  "electronics",
  "keyboard",
  "mechanical-keyboard",
  "qmk",
  "ergonomic-keyboard",
  "3d-printing",
  "cad",
  "robotics",
  "drones",
  "iot",
  "smart-home",
  "home-automation",
  "homelab",
  "self-hosted",
  "system-monitoring",
  "observability",
  "infrastructure",
  "devops",
  "docker",
  "kubernetes",
  "networking",
  "vpn",
  "proxy",
  "p2p",
  "backup",
  "encryption",
  "cryptography",
  "reverse-engineering",
  "security",
  "compilers",
  "interpreters",
  "virtual-machine",
  "emulator",
  "retro-computing",
  "assembly",
  "concurrency",
  "distributed-systems",
  "scientific-computing",
  "simulation",
  "physics",
  "chemistry",
  "biology",
  "bioinformatics",
  "astronomy",
  "mathematics",
  "statistics",
  "quantum-computing",
  "signal-processing",
  "geospatial",
  "machine-learning",
  "deep-learning",
  "neural-network",
  "computer-vision",
  "nlp",
  "data-science",
  "data-visualization",
  "visualization",
  "graphics",
  "opengl",
  "vulkan",
  "shaders",
  "ray-tracing",
  "rendering",
  "3d",
  "game-engine",
  "game-development",
  "godot",
  "chess",
  "pixel-art",
  "ascii-art",
  "generative-art",
  "creative-coding",
  "demoscene",
  "art",
  "music",
  "audio",
  "synthesizer",
  "midi",
  "music-production",
  "video",
  "image-processing",
  "photography",
  "animation",
  "devtools",
  "web-development",
  "react",
  "vue",
  "svelte",
  "nodejs",
  "api",
  "database",
  "sql",
  "storage",
  "testing",
  "automation",
  "productivity",
  "design-system",
  "package-manager",
  "build-tool",
  "documentation",
  "static-site-generator",
  "cms",
  "markdown",
  "notes",
  "note-taking",
  "knowledge-base",
  "rss",
  "search",
  "email",
  "chat",
  "browser",
  "browser-extension",
  "mobile",
  "parser",
  "serialization",
];

/**
 * Rotating star bands for popularity-sorted searches. Without them every
 * search returns the same handful of mega-popular repositories.
 */
export const STAR_BANDS = [
  "",
  " stars:25..500",
  " stars:500..5000",
  " stars:2000..20000",
];

/** Freshness-sorted searches stay above the noise floor of abandoned repos. */
export const ACTIVE_STARS = " stars:>=25";

export const FEED_WINDOW = 24;
export const MAX_README_CHARS = 12_000;
/** Star growth is always reported as a true seven-day rate. */
export const GROWTH_WINDOW_DAYS = 7;
export const DAY_MS = 86_400_000;
/** Snapshot writes are chunked by callers; this caps a single batch too. */
export const SNAPSHOT_BATCH_CAP = 100;
/** Star history keeps enough runway for growth diffs — not forever. */
export const HISTORY_RETENTION_DAYS = 90;
export const PRUNE_BATCH = 500;
/** How many searches the planner remembers in order to avoid re-running them. */
export const RECENT_SEARCHES = 24;

/**
 * Ranking weights for the candidate window. Popularity is a tiebreaker here,
 * not the signal.
 */
export const STARS_WEIGHT = 0.22;
export const STARS_CAP = 0.9;
/** Star velocity: growth and acceleration outrank raw size. */
export const VELOCITY_WEIGHT = 0.55;
export const VELOCITY_CAP = 1.7;
export const ACCEL_WEIGHT = 0.3;
export const ACCEL_CAP = 0.6;
export const JITTER_WEIGHT = 0.9;
/** Freshness decays like a Reddit/HN score instead of a flat recent bonus. */
export const FRESH_HALF_LIFE_DAYS = 45;
export const FRESH_WEIGHT = 1;
export const AFFINITY_TOPIC = 0.4;
export const AFFINITY_LANGUAGE = 0.6;
export const AFFINITY_OWNER = 0.6;
/** A skip or a 1-2 rating is a far stronger statement than a 4-5. */
export const DISLIKE_TOPIC = -0.8;
export const DISLIKE_LANGUAGE = -1;
export const DISLIKE_OWNER = -1.6;
/** Optimism under uncertainty: the bandit rule for under-exposed facets. */
export const EXPLORE_WEIGHT = 1.1;
/** First-sighting boost for a new language/owner. */
export const FIRST_SIGHTING_BOOST = 0.45;
/** Similarity cost in the reranker. */
export const SIMILARITY_PENALTY = 0.55;
/** Per-owner decay inside one window. */
export const REPEAT_DECAY = 0.55;
export const REPEAT_FLOOR = 0.18;
/** Milder per-language decay. */
export const LANGUAGE_REPEAT_FREE = 2;
export const LANGUAGE_REPEAT_DECAY = 0.8;
export const LANGUAGE_REPEAT_FLOOR = 0.5;
/** Slots in every window reserved for exploration instead of score. */
export const EXPLORE_SLOTS = 6;
/** Scored candidates the selector chooses from, after the catalog scan. */
export const CANDIDATE_POOL = 400;

export function countBy(
  values: Iterable<string>,
  counts: Map<string, number>,
): void {
  for (const value of values) {
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
}

/** Keeps the strongest dislike for a facet; repeated skips do not stack. */
export function lower(
  map: Map<string, number>,
  names: Iterable<string>,
  amount: number,
): void {
  for (const name of names) map.set(name, Math.min(map.get(name) ?? 0, amount));
}

export function facets(
  counts: Map<string, number>,
  limit: number,
): { name: string; count: number }[] {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
}

/**
 * Deterministic per-user starting point in the topic pool. Without it every
 * account walks the same list from the same place and sees the same famous
 * projects first.
 */
export function seededOffset(seed: string, length: number): number {
  if (length <= 1) return 0;
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) | 0;
  }
  return Math.abs(hash) % length;
}

/**
 * How much a rated-highly project should push the feed toward its topics.
 * Capped: rating twenty projects that share a topic used to add twenty points
 * to it, which buried every other topic in the feed.
 */
export function affinityWeight(count: number): number {
  return Math.min(count, 3);
}

/** 1 while a project is fresh, 0.5 at the half-life, →0 as it ages. */
export function freshness(pushedAt: number | undefined, now: number): number {
  if (!pushedAt) return 0;
  const ageDays = Math.max(0, (now - pushedAt) / 86_400_000);
  return 0.5 ** (ageDays / FRESH_HALF_LIFE_DAYS);
}

/**
 * Optimism under uncertainty (the bandit rule): a facet the viewer has barely
 * been shown can still teach the feed something, so it is worth surfacing.
 */
export function optimism(impressions: number, total: number): number {
  return Math.sqrt(Math.log(total + 2) / (1 + impressions));
}

/** Everything a similarity check cares about: topics, language and owner. */
export function facetsOf(repo: RepoRow): Set<string> {
  const facets = new Set<string>();
  for (const topic of repo.topics) facets.add(`t:${topic}`);
  if (repo.language) facets.add(`l:${repo.language}`);
  facets.add(`o:${repo.owner}`);
  return facets;
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  for (const value of a) if (b.has(value)) shared += 1;
  return shared / (a.size + b.size - shared);
}

/** How much of a project's facets the viewer has never been shown at all. */
export function unexploredness(repo: RepoRow, signals: Signals): number {
  let novelty = 0;
  if (repo.language && (signals.languageSeen.get(repo.language) ?? 0) === 0) {
    novelty += 1;
  }
  if ((signals.ownerSeen.get(repo.owner) ?? 0) === 0) novelty += 1;
  if (repo.topics.length > 0) {
    let sum = 0;
    for (const topic of repo.topics) {
      sum += optimism(
        signals.topicSeen.get(topic) ?? 0,
        signals.totalImpressions,
      );
    }
    novelty += sum / repo.topics.length;
  }
  return novelty;
}

export interface Signals {
  now: number;
  totalImpressions: number;
  topicAffinity: Map<string, number>;
  languageAffinity: Map<string, number>;
  ownerAffinity: Map<string, number>;
  topicDislike: Map<string, number>;
  languageDislike: Map<string, number>;
  ownerDislike: Map<string, number>;
  topicSeen: Map<string, number>;
  languageSeen: Map<string, number>;
  ownerSeen: Map<string, number>;
}

export function emptySignals(now: number): Signals {
  return {
    now,
    totalImpressions: 0,
    topicAffinity: new Map(),
    languageAffinity: new Map(),
    ownerAffinity: new Map(),
    topicDislike: new Map(),
    languageDislike: new Map(),
    ownerDislike: new Map(),
    topicSeen: new Map(),
    languageSeen: new Map(),
    ownerSeen: new Map(),
  };
}

export interface Scored {
  repo: RepoRow;
  score: number;
  /** How much of this project the viewer has never been shown. */
  explore: number;
  facets: Set<string>;
}

/**
 * One weighted sum over the signals we have — blends predicted actions into
 * a single score.
 */
export function scoreProject(repo: RepoRow, signals: Signals): number {
  if (repo.archived) return -100;

  let score = Math.min(Math.log10(repo.stars + 1) * STARS_WEIGHT, STARS_CAP);
  score += freshness(repo.pushedAt, signals.now) * FRESH_WEIGHT;

  // Star velocity beats star count: a project gaining stars fast — or
  // accelerating — is worth seeing before everyone else has.
  const growth = repo.starGrowth7d ?? 0;
  if (growth > 0) {
    score += Math.min(VELOCITY_CAP, Math.log10(1 + growth) * VELOCITY_WEIGHT);
  }
  const accel = repo.starAccel ?? 0;
  if (accel > 0) {
    score += Math.min(ACCEL_CAP, Math.log10(1 + accel) * ACCEL_WEIGHT);
  }

  // A project is as interesting as its best topic, not the sum of all twelve.
  let topicAffinityMax = 0;
  let topicDislikeMax = 0;
  let topicExplore = 0;
  for (const topic of repo.topics) {
    topicAffinityMax = Math.max(
      topicAffinityMax,
      signals.topicAffinity.get(topic) ?? 0,
    );
    topicDislikeMax = Math.min(
      topicDislikeMax,
      signals.topicDislike.get(topic) ?? 0,
    );
    topicExplore += optimism(
      signals.topicSeen.get(topic) ?? 0,
      signals.totalImpressions,
    );
  }
  score += affinityWeight(topicAffinityMax) * AFFINITY_TOPIC;
  score += topicDislikeMax;
  if (repo.topics.length > 0) {
    score += (topicExplore / repo.topics.length) * EXPLORE_WEIGHT * 0.4;
  }

  if (repo.language) {
    const seen = signals.languageSeen.get(repo.language) ?? 0;
    score +=
      affinityWeight(signals.languageAffinity.get(repo.language) ?? 0) *
      AFFINITY_LANGUAGE;
    score += signals.languageDislike.get(repo.language) ?? 0;
    score += optimism(seen, signals.totalImpressions) * EXPLORE_WEIGHT * 0.8;
    if (seen === 0) score += FIRST_SIGHTING_BOOST;
  }

  const ownerSeen = signals.ownerSeen.get(repo.owner) ?? 0;
  score +=
    affinityWeight(signals.ownerAffinity.get(repo.owner) ?? 0) * AFFINITY_OWNER;
  score += signals.ownerDislike.get(repo.owner) ?? 0;
  score += optimism(ownerSeen, signals.totalImpressions) * EXPLORE_WEIGHT * 0.5;
  if (ownerSeen === 0) score += FIRST_SIGHTING_BOOST;

  // Never lose a project to a tie: the jitter is stable per project.
  score += ((repo.repoId % 997) / 997) * JITTER_WEIGHT;
  return score;
}

/**
 * Greedy reranker: take the project that is worth the most after subtracting
 * its similarity to the window, and decay owners already in it.
 */
export function selectWindow(pool: Scored[], size: number): Scored[] {
  const chosen: Scored[] = [];
  const remaining = [...pool];
  const ownerRepeats = new Map<string, number>();
  const languageRepeats = new Map<string, number>();

  while (chosen.length < size && remaining.length > 0) {
    let bestIndex = 0;
    let bestValue = -Infinity;

    for (let index = 0; index < remaining.length; index += 1) {
      const entry = remaining[index];
      let similarity = 0;
      for (const picked of chosen) {
        similarity = Math.max(similarity, jaccard(entry.facets, picked.facets));
      }
      const repeats = ownerRepeats.get(entry.repo.owner) ?? 0;
      const decay =
        repeats === 0 ? 1 : Math.max(REPEAT_FLOOR, REPEAT_DECAY ** repeats);
      const language = entry.repo.language;
      const languageCount = language ? (languageRepeats.get(language) ?? 0) : 0;
      const languageDecay =
        languageCount < LANGUAGE_REPEAT_FREE
          ? 1
          : Math.max(
              LANGUAGE_REPEAT_FLOOR,
              LANGUAGE_REPEAT_DECAY **
                (languageCount - LANGUAGE_REPEAT_FREE + 1),
            );
      const value =
        (entry.score - SIMILARITY_PENALTY * similarity) * decay * languageDecay;
      if (value > bestValue) {
        bestValue = value;
        bestIndex = index;
      }
    }

    const [picked] = remaining.splice(bestIndex, 1);
    chosen.push(picked);
    ownerRepeats.set(
      picked.repo.owner,
      (ownerRepeats.get(picked.repo.owner) ?? 0) + 1,
    );
    if (picked.repo.language) {
      languageRepeats.set(
        picked.repo.language,
        (languageRepeats.get(picked.repo.language) ?? 0) + 1,
      );
    }
  }

  return chosen;
}

/** Spread exploration picks through the window instead of bunching them up. */
export function interleave(
  explore: Scored[],
  ranked: Scored[],
  size: number,
): Scored[] {
  if (explore.length === 0) return ranked.slice(0, size);
  const every = Math.max(1, Math.round(size / explore.length));
  const out: Scored[] = [];
  let e = 0;
  let r = 0;
  while (out.length < size && (e < explore.length || r < ranked.length)) {
    if (e < explore.length && out.length % every === 0) {
      out.push(explore[e]);
      e += 1;
    } else if (r < ranked.length) {
      out.push(ranked[r]);
      r += 1;
    } else {
      out.push(explore[e]);
      e += 1;
    }
  }
  return out;
}

/** Build ranking signals from a user's interaction rows and the catalog. */
export function buildSignals(
  rows: RatingRow[],
  byId: Map<number, RepoRow>,
  now: number,
): Signals {
  const signals = emptySignals(now);
  for (const row of rows) {
    const repo = byId.get(row.repoId);
    if (!repo) continue;

    signals.totalImpressions += 1;
    countBy(repo.topics, signals.topicSeen);
    if (repo.language) countBy([repo.language], signals.languageSeen);
    countBy([repo.owner], signals.ownerSeen);

    if ((row.value ?? 0) >= 4) {
      countBy(repo.topics, signals.topicAffinity);
      if (repo.language) countBy([repo.language], signals.languageAffinity);
      countBy([repo.owner], signals.ownerAffinity);
      continue;
    }

    const skipped = row.hidden === true;
    const uninteresting = typeof row.value === "number" && row.value <= 2;
    if (!skipped && !uninteresting) continue;
    // A skip says more than a low score does.
    const weight = skipped ? 1 : 0.6;
    lower(signals.topicDislike, repo.topics, DISLIKE_TOPIC * weight);
    if (repo.language) {
      lower(
        signals.languageDislike,
        [repo.language],
        DISLIKE_LANGUAGE * weight,
      );
    }
    lower(signals.ownerDislike, [repo.owner], DISLIKE_OWNER * weight);
  }
  return signals;
}

export type { RatingRow, RepoRow } from "./models.js";
