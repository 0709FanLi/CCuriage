import { useRef, useState, useMemo, useCallback, useEffect } from "react";
import { ExternalLink, Flame, Pencil, Plus, RefreshCw, Search, Sparkles, TrendingUp, Trash2 } from "lucide-react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useWorkflow } from "@/context/WorkflowContext";
import { useAuthStore } from "@/features/auth/store";
import { TOPIC_CATEGORIES, type Topic } from "@/types/workflow";
import { SelectionTransition } from "@/components/ui/SelectionTransition";
import { NewTopicDialog } from "@/components/workflow/NewTopicDialog";
import { create_custom_topic, create_topic, list_topics, update_topic, delete_topic } from "@/features/topics/api";
import { list_hotspots, refresh_hotspots } from "@/features/hotspots/api";
import type { TopicCategory, TopicItem, TopicSecondaryTag } from "@/features/topics/types";
import { useNavigate } from "react-router-dom";
import { EditTopicDialog } from "@/components/workflow/EditTopicDialog";

const WORKFLOW_AUTH_REQUIRED_EVENT = "ccuriage:workflow-auth-required";
const SECONDARY_TAGS: TopicSecondaryTag[] = ["精选", "小红书", "视频号", "抖音", "快手"];
const RECOMMENDED_SECONDARY_TAGS = ["热点"] as const;
const TOPIC_PAGE_SIZE = 40;

function to_workflow_topic(item: TopicItem): Topic {
  return {
    id: item.id,
    title: item.title,
    category: item.category,
    tags: item.tags,
    isHot: item.isHot,
    isTrending: item.isTrending,
    linkUrl: item.linkUrl ?? null,
  };
}

function TopicTitle({
  title,
  withTopPadding,
  linkUrl,
}: {
  title: string;
  withTopPadding: boolean;
  linkUrl?: string | null;
}) {
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const [isTruncated, setIsTruncated] = useState(false);

  const checkTruncated = () => {
    const el = titleRef.current;
    if (!el) return;
    // line-clamp 2: 只要 scrollHeight > clientHeight 就可视为被省略
    setIsTruncated(el.scrollHeight > el.clientHeight + 1);
  };

  const titleNode = (
    <h3
      ref={titleRef}
      onMouseEnter={checkTruncated}
      className={cn(
        "font-semibold text-foreground group-hover:text-gradient transition-all duration-300 line-clamp-5",
        withTopPadding && "pt-8",
      )}
    >
      {linkUrl ? (
        <a
          href={linkUrl}
          target="_blank"
          rel="noreferrer"
          className="hover:underline"
          onClick={(e) => {
            // Clicking the title should open the link, not select the topic card.
            e.stopPropagation();
          }}
        >
          {title}
        </a>
      ) : (
        title
      )}
    </h3>
  );

  if (!isTruncated) return titleNode;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{titleNode}</TooltipTrigger>
      <TooltipContent side="top" className="max-w-md">
        {title}
      </TooltipContent>
    </Tooltip>
  );
}

