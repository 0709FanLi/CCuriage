import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { Layout, Search } from "lucide-react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SelectionTransition } from "@/components/ui/SelectionTransition";
import { useWorkflow } from "@/context/WorkflowContext";
import { list_templated_gallery_templates, list_templated_templates } from "@/features/templated/api";
import type { TemplatedTemplate } from "@/features/templated/types";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/features/auth/store";

const PAGE_SIZE = 50;
type TemplateTab = "custom" | "gallery";

function TemplateCard({
  template,
  onClick,
}: {
  template: TemplatedTemplate;
  onClick: () => void;
}) {
  return (
    <Card
      className="group overflow-hidden cursor-pointer bg-card/50 backdrop-blur-sm border-border/50 hover:border-accent/50 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-accent/10"
      onClick={onClick}
    >
      <div className="relative aspect-video bg-muted overflow-hidden">
        {template.thumbnailUrl ? (
          <img
            src={template.thumbnailUrl}
            alt={template.name}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-sm text-muted-foreground">
            无缩略图
          </div>
        )}
      </div>
      <div className="p-4 space-y-2">
        <div className="font-semibold text-foreground line-clamp-2 group-hover:text-accent transition-colors">
          {template.name}
        </div>
        <div className="text-xs text-muted-foreground">
          {template.width && template.height ? `${template.width}×${template.height}` : "—"}
        </div>
      </div>
    </Card>
  );
}

