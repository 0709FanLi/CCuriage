export type User = {
  id: number;
  email: string;
  is_admin: boolean;
};

export type RegisterRequest = {
  email: string;
  email_code: string;
  purpose?: string;
  password: string;
  confirm_password: string;
};

export type LoginRequest = {
  email: string;
  password: string;
};

export type ResetPasswordRequest = {
  email: string;
  email_code: string;
  purpose?: string;
  password: string;
  confirm_password: string;
};

export type PasswordResetResponse = {
  message: string;
};

export type AuthTokenResponse = {
  access_token: string;
  token_type: "bearer";
  user: User;
};

