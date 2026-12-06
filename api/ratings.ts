import type { VercelRequest, VercelResponse } from "@vercel/node";

import { getSessionUser } from "./_lib/auth.js";
import { upsertInteraction } from "./_lib/store.js";

const notSignedIn = "Sign in to rate projects.";

/** How interested the user is in a project (1 = low, 5 = high). */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const user = await getSessionUser(req);
    if (!user) return res.status(401).json({ error: notSignedIn });

    if (req.method === "POST") {
      const body = (req.body ?? {}) as { repoId?: unknown; value?: unknown };
      const repoId = Number(body.repoId);
      if (!Number.isFinite(repoId) || repoId <= 0) {
        return res.status(400).json({ error: "Missing repoId." });
      }
      const clamped = Math.max(1, Math.min(5, Math.round(Number(body.value))));
      if (!Number.isFinite(clamped)) {
        return res.status(400).json({ error: "Missing value." });
      }
      // A deliberate rating replaces an imported one: clear the implicit flag
      // so the rating counts in stats and Wrapped.
      await upsertInteraction(user.id, repoId, {
        value: clamped,
        implicit: null,
      });
      return res.status(200).json({ value: clamped });
    }

    if (req.method === "DELETE") {
      const repoId = Number(req.query.repoId);
      if (!Number.isFinite(repoId) || repoId <= 0) {
        return res.status(400).json({ error: "Missing repoId." });
      }
      // Remove the rating without forgetting the project has been seen. A
      // deliberate clear ends the row's life as imported taste too.
      await upsertInteraction(user.id, repoId, { value: null, implicit: null });
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    return res.status(500).json({
      error:
        error instanceof Error ? error.message : "Could not save the rating.",
    });
  }
}
