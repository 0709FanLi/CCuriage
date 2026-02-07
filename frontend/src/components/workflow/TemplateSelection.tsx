import { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { Check, Layout } from "lucide-react";
import { cn } from "@/lib/utils";
import { useWorkflow } from "@/context/WorkflowContext";
import type { Template } from "@/types/workflow";
import { SelectionTransition } from "@/components/ui/SelectionTransition";
import { useInfiniteQuery } from "@tanstack/react-query";
import { list_medeo_recipes_page } from "@/features/medeo/api";
import { useNavigate } from "react-router-dom";

const gradients = [
  "from-primary/20 via-accent/10 to-purple/20",
  "from-accent/20 via-purple/10 to-primary/20",
  "from-purple/20 via-primary/10 to-accent/20",
  "from-primary/15 to-accent/25",
  "from-accent/15 to-purple/25",
  "from-purple/15 to-primary/25",
];

type UseInViewArgs = {
  root: Element | null;
  root_margin?: string;
  threshold?: number;
};

function use_in_view(ref: React.RefObject<Element | null>, args: UseInViewArgs): boolean {
  const [in_view, set_in_view] = useState(false);

  useEffect(() => {
    const target = ref.current;
    if (!target) return;

    const obs = new IntersectionObserver(
      (entries) => {
        const e = entries[0];
        set_in_view(Boolean(e?.isIntersecting));
      },
      {
        root: args.root,
        rootMargin: args.root_margin ?? "300px 0px 300px 0px",
        threshold: args.threshold ?? 0.25,
      }
    );

    obs.observe(target);
    return () => obs.disconnect();
  }, [args.root, args.root_margin, args.threshold, ref]);

  return in_view;
}

function TemplatePreviewMedia(props: {
  thumbnail: string;
  sample_video_url?: string;
  alt: string;
  root: Element | null;
}) {
  const { thumbnail, sample_video_url, alt, root } = props;
  const media_ref = useRef<HTMLDivElement | null>(null);
  const video_ref = useRef<HTMLVideoElement | null>(null);
  const in_view = use_in_view(media_ref, { root });
  const [ever_activated, set_ever_activated] = useState(false);

  useEffect(() => {
    if (sample_video_url && in_view) set_ever_activated(true);
  }, [in_view, sample_video_url]);

  useEffect(() => {
    const el = video_ref.current;
    if (!el) return;

    if (in_view) {
      const p = el.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          // Autoplay may be blocked in some environments.
        });
      }
      return;
    }

    el.pause();
    try {
      if (el.readyState >= 1) {
        // Keep the first frame when paused out of view.
        el.currentTime = 0;
      }
    } catch {
      // ignore seek errors
    }
  }, [in_view, ever_activated]);

  return (
    <div ref={media_ref}>
      {ever_activated && sample_video_url ? (
        <video
          key={sample_video_url}
          src={sample_video_url}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster={thumbnail || undefined}
          className="block w-full h-auto"
          ref={video_ref}
        />
      ) : thumbnail ? (
        <img alt={alt} src={thumbnail} className="block w-full h-auto" loading="lazy" />
      ) : (
        <div className="w-full min-h-64" />
      )}
    </div>
  );
}

