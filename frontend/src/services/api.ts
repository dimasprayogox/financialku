import axios, { AxiosError, AxiosRequestConfig, InternalAxiosRequestConfig } from "axios";
import type { APIResponse, AuthTokens } from "../types";

const baseURL = import.meta.env.VITE_API_BASE_URL || "/api/v1";

const ACCESS_KEY = "financialku.token";
const REFRESH_KEY = "financialku.refresh_token";
const USER_KEY = "financialku.user";

export const tokenStore = {
  getAccess: () => localStorage.getItem(ACCESS_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_KEY),
  getUser: () => {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },
  setTokens: (token: string, refresh: string) => {
    localStorage.setItem(ACCESS_KEY, token);
    localStorage.setItem(REFRESH_KEY, refresh);
  },
  setUser: (user: unknown) => {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  clear: () => {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem(USER_KEY);
  },
};

export const api = axios.create({ baseURL, headers: { "Content-Type": "application/json" } });

api.interceptors.request.use((config) => {
  const token = tokenStore.getAccess();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Endpoints that must never trigger a refresh-retry loop: they either are the
// refresh call itself or require a token that is already invalid.
const NO_REFRESH_PATHS = ["/auth/refresh", "/auth/login", "/auth/register/verify-otp"];

function isRefreshableRequest(url: string): boolean {
  return !NO_REFRESH_PATHS.some((path) => url.includes(path));
}

let refreshing: Promise<string | null> | null = null;

// Deduplicated refresh: concurrent 401s await the same in-flight request.
function refreshAccessToken(): Promise<string | null> {
  if (refreshing) return refreshing;

  const refresh = tokenStore.getRefresh();
  if (!refresh) {
    return Promise.resolve(null);
  }

  refreshing = axios
    .post<APIResponse<AuthTokens>>(`${baseURL}/auth/refresh`, { refresh_token: refresh })
    .then((res) => {
      const data = res.data?.data;
      if (!data?.token) return null;
      // Backend rotates the refresh token; persist the new pair.
      tokenStore.setTokens(data.token, data.refresh_token ?? refresh);
      return data.token;
    })
    .catch((err: unknown) => {
      // Only drop the session when the server actually rejected the refresh token.
      // A network hiccup should not sign the user out.
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (status === 401 || status === 403) {
        tokenStore.clear();
      }
      return null;
    })
    .finally(() => {
      refreshing = null;
    });

  return refreshing;
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<APIResponse<unknown>>) => {
    const original = error.config as (AxiosRequestConfig & { _retried?: boolean }) | undefined;
    const status = error.response?.status;
    const url = original?.url || "";

    if (status === 401 && original && !original._retried && isRefreshableRequest(url)) {
      original._retried = true;

      const token = await refreshAccessToken();
      if (token) {
        original.headers = { ...(original.headers || {}), Authorization: `Bearer ${token}` };
        return api.request(original as InternalAxiosRequestConfig);
      }

      // Refresh failed: session is gone. Send the user back to login.
      if (window.location.pathname !== "/login") {
        window.location.assign("/login");
      }
    }

    return Promise.reject(error);
  },
);

export function getErrorMessage(error: unknown, fallback = "Terjadi kesalahan. Coba lagi."): string {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as APIResponse<unknown> | undefined;
    if (body?.errors) {
      const first = Object.values(body.errors)[0];
      if (first) return first;
    }
    if (body?.message) return body.message;
    if (!error.response) return "Tidak dapat terhubung ke server. Periksa koneksi Anda.";
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function getFieldErrors(error: unknown): Record<string, string> {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as APIResponse<unknown> | undefined;
    return body?.errors ?? {};
  }
  return {};
}
