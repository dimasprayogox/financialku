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

// Endpoints yang tidak boleh memicu refresh-retry: panggilan refresh itu
// sendiri, atau endpoint publik yang memang tidak butuh access token.
const NO_REFRESH_PATHS = ["/auth/refresh", "/auth/login", "/auth/register/verify-otp"];

function isRefreshableRequest(url: string): boolean {
  return !NO_REFRESH_PATHS.some((path) => url.includes(path));
}

// BASE_URL Vite selalu berakhiran "/" (default "/"). Tanpa basename di router,
// halaman login ada di `${BASE_URL}login`.
const LOGIN_PATH = `${import.meta.env.BASE_URL || "/"}login`.replace(/\/{2,}/g, "/");

// Redirect ke halaman login paling banyak sekali per load. Tanpa ini, beberapa
// request 401 yang gagal refresh bersamaan (atau loop reload) memicu
// location.assign berulang dan halaman terlihat "refresh terus".
let redirectingToLogin = false;

// Dipanggil setelah login sukses supaya 401 berikutnya di tab yang sama
// (tanpa reload) masih bisa memicu redirect.
export function resetLoginRedirect(): void {
  redirectingToLogin = false;
}

function redirectToLogin(): void {
  if (redirectingToLogin) return;
  redirectingToLogin = true;
  if (window.location.pathname === LOGIN_PATH) return;
  window.location.assign(LOGIN_PATH);
}

type RefreshResult = { token: string } | { reason: "rejected" | "unavailable" };
type RetriableConfig = AxiosRequestConfig & { _retried?: boolean };

let refreshing: Promise<RefreshResult> | null = null;

// Deduplicated refresh: concurrent 401s await the same in-flight request.
function refreshAccessToken(): Promise<RefreshResult> {
  if (refreshing) return refreshing;

  const refresh = tokenStore.getRefresh();
  if (!refresh) {
    // Tidak ada refresh token: sesi memang sudah tidak bisa dipulihkan.
    return Promise.resolve<RefreshResult>({ reason: "rejected" });
  }

  refreshing = axios
    .post<APIResponse<AuthTokens>>(`${baseURL}/auth/refresh`, { refresh_token: refresh })
    .then((res): RefreshResult => {
      const data = res.data?.data;
      if (!data?.token) return { reason: "rejected" };
      // Backend rotates the refresh token; persist the new pair.
      tokenStore.setTokens(data.token, data.refresh_token ?? refresh);
      return { token: data.token };
    })
    .catch((err: unknown): RefreshResult => {
      // Server menolak refresh token: sesi tidak bisa dipulihkan.
      // Error jaringan/CORS dianggap sementara supaya user tidak tiba-tiba logout.
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (status === 401 || status === 403) return { reason: "rejected" };
      return { reason: "unavailable" };
    })
    .finally(() => {
      refreshing = null;
    });

  return refreshing;
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<APIResponse<unknown>>) => {
    const original = error.config as RetriableConfig | undefined;
    const status = error.response?.status;
    const url = original?.url || "";

    if (status === 401 && original && !original._retried && isRefreshableRequest(url)) {
      original._retried = true;

      const result = await refreshAccessToken();
      if ("token" in result) {
        original.headers = { ...(original.headers || {}), Authorization: `Bearer ${result.token}` };
        return api.request(original as InternalAxiosRequestConfig);
      }

      if (result.reason === "rejected") {
        // Sesi benar-benar tidak bisa dipulihkan: bersihkan token lokal supaya
        // AuthProvider berhenti memanggil /auth/me dan redirect hanya sekali.
        tokenStore.clear();
        redirectToLogin();
      }
      // "unavailable" (jaringan/CORS): biarkan sesi apa adanya, jangan redirect
      // berulang. request yang gagal akan menampilkan pesan error di halaman.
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
