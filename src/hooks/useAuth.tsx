import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { ApiUser } from "@/lib/types";

interface AuthState {
  user: ApiUser | null;
  loading: boolean;
}

const STORAGE_KEY = "spraylog-user";

/** The last known user, so a returning visitor sees the app before the server has answered. */
// eslint-disable-next-line react-refresh/only-export-components
export function rememberedUser(): ApiUser | null {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
  } catch {
    return null;
  }
}

function remember(user: ApiUser | null) {
  try {
    if (user) localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // storage unavailable (private mode): the session cookie still works
  }
}

const AuthContext = createContext<AuthState>({ user: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>(() => {
    const user = rememberedUser();
    return { user, loading: !user };
  });

  useEffect(() => {
    let active = true;
    const apply = (user: ApiUser | null) => {
      remember(user);
      if (!user) queryClient.clear();
      setState({ user, loading: false });
    };
    api
      .getUser()
      .then((user) => active && apply(user))
      // Offline or server hiccup: keep showing what we have instead of signing out.
      .catch(() => active && setState((s) => ({ ...s, loading: false })));
    const off = api.onAuthChange(apply);
    return () => {
      active = false;
      off();
    };
  }, [queryClient]);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
