import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getSql } from "../_lib/db.js";
import { getSessionUser } from "../_lib/auth.js";
import { allRepos, interactionsForUser } from "../_lib/store.js";
import { toProject } from "../_lib/models.js";

/** How many projects a public shelf shows. */
const SHELF_SIZE = 12;

async function viewerId(req: VercelRequest): Promise<string | null> {
  try {
    const user = await getSessionUser(req);
    return user?.id ?? null;
  } catch {
    return null;
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed." });
  }
  const raw = req.query.userId;
  const targetUserId = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");
  // Malformed ids return "not public" instead of crashing.
  if (!targetUserId) return res.status(200).json(null);
  const sql = await getSql();

  const profiles = (await sql.query(
    "SELECT is_public, bio FROM profiles WHERE user_id = $1 LIMIT 1",
    [targetUserId],
  )) as unknown as { is_public: boolean | null; bio: string | null }[];
  const profile = profiles[0];

  const viewer = await viewerId(req);
  const isOwner = viewer === targetUserId;
  if (profile?.is_public !== true && !isOwner) {
    return res.status(200).json(null);
  }

  const owners = (await sql.query(
    "SELECT id, name, email FROM users WHERE id = $1 LIMIT 1",
    [targetUserId],
  )) as unknown as { id: string; name: string | null; email: string | null }[];
  const owner = owners[0];
  const name = owner?.name ?? owner?.email?.split("@")[0] ?? "A Gitbook user";

  const interactions = await interactionsForUser(targetUserId);
  // The shelf: the projects they rated 4-5, best and earliest first.
  const shelfRows = [...interactions.values()]
    .filter((row) => (row.value ?? 0) >= 4 && row.hidden !== true)
    .sort(
      (a, b) => (b.value ?? 0) - (a.value ?? 0) || a.createdAt - b.createdAt,
    )
    .slice(0, SHELF_SIZE);
  // One scan feeds every card — no per-id lookups.
  const byId = new Map((await allRepos()).map((repo) => [repo.repoId, repo]));
  const shelf = shelfRows.flatMap((row) => {
    const repo = byId.get(row.repoId);
    return repo ? [toProject(repo, row)] : [];
  });

  const collectionRows = (await sql.query(
    `SELECT id, name, description, repo_ids FROM collections
     WHERE user_id = $1 AND is_public = true
     ORDER BY updated_at DESC`,
    [targetUserId],
  )) as unknown as {
    id: string;
    name: string;
    description: string | null;
    repo_ids: string | null;
  }[];
  const collections = collectionRows.map((row) => {
    let repoIds: unknown[] = [];
    try {
      const parsed: unknown = row.repo_ids ? JSON.parse(row.repo_ids) : [];
      if (Array.isArray(parsed)) repoIds = parsed;
    } catch {
      repoIds = [];
    }
    return {
      _id: row.id,
      name: row.name,
      description: row.description ?? null,
      count: repoIds.length,
    };
  });

  return res.status(200).json({
    isPublic: profile?.is_public === true,
    isOwner,
    name,
    bio: profile?.bio ?? null,
    shelf,
    collections,
  });
}
