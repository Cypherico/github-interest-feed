import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getViewerId } from "../_lib/auth.js";
import { extractImages, fetchReadme } from "../_lib/github.js";
import { projectsToEnrich, saveEnrichment } from "../_lib/store.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }
  const userId = await getViewerId(req);
  if (!userId)
    return res.status(401).json({ error: "Sign in to load your feed." });

  const body = (req.body ?? {}) as { repoIds?: number[] };
  const repoIds = Array.isArray(body.repoIds) ? body.repoIds : [];
  const pending = await projectsToEnrich(repoIds.slice(0, 6));
  if (pending.length === 0) return res.status(200).json({ enriched: 0 });

  const entries = await Promise.all(
    pending.map(async (project) => {
      const readme = await fetchReadme(project.fullName);
      return {
        repoId: project.repoId,
        readme,
        images: readme ? extractImages(readme, project.fullName) : [],
      };
    }),
  );

  await saveEnrichment(entries);
  return res.status(200).json({ enriched: entries.length });
}
