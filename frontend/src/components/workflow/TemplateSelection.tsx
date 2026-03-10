import { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { Check, Layout, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useWorkflow } from "@/context/WorkflowContext";
import type { Template } from "@/types/workflow";
import { SelectionTransition } from "@/components/ui/SelectionTransition";
import { useInfiniteQuery } from "@tanstack/react-query";
import { list_medeo_recipes_page } from "@/features/medeo/api";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const gradients = [
  "from-primary/20 via-accent/10 to-purple/20",
  "from-accent/20 via-purple/10 to-primary/20",
  "from-purple/20 via-primary/10 to-accent/20",
  "from-primary/15 to-accent/25",
  "from-accent/15 to-purple/25",
  "from-purple/15 to-primary/25",
];
const skeletonHeights = [
  "h-56",
  "h-72",
  "h-64",
  "h-80",
  "h-60",
  "h-72",
  "h-52",
  "h-68",
];

function TemplatePreviewMedia(props: {
  thumbnail: string;
  alt: string;
  priority?: boolean;
  onReady?: () => void;
}) {
  const { thumbnail, alt, priority = false, onReady } = props;
  return (
    <div>
      {thumbnail ? (
        <img
          alt={alt}
          src={thumbnail}
          className="block w-full h-auto"
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={priority ? "high" : "auto"}
          onLoad={onReady}
          onError={onReady}
        />
      ) : (
        <div className="w-full min-h-64" />
      )}
    </div>
  );
}

type TemplateCard = Template & {
  videoUrl?: string;
  highlightVideoUrl?: string;
  isFree?: boolean;
  isNew?: boolean;
  description?: string;
  userPrompt?: string;
  label?: string;
};

export const TemplateSelection = () => {
  const { creationType, selectedTopic, setSelectedTemplate, selectedTemplate } = useWorkflow();
  const [selectedForTransition, setSelectedForTransition] = useState<Template | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const navigate = useNavigate();
  const [recipePreview, setRecipePreview] = useState<TemplateCard | null>(null);
  const [recipeOrientation, setRecipeOrientation] = useState<"portrait" | "landscape">(
    "landscape"
  );
  const [mediaAspectRatio, setMediaAspectRatio] = useState<number | null>(null);
  const [initialVisualReady, setInitialVisualReady] = useState(false);
  const [initialLoadedCount, setInitialLoadedCount] = useState(0);
  const initialLoadedIdsRef = useRef<Set<string>>(new Set());
  const hasPreviewVideo = Boolean(
    recipePreview?.videoUrl || recipePreview?.highlightVideoUrl
  );

  const [colCount, setColCount] = useState(4);
  useEffect(() => {
    const updateCols = () => {
      if (window.innerWidth >= 1024) setColCount(4);
      else if (window.innerWidth >= 640) setColCount(3);
      else setColCount(2);
    };
    updateCols();
    window.addEventListener("resize", updateCols);
    return () => window.removeEventListener("resize", updateCols);
  }, []);

  const recipes_query = useInfiniteQuery({
    queryKey: ["medeo-recipes"],
    queryFn: ({ pageParam }) =>
      list_medeo_recipes_page({ limit: 20, order: "desc", cursor: pageParam ?? null }),
    initialPageParam: null as string | null,
    getNextPageParam: (last, all_pages) => {
      if (!last.has_more) return null;
      const next = last.next_cursor ?? null;
      if (!next) return null;

      // Backend pagination guard:
      // if cursor doesn't advance or this page has no new recipe ids,
      // stop pagination to avoid infinite repeated requests.
      const prev_page = all_pages.length >= 2 ? all_pages[all_pages.length - 2] : null;
      if (prev_page?.next_cursor === next) {
        return null;
      }

      const prev_ids = new Set(
        all_pages
          .slice(0, -1)
          .flatMap((p) => (Array.isArray(p?.list) ? p.list : []))
          .map((item) => String(item?.id ?? ""))
          .filter(Boolean)
      );
      const has_new_ids = (Array.isArray(last.list) ? last.list : []).some(
        (item) => !prev_ids.has(String(item?.id ?? ""))
      );
      if (!has_new_ids) {
        return null;
      }

      return next;
    },
    staleTime: 60_000,
  });

  const templates = useMemo<TemplateCard[]>(() => {
    const type = creationType ?? "video";
    const list = (recipes_query.data?.pages ?? []).flatMap((p) =>
      Array.isArray(p?.list) ? p.list : []
    );
    const seen = new Set<string>();
    const deduped = list.filter((r) => {
      const id = String(r.id ?? "").trim();
      if (!id) return false;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    return deduped.map((r) => ({
      id: r.id,
      name: r.name,
      type,
      thumbnail: r.thumb_url ?? "",
      videoUrl: r.video_url ?? "",
      highlightVideoUrl: r.highlight_video_url ?? "",
      isFree: Boolean(r.is_free),
      isNew: Boolean(r.is_new),
      description: r.description ?? "",
      userPrompt: r.user_prompt ?? "",
      label: r.label ?? "",
    }));
  }, [creationType, recipes_query.data]);

  const scroll_ref = useRef<HTMLDivElement | null>(null);
  const load_more_ref = useRef<HTMLDivElement | null>(null);
  const fetching_next_ref = useRef(false);
  const has_user_scrolled_ref = useRef(false);
  const last_fetch_done_at_ref = useRef(0);
  const LOAD_MORE_COOLDOWN_MS = 2000;
  const initial_batch_ids = useMemo(
    () => templates.slice(0, 8).map((t) => t.id),
    [templates]
  );
  const initial_batch_id_set = useMemo(
    () => new Set(initial_batch_ids),
    [initial_batch_ids]
  );
  const initial_batch_signature = initial_batch_ids.join("|");

  useEffect(() => {
    if (recipes_query.isLoading) return;
    if (!initial_batch_ids.length) {
      setInitialVisualReady(true);
      return;
    }
    initialLoadedIdsRef.current = new Set();
    setInitialLoadedCount(0);
    setInitialVisualReady(false);
  }, [initial_batch_signature, recipes_query.isLoading, initial_batch_ids.length]);

  useEffect(() => {
    if (recipes_query.isLoading) return;
    if (!templates.length) return;
    if (initialVisualReady) return;
    const timer = window.setTimeout(() => {
      setInitialVisualReady(true);
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [initialVisualReady, recipes_query.isLoading, templates.length]);

  useEffect(() => {
    if (recipes_query.isLoading) return;
    if (!initial_batch_ids.length) return;
    if (initialLoadedCount >= initial_batch_ids.length) {
      setInitialVisualReady(true);
    }
  }, [initialLoadedCount, initial_batch_ids.length, recipes_query.isLoading]);

  const mark_template_media_ready = useCallback(
    (template_id: string) => {
      if (!initial_batch_id_set.has(template_id)) return;
      if (initialLoadedIdsRef.current.has(template_id)) return;
      initialLoadedIdsRef.current.add(template_id);
      setInitialLoadedCount((prev) => prev + 1);
    },
    [initial_batch_id_set]
  );

  useEffect(() => {
    const root = scroll_ref.current;
    if (!root) return;
    const onScroll = () => {
      has_user_scrolled_ref.current = true;
    };
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => root.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const root = scroll_ref.current;
    const sentinel = load_more_ref.current;
    if (!root || !sentinel) return;
    if (!recipes_query.hasNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting) return;
        if (!has_user_scrolled_ref.current) return;
        if (!recipes_query.hasNextPage) return;
        if (recipes_query.isFetchingNextPage) return;
        if (fetching_next_ref.current) return;
        if (Date.now() - last_fetch_done_at_ref.current < LOAD_MORE_COOLDOWN_MS) return;
        fetching_next_ref.current = true;
        void recipes_query.fetchNextPage().finally(() => {
          fetching_next_ref.current = false;
          last_fetch_done_at_ref.current = Date.now();
        });
      },
      { root, rootMargin: "200px 0px", threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    recipes_query.hasNextPage,
    recipes_query.isFetchingNextPage,
    recipes_query.fetchNextPage,
  ]);

  const handleSelectTemplate = (template: Template) => {
    setSelectedForTransition(template);
  };

  const handleOpenRecipe = (template: TemplateCard) => {
    setRecipePreview(template);
  };

  useEffect(() => {
    if (hasPreviewVideo) {
      setRecipeOrientation("landscape");
      setMediaAspectRatio(null);
      return;
    }

    if (!recipePreview?.thumbnail) {
      setRecipeOrientation("landscape");
      setMediaAspectRatio(null);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      if (img.naturalWidth && img.naturalHeight) {
        setMediaAspectRatio(img.naturalWidth / img.naturalHeight);
        setRecipeOrientation(
          img.naturalHeight > img.naturalWidth ? "portrait" : "landscape"
        );
      }
    };
    img.src = recipePreview.thumbnail;
    return () => {
      cancelled = true;
    };
  }, [hasPreviewVideo, recipePreview?.thumbnail]);


  const handleTransitionComplete = useCallback(() => {
    if (selectedForTransition) {
      setSelectedTemplate(selectedForTransition);
      if (creationType === "video") navigate("/video/script");
    }
  }, [creationType, navigate, selectedForTransition, setSelectedTemplate]);

  return (
    <div className="h-full flex flex-col animate-fade-in relative">
      {/* Selection Transition */}
      <SelectionTransition
        isActive={!!selectedForTransition}
        title={selectedForTransition?.name || ""}
        onComplete={handleTransitionComplete}
      />
      <Dialog
        open={Boolean(recipePreview)}
        onOpenChange={(open) => (!open ? setRecipePreview(null) : null)}
      >
        <DialogContent style={{ backgroundColor: "#ffffff" }} className="max-w-none w-[min(1200px,96vw)] h-[min(80vh,720px)] p-0 overflow-hidden backdrop-blur-xl border-border/50">
          {recipePreview ? (
            <div className="grid h-full min-h-0 gap-0 md:grid-cols-[minmax(0,1.55fr)_minmax(0,0.85fr)]">
              <div className="bg-white flex h-full min-h-0 items-center justify-center p-3 md:p-4">
                <div
                  className="flex h-full w-full min-h-0 items-center justify-center bg-black rounded-2xl"
                >
                  <div
                    className="relative overflow-hidden rounded-2xl bg-black shadow-sm ring-1 ring-white/10"
                    style={
                      (mediaAspectRatio ?? (recipeOrientation === "portrait" ? 9 / 16 : 16 / 9))
                        ? {
                            aspectRatio: String(
                              mediaAspectRatio ??
                                (recipeOrientation === "portrait" ? 9 / 16 : 16 / 9)
                            ),
                            maxWidth: "100%",
                            maxHeight: "100%",
                            width: recipeOrientation === "landscape" ? "100%" : "auto",
                            height: recipeOrientation === "portrait" ? "100%" : "auto",
                          }
                        : {
                            maxWidth: "100%",
                            maxHeight: "100%",
                            width: "100%",
                            height: "100%",
                          }
                    }
                  >
                    {(() => {
                      const portraitFirst =
                        recipeOrientation === "portrait"
                          ? (recipePreview.videoUrl || recipePreview.highlightVideoUrl)
                          : (recipePreview.highlightVideoUrl || recipePreview.videoUrl);
                      const previewVideoUrl = portraitFirst || "";

                      if (previewVideoUrl) {
                        return (
                          <video
                            key={previewVideoUrl}
                            src={previewVideoUrl}
                            autoPlay
                            muted
                            controls
                            playsInline
                            preload="metadata"
                            onCanPlay={(event) => {
                              // Ensure autoplay starts when media is ready.
                              void event.currentTarget.play().catch(() => {
                                // Ignore autoplay rejection from browser policy.
                              });
                            }}
                            onLoadedMetadata={(event) => {
                              const el = event.currentTarget;
                              if (!el.videoWidth || !el.videoHeight) return;
                              setMediaAspectRatio(el.videoWidth / el.videoHeight);
                              const o =
                                el.videoHeight > el.videoWidth ? "portrait" : "landscape";
                              setRecipeOrientation((prev) => (prev === o ? prev : o));
                            }}
                            className={cn(
                              "w-full h-full bg-black",
                              recipeOrientation === "portrait" ? "object-cover" : "object-contain"
                            )}
                          />
                        );
                      }

                      return null;
                    })() ?? (recipePreview.thumbnail ? (
                      <img
                        src={recipePreview.thumbnail}
                        alt={recipePreview.name}
                        className={cn(
                          "w-full h-full bg-black",
                          recipeOrientation === "portrait" ? "object-cover" : "object-contain"
                        )}
                      />
                    ) : (
                      <div className="min-h-[320px]" />
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto p-6 md:min-w-[320px]">
                <DialogHeader className="space-y-2">
                  <div className="flex items-center gap-2">
                    {recipePreview.isNew ? (
                      <span className="px-2 py-0.5 rounded-full text-xs bg-primary/10 text-primary">
                        New
                      </span>
                    ) : null}
                    {recipePreview.label ? (
                      <span className="px-2 py-0.5 rounded-full text-xs bg-accent/15 text-accent-foreground">
                        {recipePreview.label}
                      </span>
                    ) : null}
                  </div>
                  <DialogTitle className="text-2xl font-bold">{recipePreview.name}</DialogTitle>
                </DialogHeader>
                <div className="space-y-3 text-sm text-muted-foreground">
                  <div>
                    <div className="text-xs uppercase tracking-wide text-muted-foreground/70">
                      Description
                    </div>
                    <div className="mt-1 text-foreground/90">
                      {recipePreview.description || "暂无描述"}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-wide text-muted-foreground/70">Prompt</div>
                    <div className="mt-1 text-foreground/90 whitespace-pre-wrap">
                      {recipePreview.userPrompt || "暂无提示词"}
                    </div>
                  </div>
                </div>
                <div className="pt-2">
                  <Button
                    type="button"
                    className="w-full"
                    data-testid="template-dialog-use-button"
                    onClick={() => {
                      handleSelectTemplate(recipePreview);
                      setRecipePreview(null);
                    }}
                  >
                    使用模板
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Header */}
      <div className="flex-shrink-0 mb-8">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-accent to-purple flex items-center justify-center shadow-glow">
            <Layout className="w-5 h-5 text-accent-foreground" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-foreground">
              选择模板
            </h2>
            <p className="text-muted-foreground text-sm">
              为「<span className="text-primary font-medium">{selectedTopic?.title}</span>」选择合适的{creationType === "video" ? "视频" : "图文"}模板
            </p>
          </div>
        </div>
      </div>

      {/* Templates Grid */}
      <div
        ref={scroll_ref}
        className="flex-1 overflow-y-auto pr-2"
        data-scroll-container
      >
        {recipes_query.isLoading ? (
          <div className="min-h-[50vh] flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="relative">
            <div
              className={cn(
                "flex gap-4 transition-opacity duration-150",
                !initialVisualReady && "opacity-0"
              )}
            >
              {Array.from({ length: colCount }).map((_, colIndex) => (
                <div key={colIndex} className="flex-1 flex flex-col gap-4">
                  {templates.filter((_, i) => i % colCount === colIndex).map((template, localIdx) => {
                    const originalIndex = templates.findIndex(t => t.id === template.id);
                    return (
                      <div
                        key={template.id}
                role="button"
                tabIndex={0}
                onClick={() => handleOpenRecipe(template)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleOpenRecipe(template);
                  }
                }}
                onMouseEnter={() => setHoveredId(template.id)}
                onMouseLeave={() => setHoveredId(null)}
                className={cn(
                  "group relative mb-4 break-inside-avoid rounded-2xl text-left transition-all duration-300",
                  "animate-slide-up focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selectedTemplate?.id === template.id
                    ? "bg-gradient-to-br from-primary via-accent to-purple p-[2px]"
                    : "bg-transparent"
                )}
                style={{ animationDelay: `${originalIndex * 80}ms` }}
                aria-label={`选择模板：${template.name}`}
              >
                <div
                  className={cn(
                    "relative rounded-[14px] overflow-hidden bg-card transition-all duration-300",
                    selectedTemplate?.id === template.id && "shadow-card-hover"
                  )}
                >
                  {/* Selected Indicator */}
                  {selectedTemplate?.id === template.id && (
                    <div className="absolute top-3 right-3 w-7 h-7 rounded-full gradient-brand flex items-center justify-center shadow-glow-primary animate-scale-in">
                      <Check className="w-4 h-4 text-primary-foreground" />
                    </div>
                  )}

                  {/* Cover (masonry/waterfall: let image decide height) */}
                  <div
                    className={cn(
                      "relative w-full overflow-hidden",
                      "bg-gradient-to-br",
                      gradients[originalIndex % gradients.length]
                    )}
                  >
                    <TemplatePreviewMedia
                      thumbnail={template.thumbnail}
                      alt={template.name}
                      priority={originalIndex < 8}
                      onReady={() => mark_template_media_ready(template.id)}
                    />

                    {/* Badges */}
                    <div className="absolute top-3 left-3 flex gap-2">
                      {template.isNew ? (
                        <span className="px-2 py-0.5 rounded-full text-xs bg-black/55 text-white backdrop-blur">
                          New
                        </span>
                      ) : null}
                    </div>
                    {template.isFree ? (
                      <div className="absolute top-3 right-3">
                        <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-[#F4D58D] text-black/90">
                          Free
                        </span>
                      </div>
                    ) : null}

                    {/* Hover overlay: use this recipe */}
                    <div
                      className={cn(
                        "absolute inset-0 transition-opacity duration-200",
                        hoveredId === template.id ? "opacity-100" : "opacity-0"
                      )}
                    >
                      <div className="absolute inset-0 bg-black/25" />
                      <div className="absolute inset-x-4 bottom-4">
                        <Button
                          type="button"
                          className="w-full rounded-2xl bg-white/90 backdrop-blur text-black/90 hover:bg-white"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleSelectTemplate(template);
                          }}
                        >
                          Use this recipe ↗
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* Hover glow */}
                  <div className="absolute -bottom-10 -right-10 w-32 h-32 bg-accent/20 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
                </div>
              </div>
                    );
                  })}
                </div>
              ))}
            </div>
            {!initialVisualReady && templates.length > 0 ? (
              <div className="absolute inset-0 z-10 pointer-events-none bg-background/70 backdrop-blur-[1px]">
                <div className="columns-2 gap-4 sm:columns-3 lg:columns-4">
                  {[...Array(12)].map((_, i) => (
                    <div
                      // eslint-disable-next-line react/no-array-index-key
                      key={i}
                      className={cn(
                        "mb-4 break-inside-avoid rounded-2xl bg-card/90 border border-border/50 animate-pulse",
                        skeletonHeights[i % skeletonHeights.length]
                      )}
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}

        {recipes_query.hasNextPage ? (
          <div ref={load_more_ref} className="h-1" aria-hidden="true" />
        ) : templates.length > 0 ? (
          <div className="pb-6 pt-2 text-center text-xs text-muted-foreground">已加载全部模板</div>
        ) : null}

        {/* Loading next page text */}
        {recipes_query.isFetchingNextPage ? (
          <div className="fixed inset-0 z-20 pointer-events-none flex items-center justify-center">
            <div className="rounded-full bg-background/80 p-3 backdrop-blur-sm border border-border/50">
              <Loader2 className="w-7 h-7 animate-spin text-muted-foreground" />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
