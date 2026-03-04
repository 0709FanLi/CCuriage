import { useMemo, useRef, useState, useEffect, useCallback } from "react";
import {
  Loader2,
  Sparkles,
  Settings2,
  FileVideo,
  Image,
  CheckCircle2,
  Brain,
  X,
  Link2,
  MessageSquareText,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useWorkflow } from "@/context/WorkflowContext";
import { cn } from "@/lib/utils";
import { Slider } from "@/components/ui/slider";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuthStore } from "@/features/auth/store";
import { upload_assets } from "@/features/files/api";
import { medeo_resolve_media_ids } from "@/features/medeo/api";
import { generate_script, get_script_prompt, update_script_prompt } from "@/features/scripts/api";
import { create_video_draft, list_video_drafts, update_video_draft } from "@/features/templated/api";
import { build_default_script_prompt } from "@/features/scripts/prompt";
import { toast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";

type AssetSource = "ai_videos" | "ai_images" | "my_uploaded_assets" | "stock_videos";

function error_to_message(err: unknown, fallback: string): string {
  if (typeof err === "object" && err) {
    const e = err as { detail?: unknown; message?: unknown };
    if (typeof e.detail === "string" && e.detail.trim()) return e.detail;
    if (typeof e.message === "string" && e.message.trim()) return e.message;
  }
  if (err instanceof Error && err.message.trim()) return err.message;
  return fallback;
}

export const TaskCard = () => {
  const {
    selectedTopic,
    selectedTemplate,
    taskCard,
    updateTaskCard,
    setCurrentStep,
    creationType,
    setSelectedTopic,
    setSelectedTemplate,
  } = useWorkflow();
  const [isGenerating, setIsGenerating] = useState(false);
  const [scriptError, setScriptError] = useState<string | null>(null);
  const scriptRequestIdRef = useRef(0);
  const [showSettings, setShowSettings] = useState(true);
  const [urlDialogOpen, setUrlDialogOpen] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [promptDialogOpen, setPromptDialogOpen] = useState(false);
  const [promptDraft, setPromptDraft] = useState("");
  const token = useAuthStore((s) => s.token) ?? "";
  const [isResolvingMedia, setIsResolvingMedia] = useState(false);
  const navigate = useNavigate();
  const is_script_generating = Boolean(taskCard.script_generation_inflight);
  const is_script_ready = Boolean(taskCard.script && taskCard.script.trim());
  const draftSavingRef = useRef(false);
  const draftSaveTimerRef = useRef<number | null>(null);
const draft_storage_key = "ccuriage_video_draft_key_v1";
  const lastDraftFingerprintRef = useRef<string | null>(null);
  const draftRestoreRef = useRef(false);

  const build_default_prompt = useMemo(() => {
    const topic_title = selectedTopic?.title ?? "";
    const template_name = selectedTemplate?.name ?? "";
    return build_default_script_prompt({ topicTitle: topic_title, templateName: template_name });
  }, [selectedTemplate?.name, selectedTopic?.title]);

  useEffect(() => {
    if (creationType !== "video") return;
    if (!token) return;
    if (taskCard.script_prompt_loaded) return;
    // Mark as loaded immediately to prevent duplicate fetches on rapid remounts.
    updateTaskCard({ script_prompt_loaded: true });
    let cancelled = false;
    void (async () => {
      try {
        const latest = await get_script_prompt({ token });
        if (cancelled) return;
        if (latest && latest.trim()) updateTaskCard({ script_prompt: latest });
      } catch {
        // ignore; fall back to local/default (user can still fetch via prompt dialog)
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [creationType, token, taskCard.script_prompt_loaded]);

  useEffect(() => {
    if (!is_script_generating) return;
    // While generating, close any dialogs to avoid interaction via portals.
    if (urlDialogOpen) setUrlDialogOpen(false);
    if (promptDialogOpen) setPromptDialogOpen(false);
  }, [is_script_generating, promptDialogOpen, urlDialogOpen]);

  const run_generate_script = async (args: { prompt_override?: string; force: boolean }) => {
    if (creationType !== "video") return;
    if (!selectedTopic || !selectedTemplate) return;
    if (!token) {
      setScriptError("请先登录后再生成脚本");
      toast({ title: "未登录", description: "请先登录后再生成脚本" });
      return;
    }
    if (isGenerating) return;
    if (taskCard.script_generation_inflight) return;
    if (!args.force && taskCard.script) return;

    const requestId = (scriptRequestIdRef.current += 1);
    try {
      setScriptError(null);
      setIsGenerating(true);
      updateTaskCard({ script_generation_inflight: true });
      const inspiration = [
        selectedTopic.title,
        selectedTopic.tags?.length ? `标签：${selectedTopic.tags.join("、")}` : null,
      ]
        .filter(Boolean)
        .join("；");

      // Re-generate script should not fetch prompt from frontend.
      // Backend will use the latest saved user prompt template by default.
      const prompt = args.prompt_override?.trim() ? args.prompt_override : undefined;

      const resp = await generate_script({
        token,
        body: {
          inspiration,
          ...(prompt ? { prompt } : {}),
          style: "storytelling",
          totalDuration: taskCard.duration_seconds ?? 20,
          enableSearch: false,
        },
      });
      if (scriptRequestIdRef.current !== requestId) return;
      setIsGenerating(false);
      updateTaskCard({ script_generation_inflight: false });
      updateTaskCard({ script: resp.script });
    } catch (e: unknown) {
      const msg = error_to_message(e, "脚本生成失败");
      if (scriptRequestIdRef.current === requestId) {
        setIsGenerating(false);
        updateTaskCard({ script_generation_inflight: false });
        setScriptError(msg);
      }
    }
  };

  useEffect(() => {
    if (creationType !== "video") return;
    if (!selectedTopic || !selectedTemplate) return;
    if (taskCard.script_prompt && taskCard.script_prompt.trim()) return;
    updateTaskCard({ script_prompt: build_default_prompt });
  }, [build_default_prompt, creationType, selectedTemplate?.id, selectedTopic?.id, taskCard.script_prompt]);

  const load_draft_cache = useCallback((): { key: string; topicId?: string; templateId?: string } | null => {
    try {
      const raw = localStorage.getItem(draft_storage_key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        key?: string;
        topicId?: string;
        templateId?: string;
      };
      if (parsed?.key) return { key: parsed.key, topicId: parsed.topicId, templateId: parsed.templateId };
    } catch {
      return null;
    }
    return null;
  }, []);

  const load_draft_key = useCallback((): string | null => {
    if (!selectedTopic || !selectedTemplate) return null;
    const cached = load_draft_cache();
    if (!cached) return null;
    if (cached.topicId === selectedTopic.id && cached.templateId === selectedTemplate.id) {
      return cached.key;
    }
    return null;
  }, [load_draft_cache, selectedTemplate, selectedTopic]);

  const persist_draft_key = useCallback(
    (key: string) => {
      if (!selectedTopic || !selectedTemplate) return;
      try {
        localStorage.setItem(
          draft_storage_key,
          JSON.stringify({ key, topicId: selectedTopic.id, templateId: selectedTemplate.id })
        );
      } catch {
        // ignore storage errors
      }
    },
    [selectedTemplate, selectedTopic]
  );

  useEffect(() => {
    if (creationType !== "video") return;
    if (!selectedTopic || !selectedTemplate) return;
    if (taskCard.draft_key) return;
    const stored_key = load_draft_key();
    if (stored_key) updateTaskCard({ draft_key: stored_key });
  }, [
    creationType,
    load_draft_key,
    selectedTemplate?.id,
    selectedTopic?.id,
    taskCard.draft_key,
    updateTaskCard,
  ]);

  useEffect(() => {
    if (draftRestoreRef.current) return;
    if (creationType !== "video") return;
    if (!token) return;
    if (!selectedTopic || !selectedTemplate) return;
    if (taskCard.script?.trim()) return;
    const cached = load_draft_cache();
    if (!cached?.key) return;
    if (!cached.topicId || !cached.templateId) return;
    if (cached.topicId !== selectedTopic.id || cached.templateId !== selectedTemplate.id) {
      return;
    }
    draftRestoreRef.current = true;
    void (async () => {
      try {
        const drafts = await list_video_drafts({ limit: 50, offset: 0, token });
        const hit = drafts.find((d) => d.draft_key === cached.key);
        if (!hit) return;
        setSelectedTopic({
          id: cached.topicId ?? `draft-topic-${hit.id}`,
          title: hit.topic_title ?? "短视频",
          category: "video",
          tags: hit.topic_tags ?? [],
        });
        setSelectedTemplate({
          id: cached.templateId ?? hit.template_id ?? "medeo",
          name: hit.template_name ?? "视频模板",
          type: "video",
          thumbnail: hit.thumbnail_url ?? "",
          description: "",
        });
        updateTaskCard({
          script: hit.script ?? "",
          aspectRatio: hit.aspect_ratio === "16:9" || hit.aspect_ratio === "9:16" ? hit.aspect_ratio : "9:16",
          duration_seconds: hit.duration_seconds ?? 20,
          asset_sources: (hit.asset_sources ?? []) as AssetSource[],
          reference_urls: hit.reference_urls ?? [],
          draft_id: hit.id,
          draft_key: hit.draft_key ?? cached.key,
        });
      } catch {
        // ignore restore failure
      }
    })();
  }, [
    creationType,
    load_draft_cache,
    selectedTemplate,
    selectedTopic,
    setSelectedTemplate,
    setSelectedTopic,
    taskCard.script,
    token,
    updateTaskCard,
  ]);

  const persist_draft = useCallback(async () => {
    if (creationType !== "video") return;
    if (!token) return;
    if (!selectedTopic || !selectedTemplate) return;
    if (!is_script_ready) return;
    if (is_script_generating) return;
    if (draftSavingRef.current) return;
    draftSavingRef.current = true;
    try {
      let draft_key = taskCard.draft_key ?? load_draft_key();
      if (!draft_key) {
        draft_key = `draft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        updateTaskCard({ draft_key });
        persist_draft_key(draft_key);
      }
      const fingerprint = JSON.stringify({
        draft_key,
        topic_title: selectedTopic.title,
        topic_tags: selectedTopic.tags ?? [],
        template_id: selectedTemplate.id,
        template_name: selectedTemplate.name,
        thumbnail_url: selectedTemplate.thumbnail,
        script: taskCard.script,
        aspect_ratio: taskCard.aspectRatio,
        duration_seconds: taskCard.duration_seconds ?? 20,
        asset_sources: taskCard.asset_sources ?? [],
        reference_urls: taskCard.reference_urls ?? [],
      });
      if (lastDraftFingerprintRef.current === fingerprint) return;
      const payload = {
        draft_key,
        topic_title: selectedTopic.title,
        topic_tags: selectedTopic.tags ?? [],
        template_id: selectedTemplate.id,
        template_name: selectedTemplate.name,
        thumbnail_url: selectedTemplate.thumbnail,
        script: taskCard.script,
        aspect_ratio: taskCard.aspectRatio,
        duration_seconds: taskCard.duration_seconds ?? 20,
        asset_sources: taskCard.asset_sources ?? [],
        reference_urls: taskCard.reference_urls ?? [],
      };
      if (taskCard.draft_id) {
        await update_video_draft({ id: taskCard.draft_id, token, payload });
      } else {
        const resp = await create_video_draft({ token, payload });
        updateTaskCard({ draft_id: resp.id });
      }
      lastDraftFingerprintRef.current = fingerprint;
    } catch {
      // ignore draft persistence failure
    } finally {
      draftSavingRef.current = false;
    }
  }, [
    creationType,
    is_script_generating,
    is_script_ready,
    load_draft_key,
    persist_draft_key,
    selectedTemplate,
    selectedTopic,
    taskCard.aspectRatio,
    taskCard.asset_sources,
    taskCard.draft_id,
    taskCard.draft_key,
    taskCard.duration_seconds,
    taskCard.reference_urls,
    taskCard.script,
    token,
    updateTaskCard,
  ]);

  useEffect(() => {
    if (!is_script_ready) return;
    if (draftSaveTimerRef.current) {
      window.clearTimeout(draftSaveTimerRef.current);
    }
    draftSaveTimerRef.current = window.setTimeout(() => {
      void persist_draft();
    }, 800);
    return () => {
      if (draftSaveTimerRef.current) {
        window.clearTimeout(draftSaveTimerRef.current);
        draftSaveTimerRef.current = null;
      }
    };
  }, [
    creationType,
    is_script_ready,
    is_script_generating,
    persist_draft,
  ]);

  useEffect(() => {
    return () => {
      if (!is_script_ready) return;
      void persist_draft();
    };
  }, [is_script_ready, persist_draft]);

  useEffect(() => {
    async function run() {
      if (creationType !== "video") return;
      if (!selectedTopic || !selectedTemplate) return;
      if (taskCard.script) return;
      if (scriptError) return;
      if (taskCard.script_generation_inflight) return;
      await run_generate_script({ force: false });
    }

    void run();
  }, [
    creationType,
    isGenerating,
    selectedTopic?.id,
    selectedTemplate?.id,
    taskCard.duration_seconds,
    taskCard.script_generation_inflight,
    scriptError,
    token,
  ]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    if (!token) {
      toast({ title: "未登录", description: "请先登录后再上传参考素材" });
      return;
    }
    void (async () => {
      try {
        const urls = await upload_assets({ token, files });
        if (!urls.length) return;
        const merged = [...reference_urls, ...urls].filter(Boolean);
        // dedupe
        const seen = new Set<string>();
        const deduped = merged.filter((u) => (seen.has(u) ? false : (seen.add(u), true)));
        updateTaskCard({ reference_urls: deduped, assets: [] });
      } catch (e: unknown) {
        toast({ title: "上传失败", description: error_to_message(e, "上传失败") });
      }
    })();
  };

  const handleGenerate = () => {
    // Starting a new generation is an explicit user action.
    // Clear any persisted generation state so ResultPage won't resume an old job/video.
    try {
      localStorage.removeItem("ccuriage_video_generation_state_v1");
    } catch {
      // ignore
    }
    // Lock upstream edits once generation starts.
    updateTaskCard({ generation_locked: true });
    setCurrentStep(4);
    if (creationType === "video") navigate("/video/result");
  };

  const duration_label = useMemo(() => {
    const s = Math.max(0, Math.min(60, Number(taskCard.duration_seconds ?? 0)));
    return `${s}s`;
  }, [taskCard.duration_seconds]);

  const reference_urls = taskCard.reference_urls ?? [];
  const asset_sources = taskCard.asset_sources ?? [];

  useEffect(() => {
    if (creationType !== "video") return;
    if (!token) return;
    if (!reference_urls.length) {
      if (taskCard.medeo_media_ids?.length) updateTaskCard({ medeo_media_ids: [] });
      return;
    }
    let cancelled = false;
    setIsResolvingMedia(true);
    void (async () => {
      try {
        const media_ids = await medeo_resolve_media_ids({ token, reference_urls });
        if (cancelled) return;
        updateTaskCard({ medeo_media_ids: media_ids });
      } catch (e: unknown) {
        if (cancelled) return;
        toast({ title: "解析 media_ids 失败", description: error_to_message(e, "失败") });
      } finally {
        if (!cancelled) setIsResolvingMedia(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [creationType, reference_urls.join("|"), token]);

  const asset_sources_label = useMemo(() => {
    if (!asset_sources.length) return "Auto";
    const labels: Record<string, string> = {
      ai_videos: "AI video",
      ai_images: "AI image",
      my_uploaded_assets: "My uploaded assets",
      stock_videos: "Stock videos",
    };
    return asset_sources.map((k) => labels[k] ?? k).join(" + ");
  }, [asset_sources.join("|")]);

  return (
    <div className="h-full flex flex-col animate-fade-in">
      {/* Compact Header */}
      <div className="flex-shrink-0 mb-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl gradient-brand flex items-center justify-center shadow-glow-primary">
            {creationType === "video" ? (
              <FileVideo className="w-6 h-6 text-primary-foreground" />
            ) : (
              <Image className="w-6 h-6 text-primary-foreground" />
            )}
          </div>
          <div>
            <h2 className="text-xl font-bold">任务配置</h2>
            <div className="flex items-center gap-2 mt-1">
              <Badge variant="secondary" className="text-xs">
                <CheckCircle2 className="w-3 h-3 mr-1" />
                {selectedTopic?.title}
              </Badge>
              <Badge variant="secondary" className="text-xs">
                {selectedTemplate?.name}
              </Badge>
            </div>
          </div>
        </div>
        
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowSettings(!showSettings)}
          className={cn(
            "gap-2 transition-colors",
            showSettings && "bg-primary/10 border-primary"
          )}
        >
          <Settings2 className="w-4 h-4" />
          参数设置
        </Button>
      </div>

      {/* Settings Panel - Collapsible */}
      {showSettings && (
        <div className="flex-shrink-0 mb-6 p-5 rounded-2xl bg-muted/30 border border-border/50 animate-fade-in">
          <div className="flex items-center gap-8 flex-wrap">
            {/* Aspect Ratio */}
            <div className="flex items-center gap-4">
              <Label className="text-sm text-muted-foreground whitespace-nowrap">画面比例</Label>
              <div className="flex gap-2">
                {[
                  { value: "16:9", label: "横屏" },
                  { value: "9:16", label: "竖屏" },
                ].map((ratio) => (
                  <button
                    key={ratio.value}
                    onClick={() => updateTaskCard({ aspectRatio: ratio.value as "16:9" | "9:16" })}
                    className={cn(
                      "flex items-center gap-2 px-4 py-2 rounded-xl border-2 transition-all text-sm",
                      taskCard.aspectRatio === ratio.value
                        ? "border-primary bg-primary/10 text-primary font-medium"
                        : "border-border/50 hover:border-primary/50"
                    )}
                  >
                    <div className={cn(
                      "rounded border-2 transition-colors",
                      taskCard.aspectRatio === ratio.value ? "border-primary" : "border-muted-foreground/50",
                      ratio.value === "16:9" ? "w-6 h-4" : "w-4 h-6"
                    )} />
                    {ratio.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Divider */}
            <div className="w-px h-8 bg-border" />

            {/* Duration */}
            <div className="flex items-center gap-4">
              <Label className="text-sm text-muted-foreground whitespace-nowrap">时长</Label>
              <div className="flex items-center gap-3 w-64">
                <Slider
                  value={[taskCard.duration_seconds ?? 20]}
                  min={0}
                  max={60}
                  step={1}
                  onValueChange={(v) => updateTaskCard({ duration_seconds: v?.[0] ?? 20 })}
                />
                <Badge variant="secondary" className="text-xs tabular-nums">
                  {duration_label}
                </Badge>
              </div>
            </div>

            {/* Divider */}
            <div className="w-px h-8 bg-border" />

            {/* Asset source mode */}
            <div className="flex items-center gap-4">
              <Label className="text-sm text-muted-foreground whitespace-nowrap">素材模式</Label>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="rounded-xl">
                    {asset_sources_label}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuCheckboxItem
                    checked={!asset_sources.length}
                    onSelect={(e) => e.preventDefault()}
                    onCheckedChange={() => updateTaskCard({ asset_sources: [] })}
                  >
                    Auto
                  </DropdownMenuCheckboxItem>
                  {(
                    [
                      { key: "ai_videos", label: "AI video" },
                      { key: "ai_images", label: "AI image" },
                      { key: "my_uploaded_assets", label: "My uploaded assets" },
                      { key: "stock_videos", label: "Stock videos" },
                    ] as const
                  ).map((opt) => (
                    <DropdownMenuCheckboxItem
                      key={opt.key}
                      checked={asset_sources.includes(opt.key)}
                      onSelect={(e) => e.preventDefault()}
                      onCheckedChange={(checked) => {
                        const next = checked
                          ? Array.from(new Set([...asset_sources, opt.key]))
                          : asset_sources.filter((x) => x !== opt.key);
                        updateTaskCard({ asset_sources: next as AssetSource[] });
                      }}
                    >
                      {opt.label}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <div className="w-px h-8 bg-border" />

            {/* Reference */}
            <div className="flex items-center gap-4">
              <Label className="text-sm text-muted-foreground whitespace-nowrap">参考</Label>
              <div className="flex items-center gap-2 flex-wrap">
                <input
                  type="file"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                  id="asset-upload"
                  accept="image/*,video/*"
                />

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="rounded-xl">
                      <Link2 className="w-4 h-4 mr-2" />
                      参考
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onClick={() => setUrlDialogOpen(true)}>
                      URL
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => document.getElementById("asset-upload")?.click()}
                    >
                      Files
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                {reference_urls.length ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    {reference_urls.map((url, index) => {
                      const is_video = /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url);
                      return (
                        <div
                          key={url}
                          className="relative w-16 h-16 rounded-xl overflow-hidden border border-border/50 bg-muted/20"
                          title={url}
                        >
                          {is_video ? (
                            <video
                              src={url}
                              muted
                              playsInline
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <img
                              src={url}
                              alt=""
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                          )}
                          <button
                            onClick={() =>
                              updateTaskCard({
                                reference_urls: reference_urls.filter((_, i) => i !== index),
                              })
                            }
                            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/50 hover:bg-black/70 text-white flex items-center justify-center"
                            aria-label="删除参考素材"
                            type="button"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                    {creationType === "video" && isResolvingMedia ? (
                      <span className="text-xs text-muted-foreground">解析中...</span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Script Editor - Full Focus */}
      <div className="flex-1 flex flex-col min-h-0">
        {isGenerating ? (
          <div className="flex-1 rounded-2xl bg-gradient-to-br from-primary/5 via-accent/5 to-purple/5 flex items-center justify-center relative overflow-hidden border border-border/30">
            <div className="absolute inset-0 bg-gradient-to-r from-primary/5 via-accent/5 to-purple/5 animate-pulse" />
            
            <div className="text-center relative z-10">
              <div className="w-20 h-20 rounded-full gradient-brand mx-auto mb-6 flex items-center justify-center shadow-glow-primary animate-pulse">
                <Loader2 className="w-10 h-10 animate-spin text-primary-foreground" />
              </div>
              <p className="text-lg font-semibold text-foreground">AI 正在创作脚本...</p>
              <p className="text-sm text-muted-foreground mt-2">基于选题和模板智能生成中</p>
              
              <div className="flex justify-center gap-1.5 mt-6">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="w-2 h-2 rounded-full gradient-brand animate-bounce"
                    style={{ animationDelay: `${i * 0.15}s` }}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : scriptError ? (
          <div className="flex-1 rounded-2xl border border-border/30 bg-card/50 overflow-hidden flex items-center justify-center">
            <div className="max-w-lg px-6 text-center">
              <p className="text-lg font-semibold mb-2">脚本生成失败</p>
              <p className="text-sm text-muted-foreground mb-5 line-clamp-3">{scriptError}</p>
              <Button
                onClick={() => setScriptError(null)}
                className="rounded-xl"
              >
                重试
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0 rounded-2xl border border-border/30 bg-card/50 overflow-hidden">
            {/* Editor Header */}
            <div className="flex-shrink-0 px-6 py-4 border-b border-border/30 bg-muted/20 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Brain className="w-5 h-5 text-primary" />
                <span className="font-semibold">AI 生成脚本</span>
                <Badge variant="outline" className="text-xs gap-1">
                  <Sparkles className="w-3 h-3" />
                  可编辑
                </Badge>
              </div>
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 px-3 gap-2"
                  onClick={() => {
                    const current_prompt =
                      taskCard.script_prompt && taskCard.script_prompt.trim()
                        ? taskCard.script_prompt
                        : build_default_prompt;
                    setPromptDraft(current_prompt);
                    setPromptDialogOpen(true);
                    if (!token) {
                      return;
                    }
                    void (async () => {
                      try {
                        const latest = await get_script_prompt({ token });
                        const effective = latest && latest.trim() ? latest : build_default_prompt;
                        updateTaskCard({ script_prompt: effective });
                        setPromptDraft(effective);
                      } catch {
                        const fallback =
                          taskCard.script_prompt && taskCard.script_prompt.trim()
                            ? taskCard.script_prompt
                            : build_default_prompt;
                        setPromptDraft(fallback);
                      }
                    })();
                  }}
                >
                  <MessageSquareText className="w-4 h-4" />
                  提示词
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 px-3 gap-2"
                  disabled={
                    isGenerating ||
                    isResolvingMedia ||
                    !token ||
                    Boolean(taskCard.script_generation_inflight)
                  }
                  onClick={() => void run_generate_script({ force: true })}
                >
                  <RotateCcw className="w-4 h-4" />
                  重新生成脚本
                </Button>
                <span className="text-xs text-muted-foreground">{taskCard.script.length} 字</span>
              </div>
            </div>
            
            {/* Editor Content */}
            <div className="flex-1 p-6 overflow-auto">
              <Textarea
                value={taskCard.script}
                onChange={(e) => updateTaskCard({ script: e.target.value })}
                onBlur={() => void persist_draft()}
                placeholder="在此编辑脚本内容..."
                className="h-full resize-none text-base leading-relaxed border-0 focus-visible:ring-0 bg-transparent p-0 overflow-y-auto"
              />
            </div>
          </div>
        )}
      </div>

      {/* Footer - Generate Button */}
      <div className="flex-shrink-0 pt-6">
        <Button
          onClick={handleGenerate}
          disabled={isGenerating || !taskCard.script || isResolvingMedia || Boolean(scriptError)}
          className="w-full h-14 text-lg gap-3 rounded-2xl shadow-2xl transition-all duration-300 gradient-brand hover:shadow-glow-primary disabled:opacity-50"
        >
          <Sparkles className="w-5 h-5" />
          确认生成
        </Button>
      </div>

      <Dialog open={urlDialogOpen} onOpenChange={setUrlDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>添加参考 URL</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="请输入可公网访问的图片/视频 URL"
            />
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setUrlDialogOpen(false);
                  setUrlInput("");
                }}
              >
                取消
              </Button>
              <Button
                onClick={() => {
                  const url = urlInput.trim();
                  if (!url) return;
                  if (reference_urls.includes(url)) {
                    setUrlDialogOpen(false);
                    setUrlInput("");
                    return;
                  }
                  updateTaskCard({ reference_urls: [...reference_urls, url] });
                  setUrlDialogOpen(false);
                  setUrlInput("");
                }}
              >
                确认
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={promptDialogOpen} onOpenChange={setPromptDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageSquareText className="w-5 h-5" />
              生成脚本提示词
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Textarea
              value={promptDraft}
              onChange={(e) => setPromptDraft(e.target.value)}
              placeholder="在此编辑生成脚本的提示词..."
              className="min-h-[340px] resize-none"
            />
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                className="gap-2"
                onClick={() => setPromptDraft(build_default_prompt)}
              >
                <RotateCcw className="w-4 h-4" />
                重新生成提示词
              </Button>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" onClick={() => setPromptDialogOpen(false)}>
                  取消
                </Button>
                <Button
                  type="button"
                  data-testid="script-prompt-save"
                  onClick={() => {
                    if (!token) {
                      toast({ title: "未登录", description: "请先登录后再保存提示词" });
                      return;
                    }
                    void (async () => {
                      try {
                        const latest = await update_script_prompt({ token, prompt: promptDraft });
                        updateTaskCard({ script_prompt: latest });
                        setPromptDialogOpen(false);
                        toast({ title: "已保存", description: "下次生成脚本将使用最新提示词" });
                      } catch (e: unknown) {
                        toast({ title: "保存失败", description: error_to_message(e, "保存失败") });
                      }
                    })();
                  }}
                  className="gap-2"
                >
                  保存
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
