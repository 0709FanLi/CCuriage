import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { useWorkflow } from "@/context/WorkflowContext";
import { StepNavigation } from "./StepNavigation";
import { Logo } from "@/components/Logo";
import { UserAvatar } from "@/components/UserAvatar";
import { AuthDialog } from "@/components/auth/AuthDialog";
import { useAuthStore } from "@/features/auth/store";
import { useNavigate } from "react-router-dom";
import { Loader2, Sparkles } from "lucide-react";

const WORKFLOW_AUTH_REQUIRED_EVENT = "ccuriage:workflow-auth-required";
const TopicSelection = lazy(() =>
  import("./TopicSelection").then((m) => ({ default: m.TopicSelection }))
);
const TemplateSelection = lazy(() =>
  import("./TemplateSelection").then((m) => ({ default: m.TemplateSelection }))
);
const TaskCard = lazy(() => import("./TaskCard").then((m) => ({ default: m.TaskCard })));
const ResultPage = lazy(() => import("./ResultPage").then((m) => ({ default: m.ResultPage })));

const StepLoading = () => (
  <div className="h-full w-full flex items-center justify-center text-muted-foreground">
    <Loader2 className="w-5 h-5 animate-spin" />
  </div>
);

export const WorkflowLayout = () => {
  const [authOpen, setAuthOpen] = useState(false);
  const { currentStep, isNavExpanded, resetWorkflow, creationType, taskCard } = useWorkflow();
  const isLoggedIn = Boolean(useAuthStore((s) => s.user && s.token));
  const navigate = useNavigate();
  const should_lock_workflow =
    creationType === "video" && !isLoggedIn && currentStep > 1;
  const is_script_generating = Boolean(
    creationType === "video" && currentStep === 3 && taskCard?.script_generation_inflight
  );
  const refresh_flag_key = "ccuriage_refresh_to_home_v1";
  const should_block_refresh = useMemo(() => {
    if (creationType === "video") {
      if (currentStep === 1 || currentStep === 2) return true;
      if (currentStep === 3) return !(taskCard?.script?.trim());
      return false;
    }
    if (creationType === "image") {
      return currentStep === 1 || currentStep === 2 || currentStep === 3;
    }
    return false;
  }, [creationType, currentStep, taskCard?.script]);

  useEffect(() => {
    try {
      const flag = sessionStorage.getItem(refresh_flag_key);
      if (flag) {
        sessionStorage.removeItem(refresh_flag_key);
        const nav = performance.getEntriesByType("navigation")[0] as
          | PerformanceNavigationTiming
          | undefined;
        const is_reload = nav?.type === "reload";
        if (is_reload) {
          resetWorkflow();
          window.location.replace("/");
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [resetWorkflow]);

  useEffect(() => {
    if (!should_block_refresh) return;
    const handler = (event: BeforeUnloadEvent) => {
      try {
        sessionStorage.setItem(refresh_flag_key, "1");
      } catch {
        // ignore
      }
      event.preventDefault();
      event.returnValue = "";
      return "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [should_block_refresh]);

  useEffect(() => {
    // Treat video workflow as protected: if reached while logged out, prompt login immediately.
    if (should_lock_workflow) {
      setAuthOpen(true);
    }
  }, [should_lock_workflow]);

  useEffect(() => {
    const handler = () => setAuthOpen(true);
    window.addEventListener(WORKFLOW_AUTH_REQUIRED_EVENT, handler);
    return () => window.removeEventListener(WORKFLOW_AUTH_REQUIRED_EVENT, handler);
  }, []);

  const require_login_then = (path: string) => {
    if (isLoggedIn) {
      navigate(path);
      return;
    }
    setAuthOpen(true);
  };

  const renderStep = () => {
    let node;
    switch (currentStep) {
      case 1:
        node = <TopicSelection />;
        break;
      case 2:
        node = <TemplateSelection />;
        break;
      case 3:
        node = <TaskCard />;
        break;
      case 4:
        node = <ResultPage />;
        break;
      default:
        node = <TopicSelection />;
        break;
    }
    return <Suspense fallback={<StepLoading />}>{node}</Suspense>;
  };

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      {/* Top Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-background/60 backdrop-blur-xl border-b border-border/30">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <Logo
            size="sm"
            priority
            onClick={() => {
              resetWorkflow();
              navigate("/");
            }}
            className="cursor-pointer"
          />
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground">AI驱动</span>
            <UserAvatar
              size="sm"
              onLoginClick={() => setAuthOpen(true)}
              onHistoryClick={() => require_login_then("/history")}
            />
          </div>
        </div>
      </header>

      {/* Background gradients */}
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute top-0 right-0 w-[800px] h-[800px] bg-gradient-radial from-primary/5 via-primary/2 to-transparent rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-0 w-[600px] h-[600px] bg-gradient-radial from-accent/5 via-accent/2 to-transparent rounded-full blur-3xl" />
        <div className="absolute top-1/2 left-1/2 w-[400px] h-[400px] bg-gradient-radial from-purple/5 via-purple/2 to-transparent rounded-full blur-3xl" />
      </div>

      {/* Step Navigation */}
      <StepNavigation />

      {/* Main Content */}
      <main
        className={cn(
          "relative z-10 flex-1 transition-all duration-500 ease-out p-6 pt-28",
          isNavExpanded ? "ml-72" : "ml-20"
        )}
      >
        <div className="max-w-7xl mx-auto h-[calc(100vh-6.5rem)] lg:h-[calc(100vh-8.5rem)]">
          {renderStep()}
        </div>
      </main>

      {should_lock_workflow ? (
        <div className="fixed inset-x-0 top-16 bottom-0 z-40 bg-background/70 backdrop-blur-sm">
          <div className="h-full w-full flex items-center justify-center px-6">
            <div className="w-full max-w-md rounded-2xl border border-border/50 bg-card/90 p-6 text-center shadow-xl">
              <div className="text-base font-semibold">请先登录后继续创作</div>
              <div className="mt-2 text-sm text-muted-foreground">
                未登录访问受保护路由时，需要先完成登录。
              </div>
              <button
                type="button"
                className="mt-5 h-10 px-5 rounded-xl gradient-brand text-primary-foreground font-medium"
                onClick={() => setAuthOpen(true)}
              >
                去登录
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <AuthDialog
        open={authOpen}
        onOpenChange={setAuthOpen}
      />

      {/* Global overlay: block all interactions while generating script */}
      {is_script_generating ? (
        <div
          className={cn(
            "fixed inset-0 z-[9999] cursor-wait",
            "bg-background/25 backdrop-blur-md"
          )}
          aria-busy="true"
          aria-live="polite"
        >
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-0 right-0 w-[900px] h-[900px] bg-gradient-radial from-primary/10 via-primary/5 to-transparent rounded-full blur-3xl" />
            <div className="absolute bottom-0 left-0 w-[700px] h-[700px] bg-gradient-radial from-accent/10 via-accent/5 to-transparent rounded-full blur-3xl" />
            <div className="absolute top-1/2 left-1/2 w-[420px] h-[420px] bg-gradient-radial from-purple/10 via-purple/5 to-transparent rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2" />
          </div>

          <div className="h-full w-full flex items-center justify-center px-6">
            <div className="w-full max-w-lg rounded-2xl border border-border/40 bg-card/55 backdrop-blur-xl shadow-2xl overflow-hidden">
              <div className="p-6 bg-gradient-to-br from-primary/10 via-accent/5 to-purple-500/10">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl gradient-brand flex items-center justify-center shadow-glow-primary">
                    <Loader2 className="w-6 h-6 text-primary-foreground animate-spin" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-lg font-bold text-foreground">AI 正在生成脚本…</div>
                  </div>
                </div>

                <div className="mt-5 flex items-center gap-2 text-xs text-muted-foreground">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <span>正在根据选题与参数生成更好的内容结构与情绪曲线</span>
                </div>

                <div className="mt-6 flex justify-center gap-2">
                  {[0, 1, 2].map((i) => (
                    <div
                      // eslint-disable-next-line react/no-array-index-key
                      key={i}
                      className="w-2.5 h-2.5 rounded-full gradient-brand animate-bounce"
                      style={{ animationDelay: `${i * 0.15}s` }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
