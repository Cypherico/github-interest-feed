import { useCallback, useEffect, useState } from "react";

/**
 * Thin REST client replacing the old Convex react hooks. Queries return
 * `undefined` while loading and `null` when there is nothing to show
 * (signed out, missing, or a failed fetch), matching the old `useQuery`
 * semantics the pages are written against.
 */
export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const message =
      body && typeof body.error === "string"
        ? body.error
        : `Request failed (${response.status})`;
    throw new Error(message);
  }
  return (await response.json()) as T;
}

const refetchers = new Set<() => void>();

/** Re-run every mounted query (after a mutation, like Convex reactivity). */
export function revalidateAll(): void {
  refetchers.forEach((refetch) => refetch());
}

/** GET a JSON endpoint; `null` path skips (the old `"skip"`). */
export function useApiQuery<T>(path: string | null): T | null | undefined {
  const [state, setState] = useState<{
    path: string | null;
    data: T | null | undefined;
  }>({ path, data: undefined });

  // Reset to loading while rendering the new path (the endorsed
  // "adjust state during render" pattern — no effect cascade).
  if (state.path !== path) {
    setState({ path, data: undefined });
  }

  useEffect(() => {
    if (path === null) return;
    let cancelled = false;
    let attempts = 0;
    const load = () => {
      if (cancelled) return;
      attempts += 1;
      apiFetch<T>(path)
        .then((result) => {
          if (!cancelled) setState({ path, data: result });
        })
        .catch(() => {
          if (cancelled) return;
          // One immediate retry; then treat as nothing-to-show.
          if (attempts < 2) {
            load();
            return;
          }
          setState({ path, data: null });
        });
    };
    load();
    refetchers.add(load);
    return () => {
      cancelled = true;
      refetchers.delete(load);
    };
  }, [path]);

  return state.data;
}

/**
 * POST/PUT/PATCH/DELETE a JSON endpoint. Resolves with the parsed body.
 * On success every mounted query refetches unless `revalidate: false`.
 */
export function useApiMutation<TBody, TRes>(
  path: string,
  method = "POST",
  opts?: { revalidate?: boolean },
): (body: TBody) => Promise<TRes> {
  const revalidate = opts?.revalidate !== false;
  return useCallback(
    async (body: TBody) => {
      const result = await apiFetch<TRes>(path, {
        method,
        body: JSON.stringify(body),
      });
      if (revalidate) revalidateAll();
      return result;
    },
    [path, method, revalidate],
  );
}
