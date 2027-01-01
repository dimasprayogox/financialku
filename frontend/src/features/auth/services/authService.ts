import { api } from "../../../services/api";
import type { APIResponse, AuthTokens, User } from "../../../types";

export async function requestRegisterOTP(input: { name: string; email: string; password: string; confirm_password: string }) {
  await api.post<APIResponse<null>>("/auth/register/request-otp", input);
}

export async function verifyRegisterOTP(input: { email: string; code: string }): Promise<User> {
  const res = await api.post<APIResponse<User>>("/auth/register/verify-otp", input);
  return res.data.data;
}

export async function requestLoginOTP(input: { email: string; password: string }) {
  await api.post<APIResponse<null>>("/auth/login/request-otp", input);
}

export async function verifyLoginOTP(input: { email: string; code: string }): Promise<AuthTokens> {
  const res = await api.post<APIResponse<AuthTokens>>("/auth/login/verify-otp", input);
  return res.data.data;
}

export async function requestPasswordReset(email: string) {
  await api.post<APIResponse<null>>("/auth/forgot-password", { email });
}

export async function resetPassword(input: { email: string; code: string; new_password: string; confirm_password: string }) {
  await api.post<APIResponse<null>>("/auth/reset-password", input);
}

export async function updateProfile(input: { name: string; email: string; payday_day: number }): Promise<User> {
  const res = await api.put<APIResponse<User>>("/auth/me", input);
  return res.data.data;
}
