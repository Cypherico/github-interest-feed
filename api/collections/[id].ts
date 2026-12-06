import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getSql } from "../_lib/db.js";
import { getSessionUser } from "../_lib/auth.js";

async function viewerId(req: VercelRequest): Promise<string | null> {
  try {
    const user = await getSessionUser(req);
    return user?.id ?? null;
  } catch {
    return null;
  }
}

function idParam(req: VercelRequest): string {
  const raw = req.query.id;
  return Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");
}

interface CollectionRow {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  repo_ids: string | null;
  is_public: boolean;
  created_at: number;
  updated_at: number;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const userId = await viewerId(req);
  if (!userId) return res.status(401).json({ error: "Sign in first." });
  const id = idParam(req);
  if (!id)
    return res.status(404).json({ error: "That collection does not exist." });
  const sql = await getSql();

  const rows = (await sql.query(
    "SELECT * FROM collections WHERE id = $1 AND user_id = $2 LIMIT 1",
    [id, userId],
  )) as unknown as CollectionRow[];
  if (rows.length === 0) {
    return res.status(404).json({ error: "That collection does not exist." });
  }
  const current = rows[0];

  if (req.method === "PATCH") {
    const body = (req.body ?? {}) as {
      name?: string;
      description?: string;
      isPublic?: boolean;
    };
    let name = current.name;
    if (body.name !== undefined) {
      const clean = body.name.trim().slice(0, 60);
      if (!clean)
        return res.status(400).json({ error: "Give the collection a name." });
      name = clean;
    }
    const description =
      body.description !== undefined
        ? body.description.trim().slice(0, 240) || null
        : current.description;
    const isPublic =
      body.isPublic !== undefined ? Boolean(body.isPublic) : current.is_public;
    await sql.query(
      `UPDATE collections SET name = $1, description = $2, is_public = $3, updated_at = $4
       WHERE id = $5 AND user_id = $6`,
      [name, description, isPublic, Date.now(), id, userId],
    );
    return res.status(200).json({ _id: id });
  }

  if (req.method === "DELETE") {
    await sql.query("DELETE FROM collections WHERE id = $1 AND user_id = $2", [
      id,
      userId,
    ]);
    return res.status(200).json({ _id: id });
  }

  res.setHeader("Allow", "PATCH, DELETE");
  return res.status(405).json({ error: "Method not allowed." });
}