export const TopicSelection = () => {
  const { setSelectedTopic } = useWorkflow();
  const [activeCategory, setActiveCategory] = useState<TopicCategory>("recommended");
  const [selectedSecondaryTag, setSelectedSecondaryTag] = useState<TopicSecondaryTag | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showHotOnly, setShowHotOnly] = useState(false);
  const [selectedForTransition, setSelectedForTransition] = useState<Topic | null>(null);
  const [newTopicOpen, setNewTopicOpen] = useState(false);
  const [customTopicInput, setCustomTopicInput] = useState("");
  const [editTopic, setEditTopic] = useState<Topic | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const customTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.token) ?? "";
  const require_login_first = () => {
    if (token) return true;
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(WORKFLOW_AUTH_REQUIRED_EVENT));
    }
    return false;
  };


  // 推荐分类下的单选标签（含热点和平台标签，互斥）
  const [selectedRecommendedTag, setSelectedRecommendedTag] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const can_select_secondary_tag = activeCategory !== "custom";
  const category_tabs = useMemo(() => {
    const base = [...TOPIC_CATEGORIES];
    if (!base.some((c) => c.id === "custom")) {
      base.push({ id: "custom", label: "自定义" });
    }
    return base;
  }, []);

  const hotspots_query = useQuery({
    queryKey: ["hotspots"],
    queryFn: list_hotspots,
    enabled: activeCategory === "recommended",
    staleTime: 60_000,
  });

  useEffect(() => {
    if (activeCategory !== "recommended") {
      setSelectedRecommendedTag(null);
    }
    if (activeCategory === "custom") {
      setSelectedSecondaryTag(null);
    }
  }, [activeCategory]);

  const should_fetch_server_topics = !(
    activeCategory === "recommended" && selectedRecommendedTag === "热点"
  );

  const topics_query = useInfiniteQuery({
    queryKey: ["topics", activeCategory, selectedSecondaryTag, selectedRecommendedTag, searchQuery, showHotOnly],
    enabled: should_fetch_server_topics,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const offset = Number(pageParam) || 0;

      // recommended: show all non-custom topics (server-side exclude)
      if (activeCategory === "recommended") {
        const platformTag =
          selectedRecommendedTag && selectedRecommendedTag !== "热点"
            ? (selectedRecommendedTag as TopicSecondaryTag)
            : undefined;
        const { items, total } = await list_topics({
          q: searchQuery.trim() || undefined,
          isTrending: true,
          secondaryTag: platformTag,
          limit: TOPIC_PAGE_SIZE,
          offset,
          token,
        });
        return {
          items,
          total,
          nextOffset: offset + items.length,
        };
      }

      // custom: only custom topics
      if (activeCategory === "custom") {
        const { items, total } = await list_topics({
          category: "custom",
          q: searchQuery.trim() || undefined,
          limit: TOPIC_PAGE_SIZE,
          offset,
          token,
        });
        return {
          items,
          total,
          nextOffset: offset + items.length,
        };
      }

      const { items, total } = await list_topics({
        category: activeCategory,
        secondaryTag: selectedSecondaryTag ?? undefined,
        q: searchQuery.trim() || undefined,
        isHot: showHotOnly ? true : undefined,
        limit: TOPIC_PAGE_SIZE,
        offset,
        token,
      });
      return {
        items,
        total,
        nextOffset: offset + items.length,
      };
    },
    getNextPageParam: (lastPage) => {
      if (!lastPage.items.length) return undefined;
      return lastPage.nextOffset < lastPage.total ? lastPage.nextOffset : undefined;
    },
  });

  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target) return;
    if (!topics_query.hasNextPage) return;
    if (topics_query.isFetchingNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void topics_query.fetchNextPage();
        }
      },
      {
        root: null,
        rootMargin: "200px 0px",
        threshold: 0,
      }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [
    topics_query.hasNextPage,
    topics_query.isFetchingNextPage,
    topics_query.fetchNextPage,
    topics_query.data?.pages.length,
  ]);

  const create_mutation = useMutation({
    mutationFn: (payload: Parameters<typeof create_topic>[0]["payload"]) =>
      create_topic({ payload, token }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["topics"] });
    },
  });

  const create_custom_mutation = useMutation({
    mutationFn: (title: string) => create_custom_topic({ title, token }),
    onSuccess: async () => {
      setCustomTopicInput("");
      await queryClient.invalidateQueries({ queryKey: ["topics"] });
    },
  });

  const update_mutation = useMutation({
    mutationFn: async (args: { id: string; title: string; isTrending: boolean; linkUrl?: string | null }) => {
      return await update_topic(args.id, { title: args.title, isTrending: args.isTrending, linkUrl: args.linkUrl });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["topics"] });
    },
  });

  const delete_mutation = useMutation({
    mutationFn: (topic_id: string) => delete_topic(topic_id, token),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["topics"] });
    },
  });

  const refresh_hotspots_mutation = useMutation({
    mutationFn: refresh_hotspots,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["hotspots"] });
    },
  });

  const submit_custom_topic = async () => {
    if (!require_login_first()) return;
    const trimmed = customTopicInput.trim();
    if (!trimmed) return;
    await create_custom_mutation.mutateAsync(trimmed);
  };

  const autosize_textarea = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = "0px";
    const maxPx = 120; // UI limit (height), independent of 200 chars limit
    el.style.height = `${Math.min(el.scrollHeight, maxPx)}px`;
  };

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const serverTopics = (topics_query.data?.pages ?? [])
      .flatMap((page) => page.items)
      .map(to_workflow_topic);
    const serverTopicsOrdered =
      activeCategory !== "recommended" &&
      activeCategory !== "custom" &&
      !selectedSecondaryTag
        ? [...serverTopics].sort((a, b) => {
            const aPinned = a.tags.includes("精选") ? 1 : 0;
            const bPinned = b.tags.includes("精选") ? 1 : 0;
            return bPinned - aPinned;
          })
        : serverTopics;

    const hotspotTopics: Topic[] =
      activeCategory === "recommended"
        ? (hotspots_query.data ?? [])
            .map((h, i) => ({
              id: `hotspot-${i}-${h.title}`,
              title: h.title,
              category: "recommended",
              tags: [],
              isHot: true,
            }))
            .filter((t) => (q ? t.title.toLowerCase().includes(q) : true))
        : [];

    // 推荐页：热点优先展示，如果选中"热点"二级标签只显示热点数据
    if (activeCategory === "recommended") {
      if (selectedRecommendedTag === "热点") {
        return hotspotTopics;
      }
      // 如果选了平台标签，server topics 已经由 API 过滤，不显示 hotspot
      if (selectedRecommendedTag) {
        return serverTopics;
      }
      return [...hotspotTopics, ...serverTopics];
    }
    return serverTopicsOrdered;
  }, [activeCategory, hotspots_query.data, searchQuery, selectedRecommendedTag, selectedSecondaryTag, topics_query.data]);

  const handleSelectTopic = (topic: Topic) => {
    if (!require_login_first()) return;
    setSelectedForTransition(topic);
  };

  const can_edit_topic = (topic_id: string) => /^\d+$/.test(topic_id);

  const handleTransitionComplete = useCallback(() => {
    if (selectedForTransition) {
      setSelectedTopic(selectedForTransition);
      navigate("/video/templates");
    }
  }, [navigate, selectedForTransition, setSelectedTopic]);

  return (
    <div className="h-full flex flex-col animate-fade-in relative">
      {/* Selection Transition */}
      <SelectionTransition
        isActive={!!selectedForTransition}
        title={selectedForTransition?.title || ""}
        onComplete={handleTransitionComplete}
      />

      {/* Header */}
      <div className="flex-shrink-0 mb-5">
        <div className="rounded-xl border border-border/40 bg-gradient-to-r from-primary/8 via-primary/5 to-accent/8 backdrop-blur-md shadow-md hover:shadow-lg transition-shadow p-3 md:p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl gradient-brand flex items-center justify-center shadow-glow-primary">
              <Sparkles className="w-5 h-5 text-primary-foreground" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xl md:text-2xl font-bold text-foreground tracking-tight">
                每日灵感推荐
              </h2>
              <p className="text-muted-foreground text-sm leading-relaxed">
                选择一个热点话题开始您的短视频创作
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs and Search */}
      <div className="flex-shrink-0 mb-5">
        <div className="rounded-xl bg-gradient-to-r from-card/60 via-card/50 to-card/60 backdrop-blur-md border border-border/30 shadow-md hover:shadow-lg transition-shadow p-3">
          {/* Row 1: Category Tabs + Search */}
          <div className="flex items-center gap-3 flex-wrap">
            {/* Category Tabs */}
            <div className="flex flex-wrap gap-2 flex-1">
              {category_tabs.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={cn(
                    "px-4 py-2 rounded-full text-sm font-medium transition-all duration-300",
                    "border border-border/40 shadow-sm hover:shadow-md hover:-translate-y-0.5",
                    activeCategory === cat.id
                      ? "gradient-brand text-primary-foreground border-transparent shadow-md shadow-primary/20"
                      : "bg-card/60 text-muted-foreground hover:text-foreground hover:bg-card/80"
                  )}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Search + New button */}
            <div className="flex items-center gap-2 min-w-[260px] max-w-xl">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="搜索选题..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 bg-gradient-to-r from-card/70 to-card/50 border-border/50 focus:border-primary/50 transition-colors shadow-sm"
                />
              </div>
              <Button
                type="button"
                onClick={() => {
                  if (!require_login_first()) return;
                  setNewTopicOpen(true);
                }}
                className="h-10 gradient-brand text-primary-foreground gap-2 shadow-glow-primary hover:shadow-xl transition-shadow"
                data-testid="topic-add-button"
              >
                <Plus className="w-4 h-4" />
                新增
              </Button>
            </div>
          </div>

          {/* Row 2: Secondary Tags */}
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <span className="text-xs text-muted-foreground">二级标签</span>

            {/* 推荐分类：热点 + 平台标签（单选互斥） */}
            {activeCategory === "recommended" && (
              <>
                {RECOMMENDED_SECONDARY_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedRecommendedTag((prev) => (prev === tag ? null : tag))}
                    className={cn(
                      "px-3 py-1.5 rounded-full text-xs border transition-all duration-200",
                      selectedRecommendedTag === tag
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card/60 text-muted-foreground border-border/40 hover:border-primary/40 hover:text-foreground"
                    )}
                  >
                    {tag}
                  </button>
                ))}
                {SECONDARY_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedRecommendedTag((prev) => (prev === tag ? null : tag))}
                    className={cn(
                      "px-3 py-1.5 rounded-full text-xs border transition-all duration-200",
                      selectedRecommendedTag === tag
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card/60 text-muted-foreground border-border/40 hover:border-primary/40 hover:text-foreground"
                    )}
                  >
                    {tag}
                  </button>
                ))}
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 border-border/50 shadow-sm hover:shadow-md transition-shadow h-7 px-2.5 text-xs"
                  onClick={() => refresh_hotspots_mutation.mutate()}
                  disabled={refresh_hotspots_mutation.isPending}
                >
                  <RefreshCw className={cn("w-3 h-3", refresh_hotspots_mutation.isPending && "animate-spin")} />
                  {refresh_hotspots_mutation.isPending ? "刷新中..." : "刷新热点"}
                </Button>
              </>
            )}

            {/* 其他非自定义分类：平台标签 */}
            {activeCategory !== "recommended" && activeCategory !== "custom" && SECONDARY_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedSecondaryTag((prev) => (prev === tag ? null : tag))}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs border transition-all duration-200",
                  selectedSecondaryTag === tag
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card/60 text-muted-foreground border-border/40 hover:border-primary/40 hover:text-foreground"
                )}
              >
                {tag}
              </button>
            ))}

            {activeCategory === "custom" && (
              <span className="text-xs text-muted-foreground">请先选择一级分类</span>
            )}
          </div>
        </div>
      </div>

      {/* 自定义列表：新增入口始终存在（仅一个输入框） */}
      {activeCategory === "custom" && (
        <div className="flex-shrink-0 mb-4">
          <div className="rounded-xl bg-gradient-to-br from-card/60 to-card/40 backdrop-blur-md border border-border/30 shadow-md hover:shadow-lg transition-shadow p-3">
            <div className="flex gap-3 max-w-xl">
            <div className="flex-1">
              <Textarea
              placeholder="输入自定义选题..."
              value={customTopicInput}
              maxLength={200}
              ref={customTextareaRef}
              rows={1}
              onChange={(e) => {
                setCustomTopicInput(e.target.value);
                autosize_textarea(e.target);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void submit_custom_topic();
                }
              }}
              className="min-h-[40px] max-h-[120px] resize-none bg-card/50 border-border/50"
              data-testid="custom-topic-input"
            />
              <div className="mt-1 text-xs text-muted-foreground text-right">
                {customTopicInput.length}/200
              </div>
            </div>
            <Button
              onClick={() => void submit_custom_topic()}
              disabled={!customTopicInput.trim() || create_custom_mutation.isPending}
              className="gradient-brand text-primary-foreground shadow-md hover:shadow-lg transition-shadow gap-2"
              data-testid="custom-topic-add"
            >
              {create_custom_mutation.isPending ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  新增中...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  新增选题
                </>
              )}
            </Button>
            </div>
          </div>
        </div>
      )}

      {/* Topics Grid */}
      <div className="flex-1 overflow-y-auto pr-2">
        {topics_query.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[...Array(8)].map((_, i) => (
              <div
                // eslint-disable-next-line react/no-array-index-key
                key={i}
                className="p-5 rounded-xl bg-gradient-to-br from-card/60 to-card/40 border border-border/40 shadow-md animate-pulse"
              >
                <div className="h-4 w-2/3 bg-muted rounded mb-4" />
                <div className="h-3 w-1/2 bg-muted/70 rounded" />
              </div>
            ))}
          </div>
        ) : filteredTopics.length > 0 ? (
          <div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredTopics.map((topic, index) => (
                <div
                  key={topic.id}
                  onClick={() => handleSelectTopic(topic)}
                  className={cn(
                    "group relative p-0 rounded-xl bg-gradient-to-br from-card/85 via-card/55 to-primary/10 backdrop-blur-md border border-border/50 text-left transition-all duration-300 shadow-lg",
                    "hover:shadow-2xl hover:border-primary/40 hover:-translate-y-1",
                    "animate-slide-up overflow-hidden"
                  )}
                  style={{ animationDelay: `${index * 50}ms` }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSelectTopic(topic);
                    }
                  }}
                >
                  {/* Hover gradient overlay */}
                  <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-xl pointer-events-none">
                    <div className="absolute inset-0 bg-gradient-to-br from-primary/20 via-transparent to-accent/15" />
                  </div>

                  {/* Inset ring */}
                  <div className="absolute inset-0 rounded-xl ring-1 ring-inset ring-white/10 group-hover:ring-primary/25 transition-colors pointer-events-none" />

                  <div className="relative z-10 p-4 h-full flex flex-col">
                    {(topic.isHot || topic.isTrending || topic.tags.includes("精选") || can_edit_topic(topic.id)) && (
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {topic.isHot && (
                            <Badge
                              variant="destructive"
                              className="h-6 px-2 text-xs gap-1 shadow-sm"
                            >
                              <Flame className="w-3 h-3" />
                              热点
                            </Badge>
                          )}
                          {topic.isTrending && !topic.tags.includes("精选") && (
                            <Badge className="h-6 px-2 text-xs gap-1 bg-gradient-to-r from-orange-500 to-amber-500 text-white border-0 shadow-sm">
                              <TrendingUp className="w-3 h-3" />
                              爆款
                            </Badge>
                          )}
                          {topic.tags.includes("精选") && (
                            <Badge className="h-6 px-2 text-xs gap-1 bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white border-0 shadow-sm">
                              <Sparkles className="w-3 h-3" />
                              精选
                            </Badge>
                          )}
                        </div>

                        {can_edit_topic(topic.id) ? (
                          <div className="flex items-center gap-1">
                            <div
                              role="button"
                              tabIndex={0}
                              aria-label="编辑选题"
                              className={cn(
                                "h-6 px-2 rounded-md border border-border/40 bg-background/70 backdrop-blur shadow-sm flex items-center justify-center",
                                "hover:bg-background/90 hover:shadow-md transition-all"
                              )}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!require_login_first()) return;
                                setEditTopic(topic);
                                setEditOpen(true);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  if (!require_login_first()) return;
                                  setEditTopic(topic);
                                  setEditOpen(true);
                                }
                              }}
                            >
                              <Pencil className="w-4 h-4 text-muted-foreground" />
                            </div>
                            <div
                              role="button"
                              tabIndex={0}
                              aria-label="删除选题"
                              className={cn(
                                "h-6 px-2 rounded-md border border-border/40 bg-background/70 backdrop-blur shadow-sm flex items-center justify-center",
                                "hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 transition-all text-muted-foreground"
                              )}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!require_login_first()) return;
                                if (window.confirm("确定要删除该选题吗？")) {
                                  delete_mutation.mutate(topic.id);
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  if (!require_login_first()) return;
                                  if (window.confirm("确定要删除该选题吗？")) {
                                    delete_mutation.mutate(topic.id);
                                  }
                                }
                              }}
                            >
                              <Trash2 className="w-4 h-4" />
                            </div>
                          </div>
                        ) : null}
                      </div>
                    )}

                    {/* Title */}
                    <div
                      className={cn(
                        "flex-1 flex items-center",
                        topic.isHot || topic.isTrending || topic.tags.includes("精选") || can_edit_topic(topic.id)
                          ? "mt-3"
                          : "mt-0"
                      )}
                    >
                      <TopicTitle
                        title={topic.title}
                        withTopPadding={false}
                        linkUrl={topic.linkUrl ?? null}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {topics_query.isFetchingNextPage ? (
              <div className="py-4 text-center text-xs text-muted-foreground">正在加载更多...</div>
            ) : null}
            <div ref={loadMoreRef} className="h-2" />
          </div>
        ) : searchQuery.trim() ? (
          // 只有“搜索无结果”才出现：搜索图标 + 暂无匹配文案
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-20 h-20 rounded-2xl gradient-brand flex items-center justify-center mb-6 shadow-glow-primary">
              <Search className="w-10 h-10 text-primary-foreground" />
            </div>
            <p className="text-lg text-muted-foreground mb-2">暂无匹配的选题</p>
            <p className="text-sm text-muted-foreground">
              换个关键词试试。
            </p>
          </div>
        ) : activeCategory === "custom" ? (
          // 自定义：不显示“暂无匹配”，引导用户用上方输入框新增
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary/15 via-accent/10 to-purple-500/15 flex items-center justify-center mb-5 border border-border/50">
              <Sparkles className="w-10 h-10 text-primary" />
            </div>
            <p className="text-lg text-muted-foreground mb-1">还没有自定义选题</p>
            <p className="text-sm text-muted-foreground">
              在上方输入框输入选题并点击「新增选题」即可创建。
            </p>
          </div>
        ) : (
          // 非自定义：不显示搜索空态（避免误导），保持简洁
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <p className="text-sm text-muted-foreground">当前分类暂无选题</p>
          </div>
        )}
      </div>

      <NewTopicDialog
        open={newTopicOpen}
        onOpenChange={setNewTopicOpen}
        defaultCategory={activeCategory === "recommended" || activeCategory === "custom" ? "people" : activeCategory}
        onCreate={async (payload) => {
          await create_mutation.mutateAsync(payload);
        }}
      />

      <EditTopicDialog
        key={editTopic?.id ?? "edit-topic"}
        open={editOpen}
        onOpenChange={setEditOpen}
        initialTitle={editTopic?.title ?? ""}
        initialIsTrending={Boolean(editTopic?.isTrending)}
        initialLinkUrl={editTopic?.linkUrl ?? null}
        onSave={async (payload) => {
          if (!editTopic) return;
          await update_mutation.mutateAsync({
            id: editTopic.id,
            title: payload.title,
            isTrending: Boolean(payload.isTrending),
            linkUrl: payload.linkUrl ?? null,
          });
        }}
      />
    </div>
  );
};
