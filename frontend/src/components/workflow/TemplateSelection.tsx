import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Download, Layout, Play } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useWorkflow } from "@/context/WorkflowContext";
import type { Template } from "@/types/workflow";
import { TOPIC_CATEGORIES } from "@/types/workflow";
import { list_topics } from "@/features/topics/api";
import type { TopicCategory, TopicItem, TopicSecondaryTag } from "@/features/topics/types";
import { useAuthStore } from "@/features/auth/store";
import { create_video_history } from "@/features/templated/api";

const WORKFLOW_AUTH_REQUIRED_EVENT = "ccuriage:workflow-auth-required";
const SECONDARY_TAGS: TopicSecondaryTag[] = ["小红书", "视频号", "抖音", "快手"];
const PAGE_SIZE = 20;

export const TemplateSelection = () => {
  const { creationType, setSelectedTemplate, selectedTemplate, selectedTopic } = useWorkflow();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const token = useAuthStore((s) => s.token) ?? "";
  const [activeCategory, setActiveCategory] = useState<TopicCategory>("recommended");
  const [selectedSecondaryTag, setSelectedSecondaryTag] = useState<TopicSecondaryTag | null>(null);
  const [page, setPage] = useState(1);
  const [actionDialogItem, setActionDialogItem] = useState<TopicItem | null>(null);
  const [videoDialogItem, setVideoDialogItem] = useState<TopicItem | null>(null);

  const categoryTabs = useMemo(
    () => TOPIC_CATEGORIES.filter((item) => item.id !== "custom"),
    []
  );
  const canSelectSecondaryTag = activeCategory !== "recommended";

  useEffect(() => {
    if (canSelectSecondaryTag) {
      return;
    }
    setSelectedSecondaryTag(null);
  }, [canSelectSecondaryTag]);

  useEffect(() => {
    setPage(1);
  }, [activeCategory, selectedSecondaryTag]);

  const templatesQuery = useQuery({
    queryKey: ["template-topics", activeCategory, selectedSecondaryTag, page],
    queryFn: async () => {
      const offset = (page - 1) * PAGE_SIZE;
      if (activeCategory === "recommended") {
        return await list_topics({
          isTrending: true,
          hasVideo: true,
          limit: PAGE_SIZE,
          offset,
        });
      }
      return await list_topics({
        category: activeCategory,
        secondaryTag: selectedSecondaryTag ?? undefined,
        isTrending: true,
        hasVideo: true,
        limit: PAGE_SIZE,
        offset,
      });
    },
    staleTime: 60_000,
  });

  const templates = templatesQuery.data?.items ?? [];
  const total = templatesQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasNextPage = page < totalPages;
  const canPrevPage = page > 1;
  const getTemplateVideoUrl = (item: TopicItem): string | null =>
    item.templateLinkUrl ?? item.linkUrl ?? null;

  const toWorkflowTemplate = (item: TopicItem): Template => ({
    id: item.id,
    name: item.title,
    type: creationType ?? "video",
    thumbnail: getTemplateVideoUrl(item) ?? "",
    description: "",
  });

  const handleSelectTemplate = (item: TopicItem) => {
    setSelectedTemplate(toWorkflowTemplate(item));
    navigate("/video/script");
  };

  const recordHistory = async (item: TopicItem) => {
    if (!token) return;
    const templateVideoUrl = getTemplateVideoUrl(item);
    if (!templateVideoUrl) return;
    try {
      await create_video_history({
        token,
        payload: {
          video_url: templateVideoUrl,
          topic_title: selectedTopic?.title ?? item.category,
          template_id: String(item.id),
          template_name: item.title,
          thumbnail_url: templateVideoUrl,
          script: "",
          skip_transfer: true,
        },
      });
      queryClient.invalidateQueries({ queryKey: ["history-videos"] });
    } catch (e) {
      console.error("Failed to record history", e);
      throw e;
    }
  };

  const handleDownload = async (item: TopicItem) => {
    if (!token) {
      window.dispatchEvent(new CustomEvent(WORKFLOW_AUTH_REQUIRED_EVENT));
      return;
    }
    const templateVideoUrl = getTemplateVideoUrl(item);
    if (!templateVideoUrl) return;

    // Show loading toast and await history recording
    toast.promise(recordHistory(item), {
      loading: "正在生成并保存记录，请稍候...",
      success: () => {
        const href = `/api/files/proxy?url=${encodeURIComponent(templateVideoUrl)}&download=true&filename=${encodeURIComponent(item.title)}`;
        const anchor = document.createElement("a");
        anchor.href = href;
        anchor.target = "_blank";
        anchor.rel = "noreferrer";
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        navigate("/video/topic");
        return "已保存记录，开始下载";
      },
      error: "保存历史记录失败",
    });
  };

  const handleCopy = async (item: TopicItem) => {
    if (!token) {
      window.dispatchEvent(new CustomEvent(WORKFLOW_AUTH_REQUIRED_EVENT));
      return;
    }
    const templateVideoUrl = getTemplateVideoUrl(item);
    if (!templateVideoUrl) return;
    
    toast.promise(recordHistory(item), {
      loading: "正在生成并保存记录，请稍候...",
      success: () => {
        navigator.clipboard.writeText(templateVideoUrl).catch(() => {
          console.error("Failed to copy text to clipboard");
        });
        navigate("/video/topic");
        return "已复制至剪贴板并保存记录";
      },
      error: "保存历史记录失败",
    });
  };

  return (
    <div className="h-full flex flex-col animate-fade-in relative">
      <div className="flex-shrink-0 mb-8">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-accent to-purple flex items-center justify-center shadow-glow">
            <Layout className="w-5 h-5 text-accent-foreground" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-foreground">
              选择爆款视频
            </h2>
            <p className="text-muted-foreground text-sm">
              选择一个可直接复用的爆款视频作为模板
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              快捷链接：
              <a
                href="https://www.nemovideo.com/"
                target="_blank"
                rel="noreferrer"
                className="ml-1 text-primary hover:underline"
              >
                Nemo
              </a>
            </p>
          </div>
        </div>
      </div>

      <div className="flex-shrink-0 mb-5">
        <div className="rounded-xl bg-gradient-to-r from-card/60 via-card/50 to-card/60 backdrop-blur-md border border-border/30 shadow-md p-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap gap-2">
              {categoryTabs.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={cn(
                    "px-4 py-2 rounded-full text-sm font-medium transition-all duration-300 border border-border/40 shadow-sm",
                    activeCategory === cat.id
                      ? "gradient-brand text-primary-foreground border-transparent"
                      : "bg-card/60 text-muted-foreground hover:text-foreground"
                  )}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full">
              <span className="text-xs text-muted-foreground">二级标签</span>
              {SECONDARY_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  disabled={!canSelectSecondaryTag}
                  onClick={() => {
                    if (!canSelectSecondaryTag) return;
                    setSelectedSecondaryTag((prev) => (prev === tag ? null : tag));
                  }}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs border transition-all duration-200",
                    selectedSecondaryTag === tag && canSelectSecondaryTag
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card/60 text-muted-foreground border-border/40",
                    canSelectSecondaryTag ? "hover:border-primary/40" : "opacity-50 cursor-not-allowed"
                  )}
                >
                  {tag}
                </button>
              ))}
              {!canSelectSecondaryTag ? (
                <span className="text-xs text-muted-foreground">请先选择一级分类</span>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto pr-2">
        {templatesQuery.isLoading ? (
          <div className="min-h-[40vh] flex items-center justify-center text-muted-foreground">加载中...</div>
        ) : templates.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {templates.map((item) => {
              const selected = selectedTemplate?.id === item.id;
              return (
                <div
                  key={item.id}
                  className={cn(
                    "rounded-2xl border overflow-hidden bg-card shadow-md transition-all",
                    selected && "ring-2 ring-primary border-primary/30"
                  )}
                >
                  <div 
                    className="relative bg-black/80 cursor-pointer group"
                    onClick={() => setVideoDialogItem(item)}
                  >
                    {getTemplateVideoUrl(item) ? (
                      <video
                        src={getTemplateVideoUrl(item)!}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-48 object-cover transition-transform duration-300 group-hover:scale-105"
                        onLoadedData={(event) => {
                          event.currentTarget.currentTime = 0.01;
                          event.currentTarget.pause();
                        }}
                      />
                    ) : (
                      <div className="w-full h-48 bg-muted flex items-center justify-center text-muted-foreground text-sm">暂无视频</div>
                    )}
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                      <div className="w-12 h-12 rounded-full bg-black/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-sm">
                        <Play className="w-6 h-6 ml-1" />
                      </div>
                    </div>
                    <div className="absolute top-2 right-2 z-10">
                      <span className="px-2 py-1 rounded-full text-xs bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm">
                        爆款
                      </span>
                    </div>
                    {selected ? (
                      <div className="absolute top-2 left-2 z-10 w-6 h-6 rounded-full gradient-brand flex items-center justify-center shadow-md">
                        <Check className="w-4 h-4 text-primary-foreground" />
                      </div>
                    ) : null}
                  </div>

                  <div className="p-3 space-y-3">
                    <div className="text-sm font-medium line-clamp-2" title={item.title}>{item.title}</div>
                    <div className="flex justify-center">
                      <Button 
                        type="button" 
                        size="sm" 
                        className="w-full max-w-[140px]" 
                        onClick={() => setActionDialogItem(item)}
                      >
                        确认选择
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="min-h-[30vh] flex items-center justify-center text-muted-foreground">当前筛选条件暂无模板</div>
        )}

        <div className="flex items-center justify-center gap-3 mt-6 pb-4">
          <Button
            type="button"
            variant="outline"
            disabled={!canPrevPage}
            onClick={() => setPage((prev) => Math.max(1, prev - 1))}
          >
            上一页
          </Button>
          <span className="text-sm text-muted-foreground">第 {page} / {totalPages} 页</span>
          <Button
            type="button"
            variant="outline"
            disabled={!hasNextPage}
            onClick={() => setPage((prev) => prev + 1)}
          >
            下一页
          </Button>
          <span className="text-xs text-muted-foreground">共 {total} 条</span>
        </div>
      </div>

      {/* Action Dialog */}
      <Dialog open={!!actionDialogItem} onOpenChange={(open) => !open && setActionDialogItem(null)}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>请选择后续操作</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3 py-4">
            <Button 
              variant="default" 
              size="lg"
              className="w-full"
              onClick={() => {
                if (actionDialogItem) handleDownload(actionDialogItem);
                setActionDialogItem(null);
              }}
            >
              <Download className="w-5 h-5 mr-2" />
              下载视频
            </Button>
            <Button 
              variant="outline" 
              size="lg"
              className="w-full"
              onClick={() => {
                if (actionDialogItem) void handleCopy(actionDialogItem);
                setActionDialogItem(null);
              }}
            >
              <Copy className="w-5 h-5 mr-2" />
              复制链接
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Video Playback Dialog */}
      <Dialog open={!!videoDialogItem} onOpenChange={(open) => {
        if (!open) {
          setVideoDialogItem(null);
        }
      }}>
        <DialogContent className="sm:max-w-[500px] p-0 overflow-hidden bg-black/95 border-border/50 flex flex-col items-center">
          {videoDialogItem && getTemplateVideoUrl(videoDialogItem) ? (
            <div className="relative w-full flex justify-center bg-black outline-none focus:outline-none ring-0 focus:ring-0">
              <video
                src={getTemplateVideoUrl(videoDialogItem)!}
                controls
                autoPlay
                playsInline
                className="max-h-[70vh] w-auto object-contain outline-none focus:outline-none ring-0 focus:ring-0"
              />
            </div>
          ) : (
            <div className="w-full h-[400px] flex items-center justify-center text-muted-foreground bg-muted/20">
              暂无视频可播放
            </div>
          )}
          <div className="w-full p-4 bg-background border-t border-border/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="w-full sm:flex-1 min-w-0 pr-0 sm:pr-4">
              <p className="text-sm font-medium line-clamp-2 text-foreground" title={videoDialogItem?.title}>
                {videoDialogItem?.title}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
              <Button 
                type="button" 
                variant="secondary" 
                size="sm"
                onClick={() => {
                  if (videoDialogItem) handleDownload(videoDialogItem);
                  setVideoDialogItem(null);
                }}
              >
                <Download className="w-4 h-4 mr-1.5" />
                下载
              </Button>
              <Button 
                type="button" 
                variant="secondary" 
                size="sm"
                onClick={() => {
                  if (videoDialogItem) void handleCopy(videoDialogItem);
                  setVideoDialogItem(null);
                }}
              >
                <Copy className="w-4 h-4 mr-1.5" />
                复制
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
