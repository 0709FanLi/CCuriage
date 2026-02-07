import { env } from "@/shared/config/env";
import { ApiError, parse_error_detail } from "@/shared/api/errors";
import { useAuthStore } from "@/features/auth/store";

export type RequestOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  token?: string;
};

function join_url(baseUrl: string, path: string): string {
  if (!baseUrl) return path;
  if (!path) return baseUrl;
  const base = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${base}${p}`;
}

const AUTH_REQUIRED_EVENT = "ccuriage:auth-required";
let lastAuthEventAt = 0;

function notify_auth_required() {
  const now = Date.now();
  if (now - lastAuthEventAt < 2000) return;
  lastAuthEventAt = now;
  try {
    useAuthStore.getState().logout();
  } catch {
    // ignore
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(AUTH_REQUIRED_EVENT));
  }
}

export async function request_json<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const url = join_url(env.apiBaseUrl, path);
  const headers = new Headers(options.headers);

  headers.set("Accept", "application/json");
  if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  if (options.token) {
    headers.set("Authorization", `Bearer ${options.token}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  if (!response.ok) {
    if (response.status === 401) {
      notify_auth_required();
    }
    const detail = await parse_error_detail(response);
    throw new ApiError({ status: response.status, detail });
  }

  return (await response.json()) as T;
}

