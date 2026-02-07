import { useEffect, useRef, useState } from "react";
import { Video, Image, Sparkles, Zap, Brain, ArrowRight } from "lucide-react";
import { Logo } from "@/components/Logo";
import { UserAvatar } from "@/components/UserAvatar";
import { AuthDialog } from "@/components/auth/AuthDialog";
import { useWorkflow } from "@/context/WorkflowContext";
import { FloatingParticles } from "@/components/ui/FloatingParticles";
import { GlowingOrb } from "@/components/ui/GlowingOrb";
import { LoginRequiredDialog } from "@/components/auth/LoginRequiredDialog";
import { useAuthStore } from "@/features/auth/store";
import { useLocation, useNavigate } from "react-router-dom";
import { get_auth_me } from "@/features/auth/api";

export const HeroSection = () => {
  const { setCreationType } = useWorkflow();
  const [authOpen, setAuthOpen] = useState(false);
  const [loginPromptOpen, setLoginPromptOpen] = useState(false);
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const isLoggedIn = Boolean(useAuthStore((s) => s.user && s.token));
  const logout = useAuthStore((s) => s.logout);
  const current_token = useAuthStore((s) => s.token);
  const handledFromRef = useRef(false);

  const require_login_then = (path: string) => {
    if (isLoggedIn) {
      navigate(path);
      return;
    }
    setPendingPath(path);
    setLoginPromptOpen(true);
  };

  const require_login_then_video_workflow = () => {
    if (!isLoggedIn) {
      setPendingPath("__workflow_video__");
      setAuthOpen(true);
      return;
    }
    // Verify token is still valid; if not, force re-login.
    void (async () => {
      try {
        if (!current_token) throw new Error("Missing token");
        await get_auth_me(current_token);
        setCreationType("video");
        navigate("/video/topic");
      } catch {
        logout();
        setPendingPath("__workflow_video__");
        setAuthOpen(true);
      }
    })();
  };

  const require_login_then_image_workflow = () => {
    if (!isLoggedIn) {
      setPendingPath("__workflow_image__");
      setAuthOpen(true);
      return;
    }
    void (async () => {
      try {
        if (!current_token) throw new Error("Missing token");
        await get_auth_me(current_token);
        setCreationType("image");
        navigate("/image/topic");
      } catch {
        logout();
        setPendingPath("__workflow_image__");
        setAuthOpen(true);
      }
    })();
  };

  useEffect(() => {
    const from = (location.state as any)?.from as string | undefined;
    if (!from) return;
    if (handledFromRef.current) return;
    if (!from.startsWith("/history") && !from.startsWith("/image")) return;
    if (isLoggedIn) return;
    handledFromRef.current = true;
    setPendingPath(from);
    setLoginPromptOpen(true);
  }, [isLoggedIn, location.state]);

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-background via-background to-primary/5 relative overflow-hidden">
      {/* Background Effects */}
      <FloatingParticles />
      <GlowingOrb color="primary" size="xl" className="top-[-10%] right-[-10%]" />
      <GlowingOrb color="accent" size="lg" className="bottom-[-5%] left-[-5%]" />
      <GlowingOrb color="purple" size="md" className="top-[40%] left-[10%]" />

      {/* Header with Logo and Avatar */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-background/50 backdrop-blur-xl border-b border-border/30">
        <div className="container mx-auto px-4 md:px-5 py-3 flex items-center justify-between">
          <Logo size="sm" />
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-gradient-to-r from-primary/15 to-accent/15 border border-border/50 shadow-md">
              <Brain className="w-4 h-4 text-primary" />
              <span className="text-sm font-semibold text-primary">AI 驱动</span>
            </div>
            <UserAvatar
              size="sm"
              onLoginClick={() => setAuthOpen(true)}
              onHistoryClick={() => require_login_then("/history")}
            />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center px-4 md:px-5 relative z-10 pt-24 pb-8">
        <div className="text-center max-w-5xl mx-auto w-full">
          {/* AI Badge */}
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-gradient-to-r from-primary/15 via-accent/10 to-purple-500/10 border border-border/40 shadow-sm mb-6 animate-fade-in">
            <Sparkles className="w-4 h-4 text-primary" />
            <span className="text-sm font-medium bg-gradient-to-r from-primary via-accent to-purple-500 bg-clip-text text-transparent">
              医疗健康 AI 合规内容创作平台
            </span>
            <Sparkles className="w-4 h-4 text-accent" />
          </div>

          {/* Logo */}
          <div className="mb-6 flex justify-center animate-fade-in" style={{ animationDelay: "100ms" }}>
            <Logo size="md" />
          </div>

          {/* Slogan */}
          <p
            className="text-lg md:text-xl lg:text-2xl text-muted-foreground mb-10 leading-relaxed font-light animate-fade-in"
            style={{ animationDelay: "200ms" }}
          >
            让每一次触达，都始于
            <span className="relative mx-1">
              <span className="text-gradient font-semibold">合规</span>
              <span className="absolute -bottom-1 left-0 right-0 h-0.5 bg-gradient-to-r from-primary to-accent rounded-full" />
            </span>
            ，终于
            <span className="relative mx-1">
              <span className="text-gradient font-semibold">信任</span>
              <span className="absolute -bottom-1 left-0 right-0 h-0.5 bg-gradient-to-r from-accent to-purple-500 rounded-full" />
            </span>
            ，成于
            <span className="relative mx-1">
              <span className="font-semibold bg-gradient-to-r from-purple-500 to-pink-500 bg-clip-text text-transparent">增长</span>
              <span className="absolute -bottom-1 left-0 right-0 h-0.5 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full" />
            </span>
          </p>

          {/* Action Cards */}
          <div
            className="grid md:grid-cols-2 gap-5 max-w-3xl mx-auto animate-fade-in"
            style={{ animationDelay: "300ms" }}
          >
            {/* Video Card */}
            <button
              onClick={require_login_then_video_workflow}
              className="group relative text-left overflow-hidden rounded-xl border border-border/50 bg-gradient-to-br from-card/85 via-card/55 to-primary/10 backdrop-blur-md shadow-lg hover:shadow-2xl hover:border-primary/50 transition-all duration-300 p-5 hover:-translate-y-1"
            >
              <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                <div className="absolute inset-0 bg-gradient-to-br from-primary/20 via-transparent to-accent/15" />
              </div>
              <div className="absolute inset-0 rounded-xl ring-1 ring-inset ring-white/10 group-hover:ring-primary/30 transition-colors pointer-events-none" />
              <div className="relative z-10">
                <div className="w-12 h-12 rounded-xl gradient-brand flex items-center justify-center mb-4 shadow-lg group-hover:shadow-primary/30 transition-shadow">
                  <Video className="w-6 h-6 text-primary-foreground" />
                </div>
                <h3 className="text-xl font-bold text-foreground mb-2 group-hover:text-gradient transition-colors">
                  创作短视频
                </h3>
                <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
                  AI 驱动的医疗健康短视频内容生成，专业合规
                </p>
                <div className="flex items-center gap-2 text-primary">
                  <span className="text-sm font-medium">开始创作</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>

              {/* Decorative Elements */}
              <div className="absolute bottom-3 right-3 flex gap-1 opacity-30 group-hover:opacity-60 transition-opacity">
                {[...Array(3)].map((_, i) => (
                  <div
                    key={i}
                    className="w-1.5 rounded-full bg-gradient-to-t from-primary to-accent"
                    style={{ height: `${(i + 1) * 10}px` }}
                  />
                ))}
              </div>
            </button>

            {/* Image Card */}
            <button
              onClick={require_login_then_image_workflow}
              className="group relative text-left overflow-hidden rounded-xl border border-border/50 bg-gradient-to-br from-card/85 via-card/55 to-accent/10 backdrop-blur-md shadow-lg hover:shadow-2xl hover:border-accent/50 transition-all duration-300 p-5 hover:-translate-y-1"
            >
              <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                <div className="absolute inset-0 bg-gradient-to-br from-accent/20 via-transparent to-purple-500/15" />
              </div>
              <div className="absolute inset-0 rounded-xl ring-1 ring-inset ring-white/10 group-hover:ring-accent/30 transition-colors pointer-events-none" />
              <div className="relative z-10">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-accent to-purple-500 flex items-center justify-center mb-4 shadow-lg group-hover:shadow-accent/30 transition-shadow">
                  <Image className="w-6 h-6 text-primary-foreground" />
                </div>
                <h3 className="text-xl font-bold text-foreground mb-2 group-hover:bg-gradient-to-r group-hover:from-accent group-hover:to-purple-500 group-hover:bg-clip-text group-hover:text-transparent transition-all duration-300">
                  创作图文海报
                </h3>
                <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
                  专业合规的医疗健康图文内容设计，高效传播
                </p>
                <div className="flex items-center gap-2 text-accent">
                  <span className="text-sm font-medium">开始创作</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>

              {/* Decorative Elements */}
              <div className="absolute bottom-3 right-3 opacity-30 group-hover:opacity-60 transition-opacity">
                <div className="w-12 h-12 border-2 border-accent/50 rounded-lg transform rotate-12" />
                <div className="w-8 h-8 border-2 border-purple-500/50 rounded-lg transform -rotate-6 -translate-y-4 translate-x-2" />
              </div>
            </button>
          </div>

          {/* Feature Tags */}
          <div
            className="flex flex-wrap justify-center gap-3 mt-8 animate-fade-in"
            style={{ animationDelay: "400ms" }}
          >
            {["AI 脚本生成", "智能合规审核", "多模板选择"].map((tag, i) => (
              <div
                key={tag}
                className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-gradient-to-r from-card/80 to-card/55 border border-border/50 backdrop-blur-md shadow-md hover:shadow-xl hover:-translate-y-0.5 transition-all text-sm text-muted-foreground hover:text-foreground"
              >
                <Zap className="w-3.5 h-3.5 text-primary" />
                {tag}
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="py-6 text-center text-sm text-muted-foreground relative z-10">
        <p>© 2026 CuriAge · 医疗健康行业的AI合规增长系统</p>
      </footer>

      {/* Login required prompt */}
      <LoginRequiredDialog
        open={loginPromptOpen}
        onOpenChange={setLoginPromptOpen}
        onLogin={() => setAuthOpen(true)}
      />

      {/* Auth Dialog */}
      <AuthDialog
        open={authOpen}
        onOpenChange={setAuthOpen}
        onLoginSuccess={() => {
          if (!pendingPath) return;
          const target = pendingPath;
          setPendingPath(null);
          if (target === "__workflow_video__") {
            setCreationType("video");
            navigate("/video/topic");
            return;
          }
          if (target === "__workflow_image__") {
            setCreationType("image");
            navigate("/image/topic");
            return;
          }
          navigate(target);
        }}
      />
    </div>
  );
};
