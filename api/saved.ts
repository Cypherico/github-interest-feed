import type { VercelRequest, VercelResponse } from "@vercel/node";

import { getSessionUser } from "./_lib/auth.js";
import { upsertInteraction } from "./_lib/store.js";

/** Keep a project for later. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const user = await getSessionUser(req);
    if (!user)
      return res.status(401).json({ error: "Sign in to save projects." });

    const body = (req.body ?? {}) as { repoId?: unknown; saved?: unknown };
    const repoId = Number(body.repoId);
    if (!Number.isFinite(repoId) || repoId <= 0) {
      return res.status(400).json({ error: "Missing repoId." });
    }
    const saved = body.saved === true;
    await upsertInteraction(user.id, repoId, { saved });
    return res.status(200).json({ saved });
  } catch (error) {
    return res.status(500).json({
      error:
        error instanceof Error ? error.message : "Could not save the project.",
    });
  }
}
