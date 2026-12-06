import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getSql } from "../_lib/db.js";
import { toProject } from "../_lib/models.js";
import { getSessionUser } from "../_lib/auth.js";
import { allRepos, interactionsForUser } from "../_lib/store.js";

async function viewerId(req: VercelRequest): Promise<string | null> {
  try {
    const user = await getSessionUser(req);
    return user?.id ?? null;
  } catch {
    return null;
  }
}

function validIds(ids: number[]): number[] {
  return [...new Set(ids)].filter((id) => Number.isInteger(id) && id > 0);
}

interface CollectionRow {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  repo_ids: string | null;
  is_public: boolean;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed." });
  }
  const raw = req.query.id;
  const id = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");
  if (!id) return res.status(200).json({ collection: null });
  const sql = await getSql();

  const rows = (await sql.query(
    "SELECT * FROM collections WHERE id = $1 LIMIT 1",
    [id],
  )) as unknown as CollectionRow[];
  if (rows.length === 0) return res.status(200).json({ collection: null });
  const collection = rows[0];

  const viewer = await viewerId(req);
  if (!collection.is_public && collection.user_id !== viewer) {
    return res.status(200).json({ collection: null });
  }

  const owners = (await sql.query(
    "SELECT id, name, email FROM users WHERE id = $1 LIMIT 1",
    [collection.user_id],
  )) as unknown as { id: string; name: string | null; email: string | null }[];
  const owner = owners[0];
  const ownerName =
    owner?.name ?? owner?.email?.split("@")[0] ?? "A Gitbook user";

  const repoIds = validIds(
    (() => {
      try {
        const parsed: unknown = collection.repo_ids
          ? JSON.parse(collection.repo_ids)
          : [];
        return Array.isArray(parsed) ? parsed.map(Number) : [];
      } catch {
        return [];
      }
    })(),
  );
  const interactions = viewer ? await interactionsForUser(viewer) : new Map();
  // One scan feeds every item — no per-id lookups.
  const byId = new Map((await allRepos()).map((repo) => [repo.repoId, repo]));
  const items = repoIds.flatMap((repoId) => {
    const repo = byId.get(repoId);
    return repo ? [toProject(repo, interactions.get(repoId) ?? null)] : [];
  });

  return res.status(200).json({
    collection: {
      name: collection.name,
      description: collection.description ?? null,
      isPublic: collection.is_public,
      ownerName,
      ownerUserId: collection.user_id,
      items,
    },
  });
}