export const ImageTemplateSelection = () => {
  const { selectedTopic, setSelectedTemplate } = useWorkflow();
  const token = useAuthStore((s) => s.token);
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState<TemplateTab>("custom");
  const load_more_ref = useRef<HTMLDivElement | null>(null);
  const [selectedForTransition, setSelectedForTransition] = useState<TemplatedTemplate | null>(null);
  const navigate = useNavigate();

  const templates_query = useInfiniteQuery({
    queryKey: ["templated-templates", query],
    queryFn: ({ pageParam }) =>
      list_templated_templates({
        page: Number(pageParam ?? 0),
        limit: PAGE_SIZE,
        query: query || undefined,
        token: token ?? "",
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      if (!Array.isArray(lastPage)) return undefined;
      if (lastPage.length < PAGE_SIZE) return undefined;
      return allPages.length; // next page index (0-based)
    },
    enabled: Boolean(token),
    staleTime: 30_000,
  });

  const gallery_query = useQuery({
    queryKey: ["templated-gallery"],
    queryFn: () => list_templated_gallery_templates({ token: token ?? "" }),
    enabled: Boolean(token),
    staleTime: 60_000,
  });

  const templates = useMemo(() => {
    if (activeTab === "gallery") {
      const list = gallery_query.data ?? [];
      const q = query.trim().toLowerCase();
      return q ? list.filter((t) => t.name?.toLowerCase().includes(q)) : list;
    }
    const pages = templates_query.data?.pages ?? [];
    const all = pages.flatMap((p) => p ?? []);
    const seen = new Set<string>();
    const deduped: TemplatedTemplate[] = [];
    for (const t of all) {
      if (!t?.id) continue;
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      deduped.push(t);
    }
    return deduped;
  }, [activeTab, gallery_query.data, query, templates_query.data?.pages]);

  useEffect(() => {
    if (activeTab !== "custom") return;
    const node = load_more_ref.current;
    if (!node) return;
    if (!templates_query.hasNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (!first?.isIntersecting) return;
        if (!templates_query.hasNextPage) return;
        if (templates_query.isFetchingNextPage) return;
        templates_query.fetchNextPage();
      },
      { root: null, rootMargin: "800px 0px", threshold: 0 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [
    activeTab,
    templates_query.fetchNextPage,
    templates_query.hasNextPage,
    templates_query.isFetchingNextPage,
  ]);

  const empty_text = useMemo(() => {
    if (activeTab === "gallery") {
      if (gallery_query.isLoading) return null;
      if (!query.trim()) return "暂无模板";
      return "暂无匹配模板";
    }
    if (templates_query.isLoading) return null;
    if (!query.trim()) return "暂无模板";
    return "暂无匹配模板";
  }, [activeTab, gallery_query.isLoading, query, templates_query.isLoading]);

  const handleSelectTemplate = (template: TemplatedTemplate) => {
    setSelectedForTransition(template);
  };

  const handleTransitionComplete = useCallback(() => {
    if (!selectedForTransition) return;
    setSelectedTemplate({
      id: selectedForTransition.id,
      name: selectedForTransition.name,
      type: "image",
      thumbnail: selectedForTransition.thumbnailUrl ?? "",
      description: "",
    });
    navigate(`/image/editor/${encodeURIComponent(selectedForTransition.id)}`, {
      state: { template: selectedForTransition },
    });
  }, [navigate, selectedForTransition, setSelectedTemplate]);

  return (
    <div className="h-full flex flex-col animate-fade-in relative">
      <SelectionTransition
        isActive={!!selectedForTransition}
        title={selectedForTransition?.name || ""}
        onComplete={handleTransitionComplete}
      />

      <div className="flex-shrink-0 mb-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-accent to-purple flex items-center justify-center shadow-glow">
            <Layout className="w-5 h-5 text-accent-foreground" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-foreground">选择图文模板</h2>
            <p className="text-muted-foreground text-sm">
              为「<span className="text-primary font-medium">{selectedTopic?.title}</span>」选择合适的图文模板
            </p>
          </div>
        </div>
      </div>

      <div className="flex-shrink-0 mb-5 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          {[
            { id: "custom", label: "自定义素材模版" },
            { id: "gallery", label: "模板库" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id as TemplateTab);
                setQuery("");
                setQueryInput("");
              }}
              className={cn(
                "px-4 py-2 rounded-full text-sm font-medium transition-all duration-300",
                "border border-border/40 shadow-sm hover:shadow-md hover:-translate-y-0.5",
                activeTab === tab.id
                  ? "gradient-brand text-primary-foreground border-transparent shadow-md shadow-primary/20"
                  : "bg-card/60 text-muted-foreground hover:text-foreground hover:bg-card/80"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form
          className="flex gap-2 w-full sm:w-[420px]"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(queryInput.trim());
          }}
        >
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="搜索模板名称"
              className="pl-9"
            />
          </div>
          <Button type="submit" variant="secondary">
            搜索
          </Button>
        </form>
      </div>

      <div className="flex-1 overflow-y-auto pr-2">
        {(activeTab === "gallery" ? gallery_query.isLoading : templates_query.isLoading) &&
        templates.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {[...Array(8)].map((_, i) => (
              // eslint-disable-next-line react/no-array-index-key
              <Card key={i} className="overflow-hidden border-border/50">
                <Skeleton className="aspect-video w-full" />
                <div className="p-4 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </Card>
            ))}
          </div>
        ) : templates.length > 0 ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {templates.map((t) => (
                <TemplateCard key={t.id} template={t} onClick={() => handleSelectTemplate(t)} />
              ))}
            </div>
            {activeTab === "custom" ? (
              <>
                <div ref={load_more_ref} className="h-10" />
                {templates_query.isFetchingNextPage ? (
                  <div className="py-6 text-center text-sm text-muted-foreground">加载更多中...</div>
                ) : templates_query.hasNextPage ? (
                  <div className="py-6 text-center text-sm text-muted-foreground">下滑自动加载更多</div>
                ) : (
                  <div className="py-6 text-center text-sm text-muted-foreground">没有更多了</div>
                )}
              </>
            ) : (
              <div className="py-6 text-center text-sm text-muted-foreground">已加载全部</div>
            )}
          </>
        ) : (
          <div className="py-20 text-center text-muted-foreground">{empty_text}</div>
        )}
      </div>
    </div>
  );
};

