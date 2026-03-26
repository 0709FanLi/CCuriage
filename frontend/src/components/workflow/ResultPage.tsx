import { useMemo, useState, useEffect, useRef } from "react";
import { Download, Copy, Check, Clock, Sparkles, Tag, Play, Shield, FileText, ArrowLeft, RotateCcw, Wand2, Zap, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useWorkflow } from "@/context/WorkflowContext";
import { toast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/features/auth/store";
import { analyze_video, generate_social_kit, get_video_cache } from "@/features/vl/api";
import type { AnalyzeVideoResponseData, SocialKitResponseData } from "@/features/vl/types";
import { create_video_audit_task, get_video_audit_status } from "@/features/audit/api";
import type { VideoAuditStatusResponseData } from "@/features/audit/types";
import { create_video_history } from "@/features/templated/api";
import { env } from "@/shared/config/env";
import { useLocation, useNavigate } from "react-router-dom";
import { Logo } from "@/components/Logo";
import { UserAvatar } from "@/components/UserAvatar";
import {
  medeo_create_render_job,
  medeo_get_render_job,
  medeo_initiate_project,
  medeo_last_task_status,
} from "@/features/medeo/api";

type ResultPageHistoryMeta = {
  script?: string | null;
  topic_title?: string | null;
  template_name?: string | null;
  source_url?: string | null;
};

export const ResultPage = (props?: {
  historyVideoUrlOverride?: string | null;
  historyMeta?: ResultPageHistoryMeta | null;
}) => {
  const {
    selectedTopic,
    selectedTemplate,
    taskCard,
    creationType,
    resetWorkflow,
    setCreationType,
    setSelectedTopic,
    setSelectedTemplate,
    updateTaskCard,
    setCurrentStep,
  } = useWorkflow();
  const location = useLocation();
  const historyVideoUrl =
    props?.historyVideoUrlOverride ??
    (location.state as { historyVideoUrl?: string | null } | null)?.historyVideoUrl ??
    null;
  const historyMeta =
    props?.historyMeta ??
    (location.state as { historyMeta?: ResultPageHistoryMeta | null } | null)?.historyMeta ??
    null;
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [showScriptDialog, setShowScriptDialog] = useState(false);
  const token = useAuthStore((s) => s.token) ?? "";
  const [video_url, setVideoUrl] = useState<string | null>(null);
  const [status_text, setStatusText] = useState<string>("准备中...");
  const [maintenanceMessage, setMaintenanceMessage] = useState<string | null>(null);
  const [resumeNonce, setResumeNonce] = useState(0);
  const [analysisResult, setAnalysisResult] = useState<AnalyzeVideoResponseData | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [socialKit, setSocialKit] = useState<SocialKitResponseData | null>(null);
  const [socialLoading, setSocialLoading] = useState(false);
  const [socialError, setSocialError] = useState<string | null>(null);
  const [auditStatus, setAuditStatus] = useState<VideoAuditStatusResponseData | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditForceNonce, setAuditForceNonce] = useState(0);
  const show_reaudit =
    auditStatus?.status === "pending" && (auditStatus.age_seconds ?? 0) >= 300;
  const mock_video_url =
    env.medeoMockVideoUrl ||
    "https://tool251027.oss-cn-shanghai.aliyuncs.com/exports/2026/01/16/176b2e87_video_concat_script_261_20260116083611.mp4";

  const restore_once_ref = useRef(false);
  const STORAGE_KEY = "ccuriage_video_generation_state_v1";

  const load_generation_state = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw) as any;
      return data && typeof data === "object" ? data : null;
    } catch {
      return null;
    }
  };

  const save_generation_state = (payload: Record<string, unknown>) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage failures
    }
  };

  const clear_generation_state = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const is_same_generation_request = (persisted: any) => {
    const p_topic_id = String(persisted?.selectedTopic?.id ?? "");
    const p_template_id = String(persisted?.selectedTemplate?.id ?? "");
    const p_task = persisted?.taskCard ?? {};
    const p_script = String(p_task?.script ?? "");
    const p_ratio = String(p_task?.aspectRatio ?? "");
    const p_duration = Number(p_task?.duration_seconds ?? 0);
    const p_refs = Array.isArray(p_task?.reference_urls) ? p_task.reference_urls : [];
    const p_sources = Array.isArray(p_task?.asset_sources) ? p_task.asset_sources : [];

    const c_topic_id = String(selectedTopic?.id ?? "");
    const c_template_id = String(selectedTemplate?.id ?? "");
    const c_script = String(taskCard?.script ?? "");
    const c_ratio = String(taskCard?.aspectRatio ?? "");
    const c_duration = Number(taskCard?.duration_seconds ?? 0);
    const c_refs = Array.isArray(taskCard?.reference_urls) ? taskCard.reference_urls : [];
    const c_sources = Array.isArray(taskCard?.asset_sources) ? taskCard.asset_sources : [];

    if (p_topic_id && c_topic_id && p_topic_id !== c_topic_id) return false;
    if (p_template_id && c_template_id && p_template_id !== c_template_id) return false;
    if (p_script !== c_script) return false;
    if (p_ratio !== c_ratio) return false;
    if (p_duration !== c_duration) return false;
    if (p_refs.join("|") !== c_refs.join("|")) return false;
    if (p_sources.join("|") !== c_sources.join("|")) return false;
    return true;
  };

  useEffect(() => {
    if (restore_once_ref.current) return;
    restore_once_ref.current = true;
    const stored = load_generation_state();
    if (!stored || stored.creationType !== "video") return;
    if (!selectedTopic && stored.selectedTopic) setSelectedTopic(stored.selectedTopic);
    if (!selectedTemplate && stored.selectedTemplate) setSelectedTemplate(stored.selectedTemplate);
    if (stored.taskCard && typeof stored.taskCard === "object") {
      updateTaskCard(stored.taskCard);
    }
    if (creationType !== "video") setCreationType("video");
    setCurrentStep(4);
  }, [
    creationType,
    selectedTemplate,
    selectedTopic,
    setCreationType,
    setCurrentStep,
    setSelectedTemplate,
    setSelectedTopic,
    updateTaskCard,
  ]);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      const forceAudit = auditForceNonce > 0;
      if (creationType !== "video") {
        setIsLoading(false);
        return;
      }
      const resolve_cache = async (url: string) => {
        if (!token) return null;
        try {
          const remote = await get_video_cache({ token, video_url: url });
          if (cancelled) return null;
          if (!remote) return null;
          return {
            analysis: remote.analysis ?? null,
            socialKit: remote.social_kit ?? null,
            auditTaskId: remote.audit_task_id ?? null,
            auditStatus: remote.audit_status ?? null,
          } as {
            analysis: AnalyzeVideoResponseData | null;
            socialKit: SocialKitResponseData | null;
            auditTaskId: string | null;
            auditStatus: VideoAuditStatusResponseData | null;
          };
        } catch {
          return null;
        }
      };
      if (historyVideoUrl) {
        const cache_key_candidates = [
          historyVideoUrl,
          historyMeta?.source_url ?? "",
        ].filter(Boolean);
        const cached =
          (await (async () => {
            for (const u of cache_key_candidates) {
              const hit = await resolve_cache(u);
              if (hit) return { hit, url: u };
            }
            return null;
          })()) ?? null;
        setVideoUrl(historyVideoUrl);
        setIsLoading(false);
        setStatusText("完成");
        if (cached?.hit?.analysis) setAnalysisResult(cached.hit.analysis);
        if (cached?.hit?.socialKit) setSocialKit(cached.hit.socialKit);
        if (cached?.hit?.auditStatus) setAuditStatus(cached.hit.auditStatus);
        
        // Do not automatically run video analysis or social kit generation for history videos
        // if (!cached?.hit?.analysis) {
        //   void run_video_analysis(historyVideoUrl);
        // } else if (!cached?.hit?.socialKit) {
        //   void run_social_kit_from_analysis(historyVideoUrl, cached.hit.analysis);
        // }
        
        const audit_ready = Boolean(cached?.hit?.auditStatus);
        const audit_pending = cached?.hit?.auditStatus?.compliant === null;
        const audit_source_ready = Boolean(historyMeta?.source_url);
        // Do not automatically run video audit for history videos
        // if (forceAudit || (!audit_ready && audit_source_ready) || audit_pending) {
        //   const audit_url = historyMeta?.source_url ?? historyVideoUrl;
        //   void run_video_audit(audit_url, { force: forceAudit });
        // }
        return;
      }
      if (!token) {
        setIsLoading(false);
        toast({ title: "未登录", description: "请先登录后再生成视频" });
        return;
      }
      if (!selectedTemplate?.id) {
        setIsLoading(false);
        toast({ title: "缺少模板", description: "请先选择模板" });
        return;
      }

      async function run_social_kit_from_analysis(url: string, analysis: AnalyzeVideoResponseData) {
        try {
          setSocialLoading(true);
          setSocialError(null);
          const sk = await generate_social_kit({
            token,
            video_url: url,
            voiceover_script: analysis.voiceover_script,
            analysis: analysis.analysis || analysis.raw,
            topic_title: selectedTopic?.title ?? null,
            topic_tags: selectedTopic?.tags ?? [],
            model: "gemini-3-pro-high",
          });
          if (cancelled) return;
          setSocialKit(sk);
        } catch (e: unknown) {
          if (cancelled) return;
          const msg = e instanceof Error ? e.message : String(e ?? "生成失败");
          setSocialError(msg);
          toast({ title: "标题/文案生成失败", description: msg });
        } finally {
          if (!cancelled) setSocialLoading(false);
        }
      }

      async function run_video_analysis(url: string) {
        try {
          setAnalysisLoading(true);
          setAnalysisError(null);
          setSocialKit(null);
          setSocialError(null);
          setSocialLoading(false);
          const resp = await analyze_video({ token, video_url: url });
          if (cancelled) return;
          setAnalysisResult(resp);

          // Generate social kit via Gemini based on video analysis.
          await run_social_kit_from_analysis(url, resp);
        } catch (e: unknown) {
          if (cancelled) return;
          const msg = e instanceof Error ? e.message : String(e ?? "解析失败");
          // If analysis exists, errors here are likely from social-kit generation.
          if (analysisResult) {
            setSocialError(msg);
            toast({ title: "标题/文案生成失败", description: msg });
          } else {
            setAnalysisError(msg);
            toast({ title: "解析失败", description: msg });
          }
        } finally {
          if (!cancelled) setAnalysisLoading(false);
          if (!cancelled) setSocialLoading(false);
        }
      }

      async function run_video_audit(url: string, options?: { force?: boolean }) {
        try {
          setAuditError(null);
          const cached = options?.force ? null : await resolve_cache(url);
          let task_id = cached?.auditTaskId ?? null;
          if (cached?.auditStatus) setAuditStatus(cached.auditStatus);
          if (!task_id) {
            setAuditStatus(null);
            const created = await create_video_audit_task({ token, video_url: url });
            if (cancelled) return;
            task_id = created.task_id;
            setAuditStatus({
              task_id,
              status: "pending",
              compliant: null,
              involve_dimension: [],
              raw: null,
              age_seconds: 0,
            });
          }
          // Poll backend store (callback updates it).
          for (let i = 0; i < 60; i += 1) {
            if (cancelled) return;
            const st = await get_video_audit_status({ token, task_id });
            if (cancelled) return;
            setAuditStatus(st);
            if (st.status !== "pending" && st.compliant !== null) return;
            await new Promise((r) => setTimeout(r, 2000));
          }
        } catch (e: unknown) {
          if (cancelled) return;
          const msg = e instanceof Error ? e.message : String(e ?? "审核失败");
          setAuditError(msg);
          toast({ title: "内容审核失败", description: msg });
        } finally {
          if (options?.force) setAuditForceNonce(0);
        }
      }

      async function resume_generation(persisted: any) {
        const persisted_chat_session_id = String(persisted?.chat_session_id || "").trim();
        const persisted_op_record_id = String(persisted?.op_record_id || "").trim();
        const render_job_created = Boolean(persisted?.render_job_created);
        const persisted_video_url = String(persisted?.video_url || "").trim();

        if (persisted_video_url) {
          setVideoUrl(persisted_video_url);
          setIsLoading(false);
          setStatusText("完成");
          const cached = await resolve_cache(persisted_video_url);
          if (cached?.analysis) setAnalysisResult(cached.analysis);
          if (cached?.socialKit) setSocialKit(cached.socialKit);
          if (cached?.auditStatus) setAuditStatus(cached.auditStatus);
          if (!cached?.analysis) {
            void run_video_analysis(persisted_video_url);
          } else if (!cached?.socialKit) {
            void run_social_kit_from_analysis(persisted_video_url, cached.analysis);
          }
          if (forceAudit || !cached?.auditStatus || cached.auditStatus.compliant === null) {
            void run_video_audit(persisted_video_url, { force: forceAudit });
          }
          return true;
        }

        if (!persisted_chat_session_id && !persisted_op_record_id) return false;

        setStatusText("生成中（恢复任务）...");

        let op_record_id = persisted_op_record_id || null;
        if (!op_record_id && persisted_chat_session_id) {
          // Poll for op_record_id from chat session (up to 30 minutes)
          for (let i = 0; i < 900; i += 1) {
            if (cancelled) return true;
            const st = await medeo_last_task_status({
              token,
              chat_session_id: persisted_chat_session_id,
            });
            if (st.video_draft_op_record_id) {
              op_record_id = st.video_draft_op_record_id;
              break;
            }
            await new Promise((r) => setTimeout(r, 2000));
          }
        }

        if (!op_record_id) throw new Error("恢复任务失败：未获取到渲染记录 ID");

        if (!render_job_created) {
          setStatusText("创建渲染任务...");
          await medeo_create_render_job({ token, video_draft_op_record_id: op_record_id });
          save_generation_state({
            ...persisted,
            op_record_id,
            render_job_created: true,
            updated_at: Date.now(),
          });
        }

        setStatusText("渲染中（恢复任务）...");
        for (let i = 0; i < 900; i += 1) {
          if (cancelled) return true;
          const rj = await medeo_get_render_job({ token, video_draft_op_record_id: op_record_id });
          const full = rj.result?.full_url ?? rj.result?.url ?? null;
          if (rj.status === "completed" && full) {
            const final_url = String(full);
            setVideoUrl(final_url);
            setIsLoading(false);
            setStatusText("完成");
            save_generation_state({
              ...persisted,
              op_record_id,
              render_job_created: true,
              video_url: final_url,
              updated_at: Date.now(),
            });
            void run_video_history(final_url);
            void run_video_analysis(final_url);
            void run_video_audit(final_url);
            return true;
          }
          if (rj.status === "failed") throw new Error("渲染失败");
          await new Promise((r) => setTimeout(r, 2000));
        }
        throw new Error("渲染超时");
      }

      async function run_video_history(url: string) {
        try {
          const created = await create_video_history({
            token,
            payload: {
              video_url: url,
              topic_title: selectedTopic?.title ?? null,
              template_id: selectedTemplate?.id ?? null,
              template_name: selectedTemplate?.name ?? null,
              thumbnail_url: selectedTemplate?.thumbnail ?? null,
              script: taskCard.script ?? null,
            },
          });
          return created.oss_url ?? null;
        } catch (e: unknown) {
          if (cancelled) return;
          const msg = e instanceof Error ? e.message : String(e ?? "转存失败");
          toast({ title: "视频转存失败", description: msg });
          return null;
        }
      }

      try {
        setIsLoading(true);
        setVideoUrl(null);
        setMaintenanceMessage(null);
        setAnalysisResult(null);
        setAnalysisError(null);
        setAnalysisLoading(false);
        setSocialKit(null);
        setSocialError(null);
        setSocialLoading(false);
        setAuditStatus(null);
        setAuditError(null);
        setStatusText("准备参考素材中...");
        const reference_urls = [...(taskCard.reference_urls ?? [])];

        const persisted = load_generation_state();
        if (persisted) {
          // Only resume if the persisted request matches current selections.
          // Otherwise, it will "replay" a previous video's URL and skip real generation.
          if (!is_same_generation_request(persisted)) {
            clear_generation_state();
          } else {
            const did_resume = await resume_generation(persisted);
            if (did_resume) return;
          }
        }

        if (env.medeoMockEnabled) {
          setStatusText("生成中（mock，约 60 秒后返回结果）...");
          await new Promise<void>((resolve) => {
            setTimeout(() => resolve(), env.medeoMockDelayMs);
          });
          if (cancelled) return;
          // Prefer OSS URL as the canonical URL for caching and history view.
          const oss_url = await run_video_history(mock_video_url);
          const canonical_url = String(oss_url || mock_video_url);
          setVideoUrl(canonical_url);
          setIsLoading(false);
          setStatusText("完成");
          save_generation_state({
            creationType,
            selectedTopic,
            selectedTemplate,
            taskCard,
            video_url: canonical_url,
            updated_at: Date.now(),
          });
          const cached = await resolve_cache(canonical_url);
          if (cached?.analysis) setAnalysisResult(cached.analysis);
          if (cached?.socialKit) setSocialKit(cached.socialKit);
          if (cached?.auditStatus) setAuditStatus(cached.auditStatus);
          if (!cached?.analysis) {
            void run_video_analysis(canonical_url);
          } else if (!cached?.socialKit) {
            void run_social_kit_from_analysis(canonical_url, cached.analysis);
          }
          if (forceAudit || !cached?.auditStatus || cached.auditStatus.compliant === null) {
            void run_video_audit(canonical_url, { force: forceAudit });
          }
          return;
        }

        setStatusText("发起生成任务...");
        const prompt_prefix = "帮我制作短视频，不要问我多余的信息，不要找我确认，直接出视频\n";
        const init = await medeo_initiate_project({
          token,
          prompt: `${prompt_prefix}${taskCard.script}`,
          recipe_id: selectedTemplate.id,
          aspect_ratio: taskCard.aspectRatio,
          duration_seconds: taskCard.duration_seconds ?? 30,
          asset_sources: taskCard.asset_sources ?? [],
          reference_urls,
          media_ids: taskCard.medeo_media_ids ?? [],
        });
        save_generation_state({
          creationType,
          selectedTopic,
          selectedTemplate,
          taskCard,
          chat_session_id: init.chat_session_id,
          render_job_created: false,
          updated_at: Date.now(),
        });

        setStatusText("生成中（轮询任务状态）...");
        let op_record_id: string | null = null;
        for (let i = 0; i < 900; i += 1) {
          if (cancelled) return;
          const st = await medeo_last_task_status({ token, chat_session_id: init.chat_session_id });
          if (st.video_draft_op_record_id) {
            op_record_id = st.video_draft_op_record_id;
            break;
          }
          await new Promise((r) => setTimeout(r, 2000));
        }
        if (!op_record_id) throw new Error("生成超时，未获取到渲染记录 ID");
        save_generation_state({
          creationType,
          selectedTopic,
          selectedTemplate,
          taskCard,
          chat_session_id: init.chat_session_id,
          op_record_id,
          render_job_created: false,
          updated_at: Date.now(),
        });

        setStatusText("创建渲染任务...");
        await medeo_create_render_job({ token, video_draft_op_record_id: op_record_id });
        save_generation_state({
          creationType,
          selectedTopic,
          selectedTemplate,
          taskCard,
          chat_session_id: init.chat_session_id,
          op_record_id,
          render_job_created: true,
          updated_at: Date.now(),
        });

        setStatusText("渲染中（轮询渲染结果）...");
        for (let i = 0; i < 900; i += 1) {
          if (cancelled) return;
          const rj = await medeo_get_render_job({ token, video_draft_op_record_id: op_record_id });
          const full = rj.result?.full_url ?? rj.result?.url ?? null;
          if (rj.status === "completed" && full) {
            const final_url = String(full);
            setVideoUrl(final_url);
            setIsLoading(false);
            setStatusText("完成");

            // Prefer OSS URL as canonical URL for cache & history detail.
            const oss_url = await run_video_history(final_url);
            const canonical_url = String(oss_url || final_url);
          if (canonical_url !== final_url) setVideoUrl(canonical_url);

            save_generation_state({
              creationType,
              selectedTopic,
              selectedTemplate,
              taskCard,
              chat_session_id: init.chat_session_id,
              op_record_id,
              render_job_created: true,
              video_url: canonical_url,
              updated_at: Date.now(),
            });

            const cached = await resolve_cache(canonical_url);
            if (cached?.analysis) setAnalysisResult(cached.analysis);
            if (cached?.socialKit) setSocialKit(cached.socialKit);
            if (cached?.auditStatus) setAuditStatus(cached.auditStatus);
            if (!cached?.analysis) {
              void run_video_analysis(canonical_url);
            } else if (!cached?.socialKit) {
              void run_social_kit_from_analysis(canonical_url, cached.analysis);
            }
            if (forceAudit || !cached?.auditStatus || cached.auditStatus.compliant === null) {
              void run_video_audit(canonical_url, { force: forceAudit });
            }
            return;
          }
          if (rj.status === "failed") throw new Error("渲染失败");
          await new Promise((r) => setTimeout(r, 2000));
        }
        throw new Error("渲染超时");
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e ?? "生成失败");
        const is_timeout = msg.includes("渲染超时");
        if (is_timeout) {
          setMaintenanceMessage("渲染时间较长");
          toast({ title: "渲染时间较长", description: "可稍后继续查询结果" });
        } else {
          setMaintenanceMessage("正在维护中");
          toast({ title: "正在维护中", description: "视频创作失败，请稍后再试" });
        }
        setIsLoading(false);
        setStatusText("失败");
      }
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [
    auditForceNonce,
    creationType,
    historyMeta?.source_url,
    historyVideoUrl,
    mock_video_url,
    selectedTemplate?.id,
    taskCard,
    token,
    resumeNonce,
  ]);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast({
      title: "复制成功",
      description: "内容已复制到剪贴板",
    });
    setTimeout(() => setCopied(false), 2000);
  };

  const build_caption_with_tags = () => {
    const caption = String(socialKit?.caption ?? "").trim();
    const tags = (socialKit?.tags ?? []).map((t) => String(t).trim()).filter(Boolean);
    if (!caption) return "";
    if (!tags.length) return caption;
    return `${caption}\n\n${tags.join(" ")}`;
  };

  const duration_text = useMemo(() => {
    const total = Math.max(0, Math.min(60, Number(taskCard.duration_seconds ?? 0)));
    const mm = String(Math.floor(total / 60)).padStart(2, "0");
    const ss = String(total % 60).padStart(2, "0");
    return `${mm}:${ss}`;
  }, [taskCard.duration_seconds]);

  const is_history_mode = Boolean(historyVideoUrl);

  const script_text = useMemo(() => {
    const from_task = String(taskCard.script ?? "").trim();
    if (from_task) return from_task;
    const from_history = String(historyMeta?.script ?? "").trim();
    return from_history;
  }, [historyMeta?.script, taskCard.script]);

  return (
    <div className={cn("h-full flex flex-col animate-fade-in", is_history_mode ? "pt-20" : "")}>
      {is_history_mode ? (
        <header className="fixed top-0 left-0 right-0 z-50 bg-background/60 backdrop-blur-xl border-b border-border/30">
          <div className="container mx-auto px-6 py-3 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded-xl hover:bg-muted/50"
                onClick={() => navigate("/history")}
                aria-label="返回创作历史"
              >
                <ArrowLeft className="w-4 h-4" />
              </Button>
              <Logo size="sm" onClick={() => {
                resetWorkflow();
                navigate("/");
              }} className="cursor-pointer" />
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground">AI驱动</span>
              <UserAvatar size="sm" />
            </div>
          </div>
        </header>
      ) : null}

      {isLoading ? (
        <div className="h-full flex items-center justify-center animate-fade-in">
          <div className="text-center">
            <div className="relative w-28 h-28 mx-auto mb-8">
              <div className="absolute inset-0 rounded-full bg-gradient-to-r from-primary via-accent to-purple animate-spin-slow opacity-40" />
              <div
                className="absolute inset-2 rounded-full bg-gradient-to-r from-accent via-purple to-primary animate-spin-slow opacity-50"
                style={{ animationDirection: "reverse" }}
              />
              <div className="absolute inset-4 rounded-full bg-card flex items-center justify-center shadow-2xl">
                <Wand2 className="w-10 h-10 text-primary animate-pulse" />
              </div>
            </div>
            <h3 className="text-2xl font-bold mb-3">
              <span className="text-gradient">AI 创作中</span>
            </h3>
            <p className="text-muted-foreground">
              {status_text}
            </p>
            <div className="flex justify-center gap-2 mt-6">
              {[0, 1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="w-2.5 h-2.5 rounded-full bg-primary"
                  style={{ animation: `pulse 1.5s ease-in-out ${i * 0.2}s infinite` }}
                />
              ))}
            </div>
          </div>
        </div>
      ) : creationType === "video" && maintenanceMessage ? (
        <div className="h-full flex items-center justify-center animate-fade-in">
          <div className="text-center max-w-lg px-6">
            <h3 className="text-2xl font-bold mb-3">{maintenanceMessage}</h3>
            <p className="text-muted-foreground">
              {maintenanceMessage === "渲染时间较长"
                ? "渲染任务仍在后台处理，可稍后继续查询。"
                : "视频创作失败，请稍后再试。"}
            </p>
            <div className="mt-6 flex justify-center gap-3">
              {maintenanceMessage === "渲染时间较长" ? (
                <Button
                  variant="default"
                  onClick={() => {
                    setMaintenanceMessage(null);
                    setResumeNonce((prev) => prev + 1);
                  }}
                >
                  继续查询
                </Button>
              ) : null}
              <Button variant="outline" onClick={resetWorkflow}>
                返回重新开始
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="h-full flex flex-col p-4 md:p-5">
      {/* Top Bar - Compact */}
      <div className="flex-shrink-0 mb-5 rounded-xl border border-border/40 bg-gradient-to-r from-card/80 via-card/60 to-card/80 backdrop-blur-md shadow-lg hover:shadow-xl transition-shadow p-3 md:p-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-sm">
              <Check className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">生成完成</h2>
              {creationType === "video" && !is_history_mode ? (
                <Badge
                  variant="outline"
                  className="text-xs gap-1 mt-0.5 cursor-pointer select-none hover:bg-primary/10 transition-colors"
                  onClick={() => setAuditOpen(true)}
                  role="button"
                  tabIndex={0}
                >
                  <Shield className="w-3 h-3" />
                  {auditError
                    ? "审核失败"
                    : !auditStatus
                      ? "审核中..."
                      : auditStatus.compliant === true
                        ? "内容合规已审核"
                        : auditStatus.compliant === false
                          ? "内容不合规"
                          : "审核中..."}
                </Badge>
              ) : null}
            </div>
          </div>
          
          <div className="flex items-center gap-2 flex-wrap">
            {!is_history_mode && (
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => setShowScriptDialog(true)} 
                className="gap-1.5 h-8 px-3 hover:bg-primary/10"
              >
                <FileText className="w-3.5 h-3.5" />
                脚本
              </Button>
            )}
            {creationType === "video" && !is_history_mode ? (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 h-8 px-3 border-border/50 hover:border-accent/50"
                disabled={!video_url || (!analysisResult && analysisLoading)}
                onClick={() => setAnalysisOpen(true)}
              >
                {analysisResult ? "解析" : analysisLoading ? "解析中..." : "解析"}
              </Button>
            ) : null}
            {creationType === "video" && video_url ? (
              <Button
                size="sm"
                className="gap-1.5 h-8 px-3 gradient-brand shadow-glow-primary"
                onClick={() => {
                  const proxyUrl = `/api/files/proxy?url=${encodeURIComponent(video_url)}&download=true`;
                  const link = document.createElement("a");
                  link.href = proxyUrl;
                  const urlParts = video_url.split("/");
                  const lastPart = urlParts[urlParts.length - 1];
                  const filename = lastPart && lastPart.includes(".") ? lastPart.split("?")[0] : "video.mp4";
                  link.download = filename;
                  document.body.appendChild(link);
                  link.click();
                  link.remove();
                }}
              >
                <Download className="w-3.5 h-3.5" />
                下载
              </Button>
            ) : (
              <Button size="sm" className="gap-1.5 h-8 px-3 gradient-brand shadow-glow-primary" disabled>
                <Download className="w-3.5 h-3.5" />
                下载
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content - Video as Hero */}
      <div className="flex-1 flex gap-5 min-h-0 max-h-[calc(100vh-200px)]">
        {/* Video Preview - Main Focus */}
        <div className="flex-1 flex flex-col min-h-0 gap-4">
          {/* Video Player Card - Compact */}
          <div className="flex-1 rounded-2xl bg-gradient-to-br from-card/40 via-card/30 to-card/40 overflow-hidden relative group flex justify-center items-center border border-border/30 shadow-lg hover:shadow-xl hover:border-border/50 transition-all">
            {creationType === "video" && video_url ? (
              <div className="relative w-full h-full flex items-center justify-center p-3">
                <video
                  src={video_url}
                  controls
                  autoPlay
                  muted
                  playsInline
                  className="max-h-full h-auto w-auto rounded-xl shadow-2xl"
                />
              </div>
            ) : (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="absolute inset-0 bg-gradient-to-r from-primary/0 via-white/5 to-primary/0 animate-shimmer" style={{ backgroundSize: "200% 100%" }} />
                <button className="w-20 h-20 rounded-full bg-gradient-to-br from-primary via-accent to-purple flex items-center justify-center shadow-xl hover:scale-110 transition-all duration-300 z-10">
                  <Play className="w-10 h-10 text-white ml-1" />
                </button>
              </div>
            )}
          </div>

          {/* Video Metadata Card - Compact */}
          <div className="flex-shrink-0 rounded-xl bg-gradient-to-r from-card/60 via-card/50 to-card/60 backdrop-blur-md border border-border/30 shadow-md hover:shadow-lg transition-shadow p-3">
            <div className="flex items-center gap-4 flex-wrap text-sm">
              {/* Topic */}
              <div className="flex items-center gap-1.5 max-w-[200px] sm:max-w-[300px]">
                <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" />
                <span className="text-xs text-muted-foreground shrink-0">选题</span>
                <TooltipProvider delayDuration={0}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Badge variant="secondary" className="text-xs font-medium truncate block cursor-default">
                        {is_history_mode ? (historyMeta?.topic_title || "未选择") : (selectedTopic?.title || "未选择")}
                      </Badge>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs break-words pointer-events-none">
                      <p>{is_history_mode ? (historyMeta?.topic_title || "未选择") : (selectedTopic?.title || "未选择")}</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
              
              {/* Template */}
              <div className="flex items-center gap-1.5 max-w-[200px] sm:max-w-[300px]">
                <Wand2 className="w-3.5 h-3.5 text-accent shrink-0" />
                <span className="text-xs text-muted-foreground shrink-0">
                  {is_history_mode ? "复刻视频" : "模板"}
                </span>
                <TooltipProvider delayDuration={0}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Badge variant="secondary" className="text-xs font-medium truncate block cursor-default">
                        {is_history_mode ? (historyMeta?.template_name || "未选择") : (selectedTemplate?.name || "未选择")}
                      </Badge>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs break-words pointer-events-none">
                      <p>{is_history_mode ? (historyMeta?.template_name || "未选择") : (selectedTemplate?.name || "未选择")}</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
              
              {!is_history_mode && (
                <>
                  {/* Duration */}
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <span className="text-xs font-medium text-foreground">
                      {duration_text}
                    </span>
                  </div>
                  
                  {/* Aspect Ratio */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-muted-foreground shrink-0">比例</span>
                    <Badge variant="outline" className="font-mono text-xs">
                      {taskCard.aspectRatio}
                    </Badge>
                  </div>
                </>
              )}

              {/* Category Tags */}
              {!is_history_mode && selectedTopic?.tags && selectedTopic.tags.length > 0 && (
                <div className="flex items-center gap-1 ml-auto">
                  {selectedTopic.tags.slice(0, 3).map((tag, i) => (
                    <Badge key={i} variant="outline" className="text-xs bg-primary/5">
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Panel - Titles/Caption/Tags (no publish tips) */}
        {!is_history_mode && (
          <div className="w-80 flex-shrink-0 flex flex-col gap-3 overflow-y-auto pr-1">
            {/* Panel Header - Compact */}
            <div className="rounded-xl border border-border/40 bg-gradient-to-r from-primary/8 via-primary/5 to-accent/8 backdrop-blur-md shadow-md hover:shadow-lg transition-shadow p-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-accent flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-foreground">AI 文案</h3>
                  <p className="text-xs text-muted-foreground">智能生成</p>
                </div>
              </div>
            </div>

            {/* Titles Card - Compact */}
            <div className="rounded-xl border border-border/30 bg-gradient-to-br from-card/60 to-card/40 backdrop-blur-md shadow-md hover:shadow-lg transition-shadow p-3 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-primary" />
                  <span className="font-medium text-xs text-foreground">标题推荐</span>
                </div>
                {socialLoading ? (
                  <span className="text-xs text-muted-foreground animate-pulse">生成中…</span>
                ) : socialError ? (
                  <span className="text-xs text-destructive">失败</span>
                ) : null}
              </div>
              <div className="space-y-2">
                {[
                  socialKit?.titles?.title_a,
                  socialKit?.titles?.title_b,
                  socialKit?.titles?.title_c,
                ]
                  .filter((t) => typeof t === "string" && t.trim())
                  .map((title, index) => (
                    <button
                      key={index}
                      onClick={() => handleCopy(title || "")}
                      className="w-full text-left p-2.5 rounded-lg bg-gradient-to-r from-muted/50 to-muted/30 hover:from-primary/15 hover:to-accent/10 border border-border/30 hover:border-primary/50 hover:shadow-md transition-all text-xs text-foreground group"
                      type="button"
                    >
                      <div className="flex items-start gap-2">
                        <span className="flex-shrink-0 w-4 h-4 rounded-full bg-primary/20 group-hover:bg-primary/30 flex items-center justify-center text-xs font-bold">
                          {String.fromCharCode(65 + index)}
                        </span>
                        <span className="flex-1 leading-relaxed">{title}</span>
                      </div>
                    </button>
                  ))}
                {!socialLoading && !socialError && !socialKit ? (
                  <div className="text-xs text-muted-foreground p-2 text-center">
                    等待解析…
                  </div>
                ) : null}
              </div>
            </div>

            {/* Caption Card - Compact */}
            <div className="rounded-xl border border-border/30 bg-gradient-to-br from-card/60 to-card/40 backdrop-blur-md shadow-md hover:shadow-lg transition-shadow p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-medium text-xs text-foreground">发布文案</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleCopy(build_caption_with_tags())}
                  className="h-6 text-xs gap-1 px-2 hover:bg-primary/10"
                  disabled={!socialKit?.caption}
                >
                  {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  复制
                </Button>
              </div>
              <div className="p-2.5 rounded-lg bg-muted/30 text-xs text-foreground whitespace-pre-wrap leading-relaxed border border-border/10 min-h-[100px]">
                {socialKit?.caption || (socialLoading ? "生成中…" : "等待生成…")}
              </div>
            </div>

            {/* Tags Card - Compact */}
            <div className="rounded-xl border border-border/30 bg-gradient-to-br from-card/60 to-card/40 backdrop-blur-md shadow-md hover:shadow-lg transition-shadow p-3 space-y-3">
              <div className="flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-accent" />
                <span className="font-medium text-xs text-foreground">标签</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(socialKit?.tags ?? []).map((tagText, index) => (
                  <Badge
                    key={`${tagText}-${index}`}
                    variant="secondary"
                    className="cursor-pointer hover:bg-primary hover:text-primary-foreground hover:shadow-md transition-all text-xs px-2 py-0.5"
                    onClick={() => handleCopy(tagText)}
                  >
                    {tagText}
                  </Badge>
                ))}
                {!socialLoading && (socialKit?.tags?.length ?? 0) === 0 ? (
                  <span className="text-xs text-muted-foreground">
                    等待生成…
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Script Dialog */}
      <Dialog open={showScriptDialog} onOpenChange={setShowScriptDialog}>
        <DialogContent className="max-w-2xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5" />
              创作脚本
            </DialogTitle>
          </DialogHeader>
          <div className="mt-4 p-6 rounded-xl bg-muted/30 overflow-y-auto max-h-[50vh]">
            <pre className="whitespace-pre-wrap text-sm leading-relaxed font-sans">
              {script_text || "（暂无脚本）"}
            </pre>
          </div>
          <div className="flex items-center justify-between mt-4 pt-4 border-t">
            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              <span>选题：{selectedTopic?.title ?? historyMeta?.topic_title ?? "未记录"}</span>
              <span>模板：{selectedTemplate?.name ?? historyMeta?.template_name ?? "未记录"}</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleCopy(script_text)}
              className="gap-2"
              disabled={!script_text}
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              复制脚本
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Video Analysis Dialog */}
      <Dialog open={analysisOpen} onOpenChange={setAnalysisOpen}>
        <DialogContent className="max-w-3xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle>视频解析</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 overflow-y-auto max-h-[60vh]">
            {!video_url ? (
              <p className="text-sm text-muted-foreground">暂无视频可解析。</p>
            ) : analysisLoading && !analysisResult ? (
              <p className="text-sm text-muted-foreground">解析中，请稍候…</p>
            ) : !analysisLoading && !analysisResult && !analysisError ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">该视频尚未进行AI深度解析，您可以手动触发解析获取口播文案和爆款内容套件。</p>
                <Button
                  size="sm"
                  onClick={() => {
                    if (!video_url) return;
                    void (async () => {
                      setAnalysisResult(null);
                      setAnalysisError(null);
                      setAnalysisLoading(true);
                      setSocialLoading(true);
                      setSocialError(null);
                      try {
                        const resp = await analyze_video({ token, video_url });
                        setAnalysisResult(resp);
                        try {
                          const sk = await generate_social_kit({
                            token,
                            video_url,
                            voiceover_script: resp.voiceover_script,
                            analysis: resp.analysis || resp.raw,
                            topic_title: selectedTopic?.title ?? null,
                            topic_tags: selectedTopic?.tags ?? [],
                            model: "gemini-3-pro-high",
                          });
                          setSocialKit(sk);
                        } catch (e: unknown) {
                          const msg = e instanceof Error ? e.message : String(e ?? "生成失败");
                          setSocialError(msg);
                          toast({ title: "标题/文案生成失败", description: msg });
                        } finally {
                          setSocialLoading(false);
                        }
                      } catch (e: unknown) {
                        const msg = e instanceof Error ? e.message : String(e ?? "解析失败");
                        setAnalysisError(msg);
                        toast({ title: "解析失败", description: msg });
                        setSocialLoading(false);
                      } finally {
                        setAnalysisLoading(false);
                      }
                    })();
                  }}
                >
                  开始解析
                </Button>
              </div>
            ) : analysisError && !analysisResult ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">解析失败：{analysisError}</p>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                  onClick={() => {
                    if (!video_url) return;
                    void (async () => {
                      setAnalysisResult(null);
                      setAnalysisError(null);
                      setAnalysisLoading(true);
                      setSocialLoading(true);
                      setSocialError(null);
                      try {
                        const resp = await analyze_video({ token, video_url });
                        setAnalysisResult(resp);
                        try {
                          const sk = await generate_social_kit({
                            token,
                            video_url,
                            voiceover_script: resp.voiceover_script,
                            analysis: resp.analysis || resp.raw,
                            topic_title: selectedTopic?.title ?? null,
                            topic_tags: selectedTopic?.tags ?? [],
                            model: "gemini-3-pro-high",
                          });
                          setSocialKit(sk);
                        } catch (e: unknown) {
                          const msg = e instanceof Error ? e.message : String(e ?? "生成失败");
                          setSocialError(msg);
                          toast({ title: "标题/文案生成失败", description: msg });
                        } finally {
                          setSocialLoading(false);
                        }
                      } catch (e: unknown) {
                        const msg = e instanceof Error ? e.message : String(e ?? "解析失败");
                        setAnalysisError(msg);
                        toast({ title: "解析失败", description: msg });
                        setSocialLoading(false);
                      } finally {
                        setAnalysisLoading(false);
                      }
                    })();
                  }}
                  >
                    重试解析
                  </Button>
                </div>
              </div>
            ) : analysisResult ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">口播文案</span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopy(analysisResult.voiceover_script || "")}
                    >
                      复制
                    </Button>
                  </div>
                  <pre className="whitespace-pre-wrap text-sm leading-relaxed rounded-xl bg-muted/30 p-4">
                    {analysisResult.voiceover_script || "（未识别到口播文案）"}
                  </pre>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">解析输出</span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopy(analysisResult.analysis || analysisResult.raw || "")}
                    >
                      复制
                    </Button>
                  </div>
                  <pre className="whitespace-pre-wrap text-sm leading-relaxed rounded-xl bg-muted/30 p-4">
                    {analysisResult.analysis || analysisResult.raw || "（无解析输出）"}
                  </pre>
                  {analysisResult.used_model ? (
                    <p className="text-xs text-muted-foreground">模型：{analysisResult.used_model}</p>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">暂无解析结果。</p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Audit Dialog */}
      <Dialog open={auditOpen} onOpenChange={setAuditOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle>内容审核详情</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 overflow-y-auto max-h-[60vh]">
            {auditError ? (
              <div className="space-y-2">
                <p className="text-sm font-semibold">审核状态：失败</p>
                <p className="text-sm text-muted-foreground">{auditError}</p>
              </div>
            ) : !auditStatus ? (
              <p className="text-sm text-muted-foreground">审核中，请稍候…</p>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">
                    审核状态：
                    {auditStatus.compliant === true
                      ? "合规"
                      : auditStatus.compliant === false
                        ? "不合规"
                        : "审核中"}
                  </p>
                  <div className="flex items-center gap-2">
                    {show_reaudit ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setAuditForceNonce((v) => v + 1)}
                      >
                        重新审核
                      </Button>
                    ) : null}
                    <Badge variant="outline" className="text-xs">
                      TaskId: {auditStatus.task_id}
                    </Badge>
                  </div>
                </div>

                {auditStatus.compliant === false ? (
                  <div className="space-y-2">
                    <p className="text-sm font-semibold">命中维度（InvolveDimension）</p>
                    {(auditStatus.involve_dimension ?? []).length ? (
                      <div className="flex flex-wrap gap-2">
                        {auditStatus.involve_dimension.map((d) => (
                          <Badge key={d} variant="secondary" className="text-xs">
                            {d}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">暂无命中维度返回。</p>
                    )}
                  </div>
                ) : null}

                {auditStatus.compliant === true ? (
                  <p className="text-sm text-muted-foreground">
                    已通过审核，可正常发布。
                  </p>
                ) : auditStatus.compliant === false ? (
                  <p className="text-sm text-muted-foreground">
                    该内容被判定为不合规，建议调整后重新生成/重新审核。
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    正在等待回调结果更新（需要你的 `VOLC_CALLBACK_URL` 可公网访问且可被火山引擎回调）。
                  </p>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
        </div>
      )}
    </div>
  );
};
