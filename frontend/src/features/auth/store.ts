import { create } from "zustand";
import { persist } from "zustand/middleware";

import { login_user, register_user, reset_password, send_email_code } from "@/features/auth/api";
import type {
  AuthTokenResponse,
  LoginRequest,
  RegisterRequest,
  ResetPasswordRequest,
  User,
} from "@/features/auth/types";

type AuthState = {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isSendingCode: boolean;
  isResetting: boolean;
  sendEmailCode: (args: { email: string; purpose?: string }) => Promise<{ message: string }>;
  register: (payload: RegisterRequest) => Promise<AuthTokenResponse>;
  login: (payload: LoginRequest) => Promise<AuthTokenResponse>;
  resetPassword: (payload: ResetPasswordRequest) => Promise<void>;
  logout: (options?: { redirect?: boolean }) => void;
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isLoading: false,
      isSendingCode: false,
      isResetting: false,
      async sendEmailCode(args) {
        set({ isSendingCode: true });
        try {
          return await send_email_code(args);
        } finally {
          set({ isSendingCode: false });
        }
      },
      async register(payload) {
        set({ isLoading: true });
        try {
          const data = await register_user(payload);
          // 注册成功后不自动登录：由用户在登录页手动输入密码完成登录
          return data;
        } finally {
          set({ isLoading: false });
        }
      },
      async login(payload) {
        set({ isLoading: true });
        try {
          const data = await login_user(payload);
          set({ user: data.user, token: data.access_token });
          return data;
        } finally {
          set({ isLoading: false });
        }
      },
      async resetPassword(payload) {
        set({ isResetting: true });
        try {
          await reset_password(payload);
        } finally {
          set({ isResetting: false });
        }
      },
      logout(options) {
        set({ user: null, token: null });
        if (options?.redirect) {
          if (typeof window !== "undefined") {
            window.location.href = "/video/topic";
          }
        }
      },
    }),
    {
      name: "ccuriage_auth",
      partialize: (state) => ({ user: state.user, token: state.token }),
    }
  )
);

