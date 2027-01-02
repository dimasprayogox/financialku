import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from "react";
import axios from "axios";
import { api, resetLoginRedirect, tokenStore } from "../services/api";
import type { APIResponse, User } from "../types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (token: string, refresh: string, user: User) => void;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => tokenStore.getUser());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!tokenStore.getAccess()) {
        tokenStore.clear();
        setLoading(false);
        return;
      }
      try {
        const res = await api.get<APIResponse<User>>("/auth/me");
        if (active) {
          setUser(res.data.data);
          tokenStore.setUser(res.data.data);
        }
      } catch (err) {
        // Hanya respon 401 yang berarti token tidak valid. Error jaringan tidak
        // boleh menghapus sesi (token mungkin masih berlaku saat online).
        const status = axios.isAxiosError(err) ? err.response?.status : undefined;
        if (status === 401) {
          tokenStore.clear();
          if (active) setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback((token: string, refresh: string, nextUser: User) => {
    tokenStore.setTokens(token, refresh);
    tokenStore.setUser(nextUser);
    resetLoginRedirect();
    setUser(nextUser);
  }, []);

  const logout = useCallback(async () => {
    const refresh = tokenStore.getRefresh();
    try {
      await api.post("/auth/logout", { refresh_token: refresh });
    } catch {
      // ponytail: logout must always clear local session, server revoke is best-effort
    }
    tokenStore.clear();
    setUser(null);
  }, []);

  const updateUser = useCallback((nextUser: User) => {
    tokenStore.setUser(nextUser);
    setUser(nextUser);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, logout, updateUser }),
    [user, loading, login, logout, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
