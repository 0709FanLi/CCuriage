import { request_json } from "@/shared/api/client";
import type {
  AuthTokenResponse,
  LoginRequest,
  PasswordResetResponse,
  RegisterRequest,
  ResetPasswordRequest,
} from "@/features/auth/types";
import type { User } from "@/features/auth/types";

export async function send_email_code(payload: { email: string; purpose?: string }): Promise<{ message: string }> {
  return await request_json<{ message: string }>("/auth/email/code", {
    method: "POST",
    body: { email: payload.email, purpose: payload.purpose ?? "register" },
  });
}

export async function register_user(payload: RegisterRequest): Promise<AuthTokenResponse> {
  return await request_json<AuthTokenResponse>("/auth/register", { method: "POST", body: payload });
}

export async function login_user(payload: LoginRequest): Promise<AuthTokenResponse> {
  return await request_json<AuthTokenResponse>("/auth/login", { method: "POST", body: payload });
}

export async function reset_password(payload: ResetPasswordRequest): Promise<PasswordResetResponse> {
  return await request_json<PasswordResetResponse>("/auth/password/reset", {
    method: "POST",
    body: payload,
  });
}

export async function get_auth_me(token: string): Promise<User> {
  return await request_json<User>("/auth/me", { token });
}

