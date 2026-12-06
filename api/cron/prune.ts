import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getSql } from "../_lib/db.js";

/** Star history keeps enough runway for growth diffs — not forever. */
const HISTORY_RETENTION_DAYS = 90;
const PRUNE_BATCH = 500;

function cronAllowed(req: VercelRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    return req.headers.authorization === `Bearer ${secret}`;
  }
  return req.headers["x-vercel-cron"] === "1";
}

/** Daily hygiene: old star-history rows are pruned in bounded passes. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed." });
  }
  if (!cronAllowed(req)) {
    return res.status(401).json({ error: "Cron only." });
  }

  const cutoff = new Date(Date.now() - HISTORY_RETENTION_DAYS * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const sql = await getSql();
  const stale = (await sql.query(
    "SELECT repo_id, day FROM star_history WHERE day < $1 ORDER BY day ASC LIMIT $2",
    [cutoff, PRUNE_BATCH],
  )) as unknown as { repo_id: number; day: string }[];
  for (const row of stale) {
    await sql.query(
      "DELETE FROM star_history WHERE repo_id = $1 AND day = $2",
      [row.repo_id, row.day],
    );
  }
  return res.status(200).json({ deleted: stale.length });
}
