import {
  Check,
  ChevronLeft,
  ChevronRight,
  Home,
  Video,
  Image,
  Lightbulb,
  Layout,
  FileText,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useWorkflow } from "@/context/WorkflowContext";
import { type WorkflowStep } from "@/types/workflow";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { UserAvatar } from "@/components/UserAvatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useNavigate } from "react-router-dom";

const stepIcons: Record<WorkflowStep, React.ElementType> = {
  1: Lightbulb,
  2: Layout,
  3: FileText,
  4: Sparkles,
};

const STEP_LABELS_UPDATED: Record<WorkflowStep, string> = {
  1: "灵感选题",
  2: "选择模板",
  3: "任务配置",
  4: "内容生成",
};

export const StepNavigation = () => {
  const { 
    currentStep, 
    isNavExpanded, 
    toggleNavExpanded, 
    creationType,
    selectedTopic,
    selectedTemplate,
    taskCard,
    goToStep,
    resetWorkflow,
  } = useWorkflow();
  const navigate = useNavigate();

  const step_to_path = (step: WorkflowStep): string | null => {
    if (creationType === "video") {
      const map: Record<WorkflowStep, string> = {
        1: "/video/topic",
        2: "/video/templates",
        3: "/video/script",
        4: "/video/result",
      };
      return map[step];
    }
    if (creationType === "image") {
      if (step === 1) return "/image/topic";
      if (step === 2) return "/image/templates";
      if (step === 3 && selectedTemplate?.id) {
        return `/image/editor/${encodeURIComponent(selectedTemplate.id)}`;
      }
      return null;
    }
    return null;
  };

  const reached_step = (() => {
    if (!creationType) return 0 as WorkflowStep | 0;
    // 达成进度只看“上游是否已选/已产出”，不看 currentStep（允许回退后仍保持后续可点击）
    const has_topic = Boolean(selectedTopic);
    const has_template = Boolean(selectedTemplate);
    const has_script = Boolean(String(taskCard?.script ?? "").trim());
    if (creationType === "image") {
      if (has_template) return 3;
      if (has_topic) return 2;
      return 1;
    }
    // video
    if (has_script) return 4;
    if (has_template) return 3;
    if (has_topic) return 2;
    return 1;
  })();

  const getStepStatus = (step: WorkflowStep): "completed" | "active" | "pending" => {
    if (step === currentStep) return "active";
    if (reached_step && step < reached_step) return "completed";
    return "pending";
  };

  const canNavigateToStep = (step: WorkflowStep): boolean => {
    if (step === 1) return true;
    if (step === 2) return !!selectedTopic;
    if (step === 3) return !!selectedTemplate;
    if (creationType === "image") return false;
    if (step === 4) return !!selectedTemplate && !!selectedTopic;
    return false;
  };

  const getStepPreview = (step: WorkflowStep): string | null => {
    switch (step) {
      case 1:
        return selectedTopic?.title || null;
      case 2:
        return selectedTemplate?.name || null;
      case 3:
        return creationType === "video" ? "短视频" : creationType === "image" ? "图文海报" : null;
      default:
        return null;
    }
  };

  return (
    <aside
      className={cn(
        "fixed left-0 top-0 h-full bg-card/80 backdrop-blur-xl border-r border-border/50 z-40 flex flex-col",
        "transition-all duration-500 ease-out shadow-xl",
        isNavExpanded ? "w-72" : "w-20"
      )}
    >
      {/* Header with Logo and Avatar */}
      <div className="p-5 border-b border-border/50">
        <div className="flex items-center justify-between mb-4">
          {isNavExpanded ? (
            <button
              onClick={() => {
                resetWorkflow();
                navigate("/");
              }}
              className="hover:opacity-80 transition-opacity"
            >
              <Logo size="sm" />
            </button>
          ) : (
            <button 
              onClick={() => {
                resetWorkflow();
                navigate("/");
              }}
              className="w-10 h-10 rounded-xl gradient-brand flex items-center justify-center hover:scale-105 transition-transform shadow-glow-primary"
            >
              <span className="text-primary-foreground font-bold text-lg">C</span>
            </button>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleNavExpanded}
            className="h-9 w-9 hover:bg-muted/50 rounded-xl"
          >
            {isNavExpanded ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </Button>
        </div>
        
        {/* User Avatar Section */}
        <div className={cn(
          "flex items-center gap-3 p-3 rounded-2xl bg-gradient-to-r from-muted/50 to-muted/30 transition-all duration-300",
          !isNavExpanded && "justify-center p-2"
        )}>
          <UserAvatar size="sm" />
          {isNavExpanded && (
            <div className="flex-1 min-w-0 animate-fade-in">
              <p className="text-sm font-semibold truncate">用户名</p>
              <p className="text-xs text-muted-foreground truncate">医疗创作者</p>
            </div>
          )}
          {isNavExpanded && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9 rounded-xl bg-primary/10 hover:bg-primary/15 border border-primary/20"
              onClick={() => {
                resetWorkflow();
                navigate("/");
              }}
              aria-label="返回主页"
              title="主页"
            >
              <Home className="w-4 h-4 text-primary" />
            </Button>
          )}
        </div>
      </div>

      {/* Creation Type Badge */}
      {creationType && isNavExpanded && (
        <div className="px-5 py-4 border-b border-border/50">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-gradient-to-r from-primary/10 via-accent/10 to-purple/10 border border-primary/20">
            {creationType === "video" ? (
              <Video className="w-5 h-5 text-primary" />
            ) : (
              <Image className="w-5 h-5 text-accent" />
            )}
            <span className="font-semibold text-sm">
              {creationType === "video" ? "短视频创作" : "图文海报创作"}
            </span>
          </div>
        </div>
      )}

      {/* Steps */}
      <TooltipProvider>
      <nav className="flex-1 py-6 overflow-y-auto px-3">
        <ul className="space-y-2">
          {(creationType === "image" ? ([1, 2, 3] as WorkflowStep[]) : ([1, 2, 3, 4] as WorkflowStep[])).map(
            (step, index) => {
            const status = getStepStatus(step);
            const Icon = stepIcons[step];
            const preview = getStepPreview(step);
            const canNavigate = canNavigateToStep(step);
            const step_label =
              creationType === "image" && step === 3 ? "图文编辑" : STEP_LABELS_UPDATED[step];
            const tip_text = (() => {
              if (!canNavigate) {
                if (step === 2) return "请先选择选题";
                if (step === 3) return "请先选择模板";
                if (step === 4) return "请先完成模板与脚本";
                return "请先完成上一步";
              }
              if (step < currentStep) return `点击返回「${step_label}」重新选择`;
              if (step > currentStep) return `点击进入「${step_label}」`;
              return `当前步骤：${step_label}`;
            })();

            return (
              <li 
                key={step}
                className="transition-all duration-500 ease-out"
                style={{
                  animationDelay: `${index * 50}ms`,
                }}
              >
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="block">
                      <button
                        onClick={() => {
                          if (!canNavigate) return;
                          goToStep(step);
                          const path = step_to_path(step);
                          if (path) navigate(path);
                        }}
                        disabled={!canNavigate}
                        className={cn(
                          "w-full flex items-center gap-4 px-4 py-4 rounded-2xl transition-all duration-300",
                          status === "active" &&
                            "bg-gradient-to-r from-primary/15 via-accent/10 to-purple/15 shadow-md border border-primary/20",
                          status === "completed" && "hover:bg-muted/50",
                          !canNavigate && "opacity-40 cursor-not-allowed",
                          canNavigate && status !== "active" && "hover:bg-muted/30 hover:translate-x-1"
                        )}
                      >
                        {/* Step Indicator */}
                        <div
                          className={cn(
                            "flex-shrink-0 w-11 h-11 rounded-xl flex items-center justify-center text-sm font-medium transition-all duration-300",
                            status === "completed" && "bg-step-completed text-white shadow-md",
                            status === "active" &&
                              "gradient-brand text-primary-foreground shadow-lg shadow-primary/30 scale-110",
                            status === "pending" && "bg-muted text-muted-foreground"
                          )}
                        >
                          {status === "completed" ? (
                            <Check className="w-5 h-5" />
                          ) : (
                            <Icon className="w-5 h-5" />
                          )}
                        </div>

                        {/* Step Content */}
                        {isNavExpanded && (
                          <div className="flex-1 text-left min-w-0 transition-all duration-300">
                            <div
                              className={cn(
                                "text-sm font-semibold truncate",
                                status === "active" && "text-gradient",
                                status === "completed" && "text-step-completed"
                              )}
                            >
                              {step_label}
                            </div>
                            {preview && status === "completed" && (
                              <div className="text-xs text-muted-foreground truncate mt-1 animate-fade-in">
                                {preview}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Active indicator */}
                        {status === "active" && isNavExpanded && (
                          <div className="w-1.5 h-8 rounded-full gradient-brand ml-auto animate-pulse" />
                        )}
                      </button>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-[280px]">
                    <div className="text-sm font-medium">{tip_text}</div>
                    {preview ? (
                      <div className="text-xs text-muted-foreground mt-1 line-clamp-2">{preview}</div>
                    ) : null}
                  </TooltipContent>
                </Tooltip>

                {/* Connector line */}
                {((creationType === "image" && step < 3) || (creationType !== "image" && step < 4)) &&
                  isNavExpanded && (
                  <div className="flex justify-start pl-9 py-1">
                    <div className={cn(
                      "w-0.5 h-4 rounded-full transition-colors duration-300",
                      status === "completed" || status === "active" 
                        ? "bg-gradient-to-b from-step-completed to-step-completed/50" 
                        : "bg-muted"
                    )} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
      </TooltipProvider>

      {/* Footer */}
      {isNavExpanded && (
        <div className="p-5 border-t border-border/50">
          <div className="flex items-center gap-2 text-xs text-muted-foreground justify-center">
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            <span>CuriAge · AI 合规创作平台</span>
          </div>
        </div>
      )}
    </aside>
  );
};
