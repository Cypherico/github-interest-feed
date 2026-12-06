import { Wordmark } from "@/components/wordmark";

/**
 * Shown when the build has no Convex deployment URL. GitHub Pages can serve
 * this page, but Gitbook's feed, accounts and ratings live in Convex, a
 * separate cloud backend. Every step below is a click or a repository secret:
 * none of it needs a local environment.
 */
export function BackendSetup() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between gap-4 px-6">
          <Wordmark />
          <span className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
            GitHub Pages
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl px-6 pt-16 pb-20 sm:pt-24">
        <p className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
          Preview build · backend not connected
        </p>
        <h1 className="mt-5 max-w-2xl text-3xl font-semibold tracking-[-0.025em] text-balance sm:text-4xl">
          This site is live. The feed needs its backend.
        </h1>
        <p className="mt-5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Gitbook&rsquo;s projects, accounts and ratings live in Convex, a
          separate cloud backend. This build was published without one, so the
          page loads but the feed cannot.
        </p>

        <ol className="mt-10 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3">
          <li className="bg-background p-5">
            <span className="font-mono text-[11px] tracking-[0.12em] text-muted-foreground">
              01
            </span>
            <h2 className="mt-3 text-sm font-medium">Create the backend</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              At{" "}
              <a
                className="underline underline-offset-4"
                href="https://dashboard.convex.dev"
                target="_blank"
                rel="noreferrer"
              >
                dashboard.convex.dev
              </a>
              , create a free project, then open its production deployment.
            </p>
          </li>
          <li className="bg-background p-5">
            <span className="font-mono text-[11px] tracking-[0.12em] text-muted-foreground">
              02
            </span>
            <h2 className="mt-3 text-sm font-medium">Generate a deploy key</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              On that deployment: Settings → Deploy Keys. Allow it to deploy
              code and to read and write environment variables, then copy the
              key.
            </p>
          </li>
          <li className="bg-background p-5">
            <span className="font-mono text-[11px] tracking-[0.12em] text-muted-foreground">
              03
            </span>
            <h2 className="mt-3 text-sm font-medium">Add it as a secret</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Settings → Secrets and variables → Actions → Secrets:{" "}
              <code className="font-mono text-[12px] text-foreground">
                CONVEX_DEPLOY_KEY
              </code>
              . The next deploy pushes the backend, creates its auth keys and
              points this page at the app.
            </p>
          </li>
        </ol>

        <p className="mt-6 max-w-2xl text-xs leading-relaxed text-muted-foreground">
          No local setup is involved: the deploy in GitHub Actions does all of
          it. If the backend already exists and was deployed elsewhere, point
          the build at its URL instead — the{" "}
          <code className="font-mono text-foreground">VITE_CONVEX_URL</code>{" "}
          repository variable, or{" "}
          <code className="font-mono text-foreground">convex-url.txt</code>{" "}
          committed in the repository.
        </p>
      </main>
    </div>
  );
}
