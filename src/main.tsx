import { Toaster } from "@/components/ui/sonner";
import { RequireAuth } from "@/components/RequireAuth";
import { Wordmark } from "@/components/wordmark";
import { VlyToolbar } from "../vly-toolbar-readonly.tsx";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { ConvexReactClient } from "convex/react";
import React, { StrictMode, useEffect, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes, useLocation } from "react-router";
import "./index.css";

// Lazy load route components for better code splitting
const Landing = lazy(() => import("./pages/Landing.tsx"));
const AuthPage = lazy(() => import("./pages/Auth.tsx"));
const Feed = lazy(() => import("./pages/Feed.tsx"));
const Dashboard = lazy(() => import("./pages/Dashboard.tsx"));
const Collections = lazy(() => import("./pages/Collections.tsx"));
const SharedCollection = lazy(() => import("./pages/SharedCollection.tsx"));
const Profile = lazy(() => import("./pages/Profile.tsx"));
const Wrapped = lazy(() => import("./pages/Wrapped.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));

// Simple loading fallback for route transitions
function RouteLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-pulse text-muted-foreground">Loading...</div>
    </div>
  );
}

/** Silent error boundary — if VlyToolbar crashes it renders nothing instead of
 *  crashing the whole app (e.g. hook errors in the browser runtime). */
class ToolbarErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err: Error) {
    console.warn("[VlyToolbar] Caught error, toolbar disabled:", err.message);
  }
  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

/** Hard guard so runtime errors never leave the preview as a blank page. */
class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string; stack: string }
> {
  state = { hasError: false, message: "", stack: "" };
  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error.message || "Unknown runtime error",
      stack: error.stack || "",
    };
  }
  componentDidCatch(err: Error) {
    console.error("[Preview] Root crash:", err);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground p-6">
          <div className="max-w-lg text-center">
            <p className="text-sm font-semibold">Preview runtime error</p>
            <p className="mt-2 text-xs text-muted-foreground break-words">
              {this.state.message}
            </p>
            {this.state.stack && (
              <pre className="mt-3 text-left text-[10px] leading-4 text-muted-foreground/80 max-h-40 overflow-auto rounded border border-border/60 p-2">
                {this.state.stack}
              </pre>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-md border border-border px-3 py-2 text-sm hover:bg-accent"
            >
              Reload app
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// A static build (GitHub Pages) has no .env.local, so the deployment URL is
// passed in from CI. Without it there is no backend to talk to, so show how to
// finish setup instead of crashing on the first paint.
const convexUrl = import.meta.env.VITE_CONVEX_URL as string | undefined;
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;

function MissingBackend() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between gap-4 px-6">
          <Wordmark />
          <span className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
            GitHub Pages
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-6 pt-16 pb-20 sm:pt-24">
        <p className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
          Preview build · backend not connected
        </p>
        <h1 className="mt-5 max-w-xl text-3xl font-semibold tracking-[-0.025em] text-balance sm:text-4xl">
          This site is live. The feed needs its backend.
        </h1>
        <p className="mt-5 max-w-xl text-sm leading-relaxed text-muted-foreground">
          Gitbook&rsquo;s projects, accounts and ratings live in Convex, a
          separate cloud backend. This build was published without its
          deployment URL, so the page loads but the feed cannot.
        </p>

        <ol className="mt-10 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2">
          <li className="bg-background p-5">
            <span className="font-mono text-[11px] tracking-[0.12em] text-muted-foreground">
              01
            </span>
            <h2 className="mt-3 text-sm font-medium">
              Copy the deployment URL
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              In your Convex dashboard, open the project and copy Settings →
              Deployment URL. It looks like:
            </p>
            <code className="mt-2 block truncate font-mono text-[12px] text-foreground">
              https://name.convex.cloud
            </code>
          </li>
          <li className="bg-background p-5">
            <span className="font-mono text-[11px] tracking-[0.12em] text-muted-foreground">
              02
            </span>
            <h2 className="mt-3 text-sm font-medium">Commit it here</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Paste it into{" "}
              <code className="font-mono text-[12px] text-foreground">
                convex-url.txt
              </code>{" "}
              in this repository and commit. The deploy runs by itself — no
              local setup.
            </p>
          </li>
        </ol>

        <p className="mt-6 max-w-xl text-xs leading-relaxed text-muted-foreground">
          The <code className="font-mono text-foreground">VITE_CONVEX_URL</code>{" "}
          repository variable works too and wins if both are set. The URL is
          public — it ships in the JavaScript bundle — so committing it is fine.
        </p>
      </main>
    </div>
  );
}

function RouteErrorBoundary({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  return (
    <RootErrorBoundary key={location.pathname}>{children}</RootErrorBoundary>
  );
}

function RouteSyncer() {
  const location = useLocation();
  useEffect(() => {
    window.parent.postMessage(
      { type: "iframe-route-change", path: location.pathname },
      "*",
    );
  }, [location.pathname]);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.data?.type === "navigate") {
        if (event.data.direction === "back") window.history.back();
        if (event.data.direction === "forward") window.history.forward();
      }
    }
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  return null;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RootErrorBoundary>
      <ToolbarErrorBoundary>
        <VlyToolbar />
      </ToolbarErrorBoundary>
      {convex ? (
        <ConvexAuthProvider client={convex}>
          <BrowserRouter basename={import.meta.env.BASE_URL}>
            <RouteSyncer />
            <RouteErrorBoundary>
              <Suspense fallback={<RouteLoading />}>
                <Routes>
                  <Route path="/" element={<Landing />} />
                  <Route
                    path="/auth"
                    element={<AuthPage redirectAfterAuth="/feed" />}
                  />
                  <Route
                    path="/feed"
                    element={
                      <RequireAuth
                        title="Sign in to open your feed"
                        description="Your discovery feed is built from your own ratings."
                      >
                        <Feed />
                      </RequireAuth>
                    }
                  />
                  <Route
                    path="/dashboard"
                    element={
                      <RequireAuth
                        title="Sign in to open your dashboard"
                        description="Your totals, your library and the topics steering your feed live here."
                      >
                        <Dashboard />
                      </RequireAuth>
                    }
                  />
                  <Route
                    path="/collections"
                    element={
                      <RequireAuth
                        title="Sign in to see your collections"
                        description="Curated shelves of projects, shareable by link."
                      >
                        <Collections />
                      </RequireAuth>
                    }
                  />
                  <Route
                    path="/wrapped"
                    element={
                      <RequireAuth
                        title="Sign in to see your year"
                        description="Your ratings, your taste, in review."
                      >
                        <Wrapped />
                      </RequireAuth>
                    }
                  />
                  <Route
                    path="/c/:collectionId"
                    element={<SharedCollection />}
                  />
                  <Route path="/u/:userId" element={<Profile />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
            </RouteErrorBoundary>
          </BrowserRouter>
          <Toaster />
        </ConvexAuthProvider>
      ) : (
        <MissingBackend />
      )}
    </RootErrorBoundary>
  </StrictMode>,
);
