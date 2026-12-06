import type { VercelRequest, VercelResponse } from "@vercel/node";
import { randomUUID } from "node:crypto";
import { getSql } from "./_lib/db.js";
import { getSessionUser } from "./_lib/auth.js";

async function viewerId(req: VercelRequest): Promise<string | null> {
  try {
    const user = await getSessionUser(req);
    return user?.id ?? null;
  } catch {
    return null;
  }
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
  const sql = await getSql();

  if (req.method === "GET") {
    const rows = (await sql.query(
      "SELECT * FROM collections WHERE user_id = $1 ORDER BY updated_at DESC",
      [userId],
    )) as unknown as CollectionRow[];
    return res.status(200).json(
      rows.map((row) => {
        let repoIds: number[] = [];
        try {
          const parsed: unknown = row.repo_ids ? JSON.parse(row.repo_ids) : [];
          if (Array.isArray(parsed)) {
            repoIds = parsed.map(Number).filter((n) => Number.isFinite(n));
          }
        } catch {
          repoIds = [];
        }
        return {
          _id: row.id,
          name: row.name,
          description: row.description ?? null,
          isPublic: row.is_public,
          repoIds,
          count: repoIds.length,
          updatedAt: Number(row.updated_at),
        };
      }),
    );
  }

  if (req.method === "POST") {
    const body = (req.body ?? {}) as { name?: string; description?: string };
    const clean = (body.name ?? "").trim().slice(0, 60);
    if (!clean)
      return res.status(400).json({ error: "Give the collection a name." });
    const description = (body.description ?? "").trim().slice(0, 240) || null;
    const now = Date.now();
    const id = randomUUID();
    await sql.query(
      `INSERT INTO collections (id, user_id, name, description, repo_ids, is_public, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [id, userId, clean, description, JSON.stringify([]), false, now, now],
    );
    return res.status(200).json({ _id: id });
  }

  res.setHeader("Allow", "GET, POST");
  return res.status(405).json({ error: "Method not allowed." });
}
