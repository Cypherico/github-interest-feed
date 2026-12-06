import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getSql, parseJsonNumberArray } from "../../_lib/db.js";
import { getSessionUser } from "../../_lib/auth.js";

/** A shelf can hold plenty — but not the whole catalog. */
const MAX_COLLECTION_SIZE = 200;

async function viewerId(req: VercelRequest): Promise<string | null> {
  try {
    const user = await getSessionUser(req);
    return user?.id ?? null;
  } catch {
    return null;
  }
}

function param(req: VercelRequest, name: string): string {
  const raw = req.query[name];
  return Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const userId = await viewerId(req);
  if (!userId) return res.status(401).json({ error: "Sign in first." });
  const id = param(req, "id");
  if (!id)
    return res.status(404).json({ error: "That collection does not exist." });
  const sql = await getSql();

  const rows = (await sql.query(
    "SELECT repo_ids FROM collections WHERE id = $1 AND user_id = $2 LIMIT 1",
    [id, userId],
  )) as unknown as { repo_ids: string | null }[];
  if (rows.length === 0) {
    return res.status(404).json({ error: "That collection does not exist." });
  }
  const repoIds = parseJsonNumberArray(rows[0].repo_ids).filter(
    (n) => Number.isInteger(n) && n > 0,
  );

  if (req.method === "POST") {
    const body = (req.body ?? {}) as { repoId?: number };
    const repoId = Math.floor(Number(body.repoId));
    if (!Number.isInteger(repoId) || repoId <= 0) {
      return res.status(400).json({ error: "That project does not exist." });
    }
    if (repoIds.includes(repoId)) return res.status(200).json({ _id: id });
    if (repoIds.length >= MAX_COLLECTION_SIZE) {
      return res.status(400).json({ error: "This collection is full." });
    }
    await sql.query(
      "UPDATE collections SET repo_ids = $1, updated_at = $2 WHERE id = $3 AND user_id = $4",
      [JSON.stringify([...repoIds, repoId]), Date.now(), id, userId],
    );
    return res.status(200).json({ _id: id });
  }

  if (req.method === "DELETE") {
    const repoId = Math.floor(Number(param(req, "repoId")));
    if (!Number.isInteger(repoId) || repoId <= 0) {
      return res.status(400).json({ error: "That project does not exist." });
    }
    await sql.query(
      "UPDATE collections SET repo_ids = $1, updated_at = $2 WHERE id = $3 AND user_id = $4",
      [
        JSON.stringify(repoIds.filter((entry) => entry !== repoId)),
        Date.now(),
        id,
        userId,
      ],
    );
    return res.status(200).json({ _id: id });
  }

  res.setHeader("Allow", "POST, DELETE");
  return res.status(405).json({ error: "Method not allowed." });
}
