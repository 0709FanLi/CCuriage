import { env } from "@/shared/config/env";
import { ApiError, parse_error_payload } from "@/shared/api/errors";
import { useAuthStore } from "@/features/auth/store";
import { toast } from "@/components/ui/sonner";
import { AlertTriangle } from "lucide-react";
import { createElement } from "react";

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
const SERVER_ERROR_TOAST_WINDOW_MS = 5000;
let lastServerErrorToastAt = 0;

function notify_server_error_once() {
  const now = Date.now();
  if (now - lastServerErrorToastAt < SERVER_ERROR_TOAST_WINDOW_MS) return;
  lastServerErrorToastAt = now;
  toast.error("系统维护中，请稍后重试", {
    position: "top-center",
    icon: createElement(AlertTriangle, { className: "h-4 w-4 text-red-500" }),
  });
}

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
    if (response.status === 401 && Boolean(options.token)) {
      notify_auth_required();
    }
    const payload = await parse_error_payload(response);
    const is_server_error = response.status >= 500;
    if (is_server_error) {
      notify_server_error_once();
    }
    const detail = is_server_error ? "系统维护中，请稍后重试" : payload.detail;
    throw new ApiError({
      status: response.status,
      detail,
      code: payload.code,
      requestId: payload.requestId,
      retryable: payload.retryable,
    });
  }

  return (await response.json()) as T;
}

