import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";

/**
 * Shared Postgres access for all API routes. The database URL comes from the
 * Vercel Neon integration (DATABASE_URL, falling back to POSTGRES_URL), and
 * the schema creates itself on first use so connecting the integration is the
 * entire setup step.
 */

function connectionString(): string {
  const value = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
  if (!value) {
    throw new Error(
      "Connect a Neon database to this project so DATABASE_URL is set.",
    );
  }
  return value;
}

export type SqlClient = Pick<NeonQueryFunction<false, false>, "query">;

let client: SqlClient | null = null;
let ready: Promise<SqlClient> | null = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT,
  email TEXT UNIQUE,
  email_verified_at BIGINT,
  is_anonymous BOOLEAN NOT NULL DEFAULT TRUE,
  role TEXT,
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS email_otps (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  attempts INT NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS topics (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  last_synced_at BIGINT,
  last_sync_error TEXT,
  UNIQUE(user_id, slug)
);
CREATE TABLE IF NOT EXISTS repos (
  repo_id BIGINT PRIMARY KEY,
  full_name TEXT NOT NULL,
  owner TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  url TEXT NOT NULL,
  homepage TEXT,
  stars INT NOT NULL DEFAULT 0,
  forks INT NOT NULL DEFAULT 0,
  open_issues INT NOT NULL DEFAULT 0,
  language TEXT,
  topics TEXT NOT NULL DEFAULT '[]',
  license TEXT,
  pushed_at BIGINT,
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  discovered_via TEXT NOT NULL DEFAULT '[]',
  first_seen_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  star_growth_7d INT,
  star_accel INT,
  readme_fetched_at BIGINT,
  images TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS repo_readmes (
  repo_id BIGINT PRIMARY KEY REFERENCES repos(repo_id) ON DELETE CASCADE,
  readme TEXT
);
CREATE TABLE IF NOT EXISTS star_history (
  repo_id BIGINT NOT NULL,
  day TEXT NOT NULL,
  stars INT NOT NULL,
  PRIMARY KEY(repo_id, day)
);
CREATE TABLE IF NOT EXISTS feed_state (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  step INT NOT NULL DEFAULT 0,
  recent TEXT NOT NULL DEFAULT '[]',
  updated_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS ratings (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  repo_id BIGINT NOT NULL,
  value INT,
  implicit BOOLEAN,
  saved BOOLEAN,
  hidden BOOLEAN,
  seen_at BIGINT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY(user_id, repo_id)
);
CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  repo_ids TEXT NOT NULL DEFAULT '[]',
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  bio TEXT,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS ratings_user_idx ON ratings(user_id);
CREATE INDEX IF NOT EXISTS collections_user_idx ON collections(user_id);
CREATE INDEX IF NOT EXISTS topics_user_idx ON topics(user_id);
CREATE INDEX IF NOT EXISTS star_history_day_idx ON star_history(day);
`;

async function init(): Promise<SqlClient> {
  const sql = neon(connectionString());
  const statements = SCHEMA.split(";")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const statement of statements) {
    await sql.query(statement, []);
  }
  return sql;
}

/** Await the shared, schema-ready client. Safe under concurrent cold starts. */
export async function getSql(): Promise<SqlClient> {
  if (!ready) {
    ready = init().catch((error) => {
      ready = null;
      throw error;
    });
  }
  if (!client) {
    client = await ready;
  }
  return client;
}

export function newId(): string {
  return randomUUID();
}

/** JSON-array TEXT columns: stringify on write, parse defensively on read. */
export function parseJsonArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value !== "string") return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function parseJsonNumberArray(value: unknown): number[] {
  if (Array.isArray(value)) {
    return value.map(Number).filter((n) => Number.isFinite(n));
  }
  if (typeof value !== "string") return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(Number).filter((n) => Number.isFinite(n));
  } catch {
    return [];
  }
}

export interface DbUser {
  id: string;
  name: string | null;
  email: string | null;
  emailVerifiedAt: number | null;
  isAnonymous: boolean;
  role: string | null;
  createdAt: number;
}

export function toDbUser(row: Record<string, unknown>): DbUser {
  return {
    id: String(row.id),
    name: (row.name as string | null) ?? null,
    email: (row.email as string | null) ?? null,
    emailVerifiedAt:
      row.email_verified_at == null ? null : Number(row.email_verified_at),
    isAnonymous: row.is_anonymous !== false,
    role: (row.role as string | null) ?? null,
    createdAt: Number(row.created_at),
  };
}

/** A rating row as stored, with nullable interaction flags. */
export interface RatingRow {
  user_id: string;
  repo_id: number;
  value: number | null;
  implicit: boolean | null;
  saved: boolean | null;
  hidden: boolean | null;
  seen_at: number | null;
  created_at: number;
  updated_at: number;
}

export interface Interaction {
  value: number | null;
  saved: boolean;
  hidden: boolean;
}

export function toInteraction(row: RatingRow | null | undefined): Interaction {
  return {
    value: row?.value ?? null,
    saved: row?.saved === true,
    hidden: row?.hidden === true,
  };
}

/** Public user shape returned to the client. */
export interface UserJson {
  _id: string;
  name: string | null;
  email: string | null;
  isAnonymous: boolean;
}

export function toUserJson(user: DbUser): UserJson {
  return {
    _id: user.id,
    name: user.name,
    email: user.email,
    isAnonymous: user.isAnonymous,
  };
}

export interface TopicJson {
  _id: string;
  slug: string;
  createdAt: number;
  lastSyncedAt: number | null;
  lastSyncError: string | null;
}

export function toTopicJson(row: Record<string, unknown>): TopicJson {
  return {
    _id: String(row.id),
    slug: String(row.slug),
    createdAt: Number(row.created_at),
    lastSyncedAt:
      row.last_synced_at == null ? null : Number(row.last_synced_at),
    lastSyncError: (row.last_sync_error as string | null) ?? null,
  };
}
