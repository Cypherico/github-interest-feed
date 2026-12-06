import { Toaster } from "@/components/ui/sonner";
import { RequireAuth } from "@/components/RequireAuth";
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
    <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <div className="w-full max-w-md">
        <p className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
          Gitbook
        </p>
        <h1 className="mt-4 text-2xl font-semibold tracking-[-0.02em]">
          Connect the Convex backend
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          This build was published without a deployment URL. Set{" "}
          <code className="font-mono text-foreground">VITE_CONVEX_URL</code> as
          an Actions variable in the repository (the same value as{" "}
          <code className="font-mono text-foreground">VITE_CONVEX_URL</code> in
          <code className="font-mono text-foreground">.env.local</code>), then
          re-run the &ldquo;Deploy to GitHub Pages&rdquo; workflow.
        </p>
      </div>
    </main>
  );
}

function RouteErrorBoundary({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  return (
    <RootErrorBoundary key={location.pathname}>
      {children}
    </RootErrorBoundary>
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
