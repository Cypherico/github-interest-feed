import { useCallback, useEffect, useState } from "react";

import { apiFetch } from "@/lib/api";

export interface SessionUser {
  _id: string;
  name: string | null;
  email: string | null;
  isAnonymous: boolean;
}

export function useAuth() {
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ user: SessionUser | null }>("/api/auth/me")
      .then((result) => {
        if (!cancelled) setUser(result.user);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (provider: string, formData?: FormData) => {
    if (provider === "anonymous") {
      const result = await apiFetch<{ user: SessionUser }>("/api/auth/guest", {
        method: "POST",
        body: JSON.stringify({}),
      });
      setUser(result.user);
      return;
    }
    if (provider === "email-otp" && formData) {
      const email = String(formData.get("email") ?? "");
      const code = formData.get("code");
      if (code) {
        const result = await apiFetch<{ user: SessionUser }>(
          "/api/auth/verify",
          {
            method: "POST",
            body: JSON.stringify({ email, code: String(code) }),
          },
        );
        setUser(result.user);
        return;
      }
      await apiFetch<{ ok: boolean }>("/api/auth/email", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      return;
    }
    throw new Error(`Unknown sign-in method: ${provider}`);
  }, []);

  const signOut = useCallback(async () => {
    await apiFetch<{ ok: boolean }>("/api/auth/logout", {
      method: "POST",
      body: JSON.stringify({}),
    });
    setUser(null);
  }, []);

  return {
    isLoading: user === undefined,
    isAuthenticated: user !== undefined && user !== null,
    user: user ?? null,
    signIn,
    signOut,
  };
}
