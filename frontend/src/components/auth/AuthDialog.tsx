import { useEffect, useMemo, useRef, useState } from "react";
import { Mail, Lock, ArrowRight, Sparkles, Eye, EyeOff, ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/sonner";
import { ApiError } from "@/shared/api/errors";
import { useAuthStore } from "@/features/auth/store";
import { useNavigate } from "react-router-dom";

interface AuthDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLoginSuccess?: () => void;
}

type AuthMode = "login" | "register";

export const AuthDialog = ({ open, onOpenChange, onLoginSuccess }: AuthDialogProps) => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<AuthMode>("login");
  const [showPassword, setShowPassword] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetShowPassword, setResetShowPassword] = useState(false);
  const { register, login, sendEmailCode, resetPassword, isLoading, isSendingCode, isResetting } =
    useAuthStore();

  // Form state
  const [email, setEmail] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [cooldownLeft, setCooldownLeft] = useState(0);

  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const emailCodeInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const confirmPasswordInputRef = useRef<HTMLInputElement | null>(null);

  type FieldKey = "email" | "emailCode" | "password" | "confirmPassword";
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});

  // Forgot password form state
  const [resetEmail, setResetEmail] = useState("");
  const [resetEmailCode, setResetEmailCode] = useState("");
  const [resetPasswordValue, setResetPasswordValue] = useState("");
  const [resetConfirmPassword, setResetConfirmPassword] = useState("");
  const [resetCooldownLeft, setResetCooldownLeft] = useState(0);
  const resetEmailInputRef = useRef<HTMLInputElement | null>(null);
  const resetEmailCodeInputRef = useRef<HTMLInputElement | null>(null);
  const resetPasswordInputRef = useRef<HTMLInputElement | null>(null);
  const resetConfirmPasswordInputRef = useRef<HTMLInputElement | null>(null);
  type ResetFieldKey = "email" | "emailCode" | "password" | "confirmPassword";
  const [resetFieldErrors, setResetFieldErrors] = useState<
    Partial<Record<ResetFieldKey, string>>
  >({});

  const reset_form = () => {
    setEmail("");
    setEmailCode("");
    setPassword("");
    setConfirmPassword("");
    setCooldownLeft(0);
    setFieldErrors({});
    setShowPassword(false);
  };

  const reset_forgot_form = () => {
    setResetEmail("");
    setResetEmailCode("");
    setResetPasswordValue("");
    setResetConfirmPassword("");
    setResetCooldownLeft(0);
    setResetFieldErrors({});
    setResetShowPassword(false);
  };

  const passwordHint = "至少8位，需包含字母+数字+特殊符号";
  const isStrongPassword = useMemo(() => {
    const hasAlpha = /[A-Za-z]/.test(password);
    const hasDigit = /\d/.test(password);
    const hasSpecial = /[^A-Za-z0-9]/.test(password);
    return password.length >= 8 && hasAlpha && hasDigit && hasSpecial;
  }, [password]);

  const isStrongResetPassword = useMemo(() => {
    const hasAlpha = /[A-Za-z]/.test(resetPasswordValue);
    const hasDigit = /\d/.test(resetPasswordValue);
    const hasSpecial = /[^A-Za-z0-9]/.test(resetPasswordValue);
    return resetPasswordValue.length >= 8 && hasAlpha && hasDigit && hasSpecial;
  }, [resetPasswordValue]);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = setInterval(() => setCooldownLeft((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldownLeft]);

  useEffect(() => {
    if (resetCooldownLeft <= 0) return;
    const timer = setInterval(() => setResetCooldownLeft((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(timer);
  }, [resetCooldownLeft]);

  useEffect(() => {
    // 每次打开弹窗，默认回到“登录”并清空表单，避免状态残留影响用户
    if (!open) return;
    setMode("login");
    reset_form();
  }, [open]);

  const is_email_valid = (value: string) => {
    // 轻量校验：避免过严导致合法邮箱被拒
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
  };

  const show_api_error = (detail: string) => {
    if (detail.includes("验证码已使用")) {
      toast.error(detail, { position: "top-center", style: { marginTop: "30vh" } });
      return;
    }
    toast.error(detail);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});

    const nextErrors: Partial<Record<FieldKey, string>> = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      nextErrors.email = "请输入邮箱";
    } else if (!is_email_valid(trimmedEmail)) {
      nextErrors.email = "请输入正确的邮箱格式";
    }

    try {
      if (mode === "register") {
        if (!emailCode.trim()) {
          nextErrors.emailCode = "请输入邮箱验证码";
        } else if (!/^\d{6}$/.test(emailCode.trim())) {
          nextErrors.emailCode = "请输入6位邮箱验证码";
        }

        if (!password) {
          nextErrors.password = "请输入密码";
        } else if (!isStrongPassword) {
          nextErrors.password = passwordHint;
        }

        if (!confirmPassword) {
          nextErrors.confirmPassword = "请再次输入密码";
        } else if (password && confirmPassword && password !== confirmPassword) {
          nextErrors.confirmPassword = "两次输入的密码不一致";
        }

        if (Object.keys(nextErrors).length > 0) {
          setFieldErrors(nextErrors);
          if (nextErrors.email) emailInputRef.current?.focus();
          else if (nextErrors.emailCode) emailCodeInputRef.current?.focus();
          else if (nextErrors.password) passwordInputRef.current?.focus();
          else if (nextErrors.confirmPassword) confirmPasswordInputRef.current?.focus();
          return;
        }

        if (!isStrongPassword) {
          toast.error(passwordHint);
          return;
        }
        if (password !== confirmPassword) {
          toast.error("两次输入的密码不一致");
          return;
        }
        if (!/^\d{6}$/.test(emailCode)) {
          toast.error("请输入6位邮箱验证码");
          return;
        }
        await register({
          email: trimmedEmail,
          email_code: emailCode,
          purpose: "register",
          password,
          confirm_password: confirmPassword,
        });
        toast.success("注册成功，请登录");
        // 注册成功后切换到登录，让用户手动输入密码登录
        setMode("login");
        setEmail(trimmedEmail);
        setEmailCode("");
        setPassword("");
        setConfirmPassword("");
        setCooldownLeft(0);
        setFieldErrors({});
        setShowPassword(false);
        // 让用户直接输入密码
        setTimeout(() => passwordInputRef.current?.focus(), 0);
      } else {
        if (!password) {
          setFieldErrors((prev) => ({ ...prev, password: "请输入密码" }));
          passwordInputRef.current?.focus();
          return;
        }
        if (!isStrongPassword) {
          setFieldErrors((prev) => ({ ...prev, password: passwordHint }));
          passwordInputRef.current?.focus();
          return;
        }
        if (!isStrongPassword) {
          toast.error(passwordHint);
          return;
        }
        await login({ email: trimmedEmail, password });
        toast.success("登录成功");
        if (onLoginSuccess) {
          onLoginSuccess();
        } else {
          navigate("/video/topic");
        }
        onOpenChange(false);
      }
    } catch (error) {
      if (error instanceof ApiError) {
        if (mode === "login" && error.status === 401) {
          setFieldErrors((prev) => ({ ...prev, password: "账号或密码错误" }));
          passwordInputRef.current?.focus();
          show_api_error("账号或密码错误");
          return;
        }
        show_api_error(error.detail);
      } else {
        toast.error("请求失败，请稍后重试");
      }
    }
  };

  const onSendCode = async () => {
    setFieldErrors((prev) => ({ ...prev, email: undefined }));
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFieldErrors((prev) => ({ ...prev, email: "请输入邮箱" }));
      emailInputRef.current?.focus();
      return;
    }
    if (!is_email_valid(trimmedEmail)) {
      setFieldErrors((prev) => ({ ...prev, email: "请输入正确的邮箱格式" }));
      emailInputRef.current?.focus();
      return;
    }
    try {
      const resp = await sendEmailCode({ email: trimmedEmail, purpose: "register" });
      if (resp.message?.includes("已发送")) {
        toast.success("验证码已发送到邮箱");
        setCooldownLeft(60);
      }
      emailCodeInputRef.current?.focus();
    } catch (error) {
      if (error instanceof ApiError) {
        show_api_error(error.detail);
      } else {
        toast.error("发送失败，请稍后重试");
      }
    }
  };

  const onSendResetCode = async () => {
    setResetFieldErrors((prev) => ({ ...prev, email: undefined }));
    const trimmedEmail = resetEmail.trim();
    if (!trimmedEmail) {
      setResetFieldErrors((prev) => ({ ...prev, email: "请输入邮箱" }));
      resetEmailInputRef.current?.focus();
      return;
    }
    if (!is_email_valid(trimmedEmail)) {
      setResetFieldErrors((prev) => ({ ...prev, email: "请输入正确的邮箱格式" }));
      resetEmailInputRef.current?.focus();
      return;
    }
    try {
      const resp = await sendEmailCode({ email: trimmedEmail, purpose: "reset_password" });
      if (resp.message?.includes("已发送")) {
        toast.success("验证码已发送到邮箱");
        setResetCooldownLeft(60);
        resetEmailCodeInputRef.current?.focus();
      }
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.detail.includes("未注册")) {
          setResetCooldownLeft(0);
          setResetFieldErrors((prev) => ({ ...prev, email: "该邮箱未注册" }));
          resetEmailInputRef.current?.focus();
        }
        show_api_error(error.detail);
      } else {
        toast.error("发送失败，请稍后重试");
      }
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetFieldErrors({});

    const nextErrors: Partial<Record<ResetFieldKey, string>> = {};
    const trimmedEmail = resetEmail.trim();

    if (!trimmedEmail) {
      nextErrors.email = "请输入邮箱";
    } else if (!is_email_valid(trimmedEmail)) {
      nextErrors.email = "请输入正确的邮箱格式";
    }

    if (!resetEmailCode.trim()) {
      nextErrors.emailCode = "请输入邮箱验证码";
    } else if (!/^\d{6}$/.test(resetEmailCode.trim())) {
      nextErrors.emailCode = "请输入6位邮箱验证码";
    }

    if (!resetPasswordValue) {
      nextErrors.password = "请输入新密码";
    } else if (!isStrongResetPassword) {
      nextErrors.password = passwordHint;
    }

    if (!resetConfirmPassword) {
      nextErrors.confirmPassword = "请再次输入新密码";
    } else if (resetPasswordValue && resetConfirmPassword && resetPasswordValue !== resetConfirmPassword) {
      nextErrors.confirmPassword = "两次输入的密码不一致";
    }

    if (Object.keys(nextErrors).length > 0) {
      setResetFieldErrors(nextErrors);
      if (nextErrors.email) resetEmailInputRef.current?.focus();
      else if (nextErrors.emailCode) resetEmailCodeInputRef.current?.focus();
      else if (nextErrors.password) resetPasswordInputRef.current?.focus();
      else if (nextErrors.confirmPassword) resetConfirmPasswordInputRef.current?.focus();
      return;
    }

    try {
      await resetPassword({
        email: trimmedEmail,
        email_code: resetEmailCode,
        purpose: "reset_password",
        password: resetPasswordValue,
        confirm_password: resetConfirmPassword,
      });
      toast.success("密码已重置，请使用新密码登录");
      setForgotOpen(false);
      setMode("login");
      setEmail(trimmedEmail);
      reset_forgot_form();
      setTimeout(() => passwordInputRef.current?.focus(), 0);
    } catch (error) {
      if (error instanceof ApiError) {
        show_api_error(error.detail);
      } else {
        toast.error("重置失败，请稍后重试");
      }
    }
  };

  const toggleMode = () => {
    setMode(mode === "login" ? "register" : "login");
    reset_form();
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md p-0 overflow-hidden bg-background/95 backdrop-blur-xl border-border/50">
        {/* Header with gradient background */}
        <div className="relative px-6 pt-8 pb-6 bg-gradient-to-br from-primary/10 via-accent/5 to-purple-500/10">
          <div className="absolute inset-0 overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/20 blur-3xl rounded-full" />
            <div className="absolute bottom-0 left-0 w-24 h-24 bg-accent/20 blur-2xl rounded-full" />
          </div>
          
          <DialogHeader className="relative z-10">
            <div className="flex items-center justify-center gap-2 mb-3">
              <div className="w-10 h-10 rounded-xl gradient-brand flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-primary-foreground" />
              </div>
            </div>
            <DialogTitle className="text-2xl font-bold text-center">
              {mode === "login" ? "欢迎回来" : "创建账户"}
            </DialogTitle>
            <p className="text-center text-muted-foreground text-sm mt-1">
              {mode === "login" 
                ? "登录以继续您的AI创作之旅" 
                : "注册开启医疗健康内容创作"}
            </p>
          </DialogHeader>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="px-6 pb-6 space-y-4"
          data-testid="auth-form"
        >

          {/* Email field */}
          <div className="space-y-2">
            <Label htmlFor="email" className="text-sm font-medium">
              邮箱
            </Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                id="email"
                type="email"
                placeholder="请输入邮箱地址"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }}
                className={cn(
                  "pl-10 h-11 bg-muted/30 border-border/50 focus:border-primary/50",
                  fieldErrors.email ? "border-destructive focus:border-destructive" : "",
                )}
                data-testid="auth-email"
                ref={emailInputRef}
              />
            </div>
            {fieldErrors.email && <div className="text-xs text-destructive">{fieldErrors.email}</div>}
          </div>

          {/* Email code - only for register */}
          {mode === "register" && (
            <div className="space-y-2">
              <Label htmlFor="email_code" className="text-sm font-medium">
                邮箱验证码
              </Label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <ShieldCheck className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    id="email_code"
                    inputMode="numeric"
                    placeholder="6位验证码"
                    value={emailCode}
                    onChange={(e) => {
                      setEmailCode(e.target.value.replace(/[^\d]/g, "").slice(0, 6));
                      setFieldErrors((prev) => ({ ...prev, emailCode: undefined }));
                    }}
                    className={cn(
                      "pl-10 h-11 bg-muted/30 border-border/50 focus:border-primary/50",
                      fieldErrors.emailCode ? "border-destructive focus:border-destructive" : "",
                    )}
                    data-testid="auth-email-code"
                    ref={emailCodeInputRef}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 whitespace-nowrap"
                  onClick={onSendCode}
                  disabled={isSendingCode || cooldownLeft > 0}
                  data-testid="auth-send-code"
                >
                  {isSendingCode ? (
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-foreground/20 border-t-foreground rounded-full animate-spin" />
                      <span>发送中...</span>
                    </div>
                  ) : cooldownLeft > 0 ? (
                    `重新发送(${cooldownLeft}s)`
                  ) : (
                    "发送验证码"
                  )}
                </Button>
              </div>
              {fieldErrors.emailCode && (
                <div className="text-xs text-destructive">{fieldErrors.emailCode}</div>
              )}
              <div className="text-xs text-muted-foreground">
                验证码有效期以邮件为准；如未收到请检查垃圾箱。
              </div>
            </div>
          )}

          {/* Password field */}
          <div className="space-y-2">
            <Label htmlFor="password" className="text-sm font-medium">
              密码
            </Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder={passwordHint}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }}
                className={cn(
                  "pl-10 pr-10 h-11 bg-muted/30 border-border/50 focus:border-primary/50",
                  fieldErrors.password ? "border-destructive focus:border-destructive" : "",
                )}
                data-testid="auth-password"
                ref={passwordInputRef}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {fieldErrors.password ? (
              <div className="text-xs text-destructive">{fieldErrors.password}</div>
            ) : (
              <div className={cn("text-xs", isStrongPassword ? "text-muted-foreground" : "text-destructive")}>
                {passwordHint}
              </div>
            )}
          </div>

          {/* Confirm password - only for register */}
          {mode === "register" && (
            <div className="space-y-2">
              <Label htmlFor="confirm_password" className="text-sm font-medium">
                确认密码
              </Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="confirm_password"
                  type={showPassword ? "text" : "password"}
                  placeholder="请再次输入密码"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                  }}
                  className={cn(
                    "pl-10 pr-10 h-11 bg-muted/30 border-border/50 focus:border-primary/50",
                    fieldErrors.confirmPassword ? "border-destructive focus:border-destructive" : "",
                  )}
                  data-testid="auth-confirm-password"
                  ref={confirmPasswordInputRef}
                />
              </div>
              {fieldErrors.confirmPassword ? (
                <div className="text-xs text-destructive">{fieldErrors.confirmPassword}</div>
              ) : (
                confirmPassword &&
                password !== confirmPassword && (
                  <div className="text-xs text-destructive">两次输入的密码不一致</div>
                )
              )}
            </div>
          )}

          {/* Forgot password link - only for login */}
          {mode === "login" && (
            <div className="flex justify-end">
              <button
                type="button"
                className="text-xs text-muted-foreground hover:text-primary transition-colors"
                onClick={() => {
                  reset_forgot_form();
                  setForgotOpen(true);
                  setTimeout(() => resetEmailInputRef.current?.focus(), 0);
                }}
              >
                忘记密码？
              </button>
            </div>
          )}

          {/* Submit button */}
          <Button
            type="submit"
            disabled={isLoading}
            className={cn(
              "w-full h-11 gradient-brand text-primary-foreground font-medium",
              "hover:opacity-90 transition-opacity",
              "disabled:opacity-50"
            )}
            data-testid="auth-submit"
          >
            {isLoading ? (
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>处理中...</span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span>{mode === "login" ? "登录" : "注册"}</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            )}
          </Button>

          {/* Toggle mode */}
          <div className="text-center text-sm">
            <span className="text-muted-foreground">
              {mode === "login" ? "还没有账户？" : "已有账户？"}
            </span>
            <button
              type="button"
              onClick={toggleMode}
              className="ml-1 text-primary hover:underline font-medium"
            >
              {mode === "login" ? "立即注册" : "立即登录"}
            </button>
          </div>
        </form>
        </DialogContent>
      </Dialog>

      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent className="sm:max-w-md p-0 overflow-hidden bg-background/95 backdrop-blur-xl border-border/50">
        <div className="relative px-6 pt-8 pb-6 bg-gradient-to-br from-primary/10 via-accent/5 to-purple-500/10">
          <div className="absolute inset-0 overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/20 blur-3xl rounded-full" />
            <div className="absolute bottom-0 left-0 w-24 h-24 bg-accent/20 blur-2xl rounded-full" />
          </div>

          <DialogHeader className="relative z-10">
            <div className="flex items-center justify-center gap-2 mb-3">
              <div className="w-10 h-10 rounded-xl gradient-brand flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-primary-foreground" />
              </div>
            </div>
            <DialogTitle className="text-2xl font-bold text-center">重置密码</DialogTitle>
            <p className="text-center text-muted-foreground text-sm mt-1">
              通过邮箱验证码设置新密码
            </p>
          </DialogHeader>
        </div>

        <form onSubmit={handleResetSubmit} noValidate className="px-6 pb-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="reset_email" className="text-sm font-medium">
              邮箱
            </Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                id="reset_email"
                type="email"
                placeholder="请输入邮箱地址"
                value={resetEmail}
                onChange={(e) => {
                  setResetEmail(e.target.value);
                  setResetFieldErrors((prev) => ({ ...prev, email: undefined }));
                }}
                className={cn(
                  "pl-10 h-11 bg-muted/30 border-border/50 focus:border-primary/50",
                  resetFieldErrors.email ? "border-destructive focus:border-destructive" : "",
                )}
                ref={resetEmailInputRef}
              />
            </div>
            {resetFieldErrors.email && (
              <div className="text-xs text-destructive">{resetFieldErrors.email}</div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="reset_email_code" className="text-sm font-medium">
              邮箱验证码
            </Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <ShieldCheck className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="reset_email_code"
                  inputMode="numeric"
                  placeholder="6位验证码"
                  value={resetEmailCode}
                  onChange={(e) => {
                    setResetEmailCode(e.target.value.replace(/[^\d]/g, "").slice(0, 6));
                    setResetFieldErrors((prev) => ({ ...prev, emailCode: undefined }));
                  }}
                  className={cn(
                    "pl-10 h-11 bg-muted/30 border-border/50 focus:border-primary/50",
                    resetFieldErrors.emailCode ? "border-destructive focus:border-destructive" : "",
                  )}
                  ref={resetEmailCodeInputRef}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                className="h-11 whitespace-nowrap"
                onClick={onSendResetCode}
                disabled={isSendingCode || resetCooldownLeft > 0}
              >
                {isSendingCode ? (
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-foreground/20 border-t-foreground rounded-full animate-spin" />
                    <span>发送中...</span>
                  </div>
                ) : resetCooldownLeft > 0 ? (
                  `重新发送(${resetCooldownLeft}s)`
                ) : (
                  "发送验证码"
                )}
              </Button>
            </div>
            {resetFieldErrors.emailCode && (
              <div className="text-xs text-destructive">{resetFieldErrors.emailCode}</div>
            )}
            <div className="text-xs text-muted-foreground">
              验证码有效期以邮件为准；如未收到请检查垃圾箱。
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="reset_password" className="text-sm font-medium">
              新密码
            </Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                id="reset_password"
                type={resetShowPassword ? "text" : "password"}
                placeholder={passwordHint}
                value={resetPasswordValue}
                onChange={(e) => {
                  setResetPasswordValue(e.target.value);
                  setResetFieldErrors((prev) => ({ ...prev, password: undefined }));
                }}
                className={cn(
                  "pl-10 pr-10 h-11 bg-muted/30 border-border/50 focus:border-primary/50",
                  resetFieldErrors.password ? "border-destructive focus:border-destructive" : "",
                )}
                ref={resetPasswordInputRef}
              />
              <button
                type="button"
                onClick={() => setResetShowPassword(!resetShowPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              >
                {resetShowPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {resetFieldErrors.password ? (
              <div className="text-xs text-destructive">{resetFieldErrors.password}</div>
            ) : (
              <div className={cn("text-xs", isStrongResetPassword ? "text-muted-foreground" : "text-destructive")}>
                {passwordHint}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="reset_confirm_password" className="text-sm font-medium">
              确认新密码
            </Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                id="reset_confirm_password"
                type={resetShowPassword ? "text" : "password"}
                placeholder="请再次输入新密码"
                value={resetConfirmPassword}
                onChange={(e) => {
                  setResetConfirmPassword(e.target.value);
                  setResetFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                }}
                className={cn(
                  "pl-10 pr-10 h-11 bg-muted/30 border-border/50 focus:border-primary/50",
                  resetFieldErrors.confirmPassword ? "border-destructive focus:border-destructive" : "",
                )}
                ref={resetConfirmPasswordInputRef}
              />
            </div>
            {resetFieldErrors.confirmPassword ? (
              <div className="text-xs text-destructive">{resetFieldErrors.confirmPassword}</div>
            ) : (
              resetConfirmPassword &&
              resetPasswordValue !== resetConfirmPassword && (
                <div className="text-xs text-destructive">两次输入的密码不一致</div>
              )
            )}
          </div>

          <Button
            type="submit"
            disabled={isResetting}
            className={cn(
              "w-full h-11 gradient-brand text-primary-foreground font-medium",
              "hover:opacity-90 transition-opacity",
              "disabled:opacity-50"
            )}
          >
            {isResetting ? (
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>处理中...</span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span>重置密码</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            )}
          </Button>
        </form>
        </DialogContent>
      </Dialog>
    </>
  );
};