export const TemplateSelection = () => {
  const { creationType, selectedTopic, setSelectedTemplate, selectedTemplate } = useWorkflow();
  const [selectedForTransition, setSelectedForTransition] = useState<Template | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [showNextPageButton, setShowNextPageButton] = useState(false);
  const navigate = useNavigate();

  const recipes_query = useInfiniteQuery({
    queryKey: ["medeo-recipes"],
    queryFn: ({ pageParam }) =>
      list_medeo_recipes_page({ limit: 100, order: "desc", cursor: pageParam ?? null }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.has_more ? last.next_cursor : null),
    staleTime: 60_000,
  });

  type TemplateCard = Template & {
    sampleVideoUrl?: string;
    isFree?: boolean;
    isNew?: boolean;
  };

  const templates = useMemo<TemplateCard[]>(() => {
    const type = creationType ?? "video";
    const list = (recipes_query.data?.pages ?? []).flatMap((p) => p.list);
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
      description: "",
      sampleVideoUrl: r.video_url ?? "",
      isFree: Boolean(r.is_free),
      isNew: Boolean(r.is_new),
    }));
  }, [creationType, recipes_query.data]);

  const scroll_ref = useRef<HTMLDivElement | null>(null);
  const sentinel_ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = sentinel_ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const e = entries[0];
        const visible = Boolean(e?.isIntersecting);
        if (!recipes_query.hasNextPage) {
          setShowNextPageButton(false);
          return;
        }
        setShowNextPageButton(visible);
      },
      { root: null, rootMargin: "800px 0px 800px 0px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [recipes_query.hasNextPage, recipes_query.isFetchingNextPage, recipes_query.fetchNextPage]);

  const handleSelectTemplate = (template: Template) => {
    setSelectedForTransition(template);
  };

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
        <div className="columns-2 gap-4 sm:columns-3 lg:columns-4">
          {recipes_query.isLoading ? (
            [...Array(6)].map((_, i) => (
              <div
                // eslint-disable-next-line react/no-array-index-key
                key={i}
                className="mb-4 break-inside-avoid rounded-2xl bg-card border border-border/50 animate-pulse"
              >
                <div className="w-full aspect-[9/16] rounded-2xl bg-muted/50" />
              </div>
            ))
          ) : (
            templates.map((template, index) => (
            <div
              key={template.id}
              role="button"
              tabIndex={0}
              onClick={() => handleSelectTemplate(template)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleSelectTemplate(template);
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
              style={{ animationDelay: `${index * 80}ms` }}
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
                    gradients[index % gradients.length]
                  )}
                >
                  <TemplatePreviewMedia
                    thumbnail={template.thumbnail}
                    sample_video_url={template.sampleVideoUrl}
                    alt={template.name}
                    root={scroll_ref.current}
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
                      <div className="w-full rounded-2xl bg-white/90 backdrop-blur px-4 py-3 text-center text-sm font-medium text-black/90">
                        Use this recipe ↗
                      </div>
                    </div>
                  </div>
                </div>

                {/* Hover glow */}
                <div className="absolute -bottom-10 -right-10 w-32 h-32 bg-accent/20 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
              </div>
            </div>
          ))
          )}
        </div>

        {/* Infinite scroll sentinel (must be OUTSIDE columns) */}
        <div ref={sentinel_ref} className="h-12" />

        {/* Next page (manual) */}
        {showNextPageButton && recipes_query.hasNextPage ? (
          <div className="pb-6 flex justify-center">
            <button
              type="button"
              className={cn(
                "px-6 py-3 rounded-2xl font-medium",
                "bg-white/90 backdrop-blur text-black/90 border border-black/10",
                "hover:bg-white transition-colors",
                "disabled:opacity-60 disabled:cursor-not-allowed"
              )}
              disabled={recipes_query.isFetchingNextPage}
              onClick={() => {
                setShowNextPageButton(false);
                void recipes_query.fetchNextPage();
              }}
            >
              {recipes_query.isFetchingNextPage ? "加载中…" : "下一页"}
            </button>
          </div>
        ) : null}

        {/* Loading next page skeleton */}
        {recipes_query.isFetchingNextPage ? (
          <div className="mt-2 columns-2 gap-4 sm:columns-3 lg:columns-4">
            {[...Array(6)].map((_, i) => (
              <div
                // eslint-disable-next-line react/no-array-index-key
                key={i}
                className="mb-4 break-inside-avoid rounded-2xl bg-card border border-border/50 animate-pulse"
              >
                <div className="w-full min-h-64 rounded-2xl bg-muted/50" />
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
};
