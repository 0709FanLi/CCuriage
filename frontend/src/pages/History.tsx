import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Video, Image, ArrowLeft } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Logo } from "@/components/Logo";
import { UserAvatar } from "@/components/UserAvatar";
import { AuthDialog } from "@/components/auth/AuthDialog";
import { HistoryCard } from "@/components/history/HistoryCard";
import { FloatingParticles } from "@/components/ui/FloatingParticles";
import { GlowingOrb } from "@/components/ui/GlowingOrb";
import type { CreationHistoryItem } from "@/types/history";
import { useAuthStore } from "@/features/auth/store";
import { list_image_history, list_video_history } from "@/features/templated/api";

const History = () => {
  const navigate = useNavigate();
  const [authOpen, setAuthOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"video" | "image">("image");
  const [tabTouched, setTabTouched] = useState(false);

  const token = useAuthStore((s) => s.token) ?? "";
  const video_query = useQuery({
    queryKey: ["history-videos", token],
    queryFn: () => list_video_history({ limit: 50, offset: 0, token }),
    enabled: Boolean(token),
    staleTime: 10_000,
  });
  const videoItems: CreationHistoryItem[] = useMemo(() => {
    return (video_query.data ?? []).map((r) => ({
      id: String(r.id),
      type: "video",
      topic: { id: "video", title: r.topic_title ?? "短视频", category: "video", tags: [] },
      template: {
        id: r.template_id ?? "medeo",
        name: r.template_name ?? "视频模板",
        type: "video",
        thumbnail: r.thumbnail_url ?? "",
        description: "",
      },
      thumbnail: r.thumbnail_url ?? "",
      title: r.template_name ?? "视频作品",
      createdAt: new Date(r.created_at),
      aspectRatio: "9:16",
      model: "medeo",
      script: "",
      outputUrl: r.oss_url,
    }));
  }, [video_query.data]);

  const image_query = useQuery({
    queryKey: ["history-images", token],
    queryFn: () => list_image_history({ limit: 50, offset: 0, token }),
    enabled: Boolean(token),
    staleTime: 10_000,
  });

  const imageItems: CreationHistoryItem[] = useMemo(() => {
    return (image_query.data ?? []).map((r) => ({
      id: String(r.id),
      type: "image",
      topic: { id: "image", title: "图文海报", category: "image", tags: [] },
      template: {
        id: r.template_id ?? "templated",
        name: r.template_name ?? "图文模板",
        type: "image",
        thumbnail: r.thumbnail_url ?? "",
        description: "",
      },
      thumbnail: r.thumbnail_url ?? r.oss_url,
      title: r.template_name ?? "图文作品",
      createdAt: new Date(r.created_at),
      aspectRatio: "9:16",
      model: "templated",
      script: "",
    }));
  }, [image_query.data]);

  // UX: prefer image if available; otherwise fallback to video.
  useEffect(() => {
    if (tabTouched) return;
    if (image_query.isLoading && video_query.isLoading) return;
    if (imageItems.length > 0) {
      setActiveTab("image");
      return;
    }
    if (videoItems.length > 0) setActiveTab("video");
  }, [
    imageItems.length,
    image_query.isLoading,
    tabTouched,
    videoItems.length,
    video_query.isLoading,
  ]);

  const handleCardClick = (id: string) => {
    if (activeTab === "video") {
      const hit = videoItems.find((x) => x.id === id);
      const url = hit?.outputUrl;
      if (url) {
        navigate(`/history/${id}`, {
          state: { historyVideoUrl: url, historyVideoId: id, historyType: "video" },
        });
        return;
      }
    }
    navigate(`/history/${id}`);
  };

  return (
    <div className="min-h-screen bg-background relative overflow-hidden">
      {/* Background Effects */}
      <FloatingParticles />
      <GlowingOrb color="primary" size="lg" className="top-[-5%] right-[-5%]" />
      <GlowingOrb color="accent" size="md" className="bottom-[-5%] left-[-5%]" />

      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-background/60 backdrop-blur-xl border-b border-border/30">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9 rounded-xl hover:bg-muted/50"
              onClick={() => navigate("/")}
              aria-label="返回主页"
            >
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <Logo size="sm" onClick={() => navigate("/")} className="cursor-pointer" />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground">AI驱动</span>
            <UserAvatar size="sm" onLoginClick={() => setAuthOpen(true)} />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 container mx-auto px-6 pt-24 pb-12">
        <div className="max-w-6xl mx-auto">
          {/* Page Title */}
          <div className="mb-8 rounded-3xl border border-border/40 bg-gradient-to-br from-primary/5 via-background to-accent/5 p-6 md:p-8 shadow-sm backdrop-blur">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-2 tracking-tight">
                  创作历史
                </h1>
                <p className="text-muted-foreground">
                  查看和管理您的所有创作内容
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-border/50 bg-background/70 px-4 py-3">
                  <div className="text-xs text-muted-foreground mb-1">短视频</div>
                  <div className="text-xl font-semibold text-foreground">
                    {videoItems.length}
                  </div>
                </div>
                <div className="rounded-2xl border border-border/50 bg-background/70 px-4 py-3">
                  <div className="text-xs text-muted-foreground mb-1">图文海报</div>
                  <div className="text-xl font-semibold text-foreground">
                    {imageItems.length}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Tabs */}
          <Tabs
            value={activeTab}
            onValueChange={(v) => {
              setTabTouched(true);
              setActiveTab(v as "video" | "image");
            }}
          >
            <TabsList className="mb-8 bg-background/70 border border-border/50 shadow-sm rounded-full px-1 py-1 backdrop-blur">
              <TabsTrigger
                value="video"
                className="gap-2 rounded-full data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                <Video className="w-4 h-4" />
                短视频
                <span className="ml-1 px-1.5 py-0.5 text-xs rounded-full bg-background/50">
                  {videoItems.length}
                </span>
              </TabsTrigger>
              <TabsTrigger
                value="image"
                className="gap-2 rounded-full data-[state=active]:bg-accent data-[state=active]:text-accent-foreground"
              >
                <Image className="w-4 h-4" />
                图文海报
                <span className="ml-1 px-1.5 py-0.5 text-xs rounded-full bg-background/50">
                  {imageItems.length}
                </span>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="video" className="mt-0">
              {videoItems.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 justify-center justify-items-center">
                  {videoItems.map((item) => (
                    <HistoryCard
                      key={item.id}
                      item={item}
                      onClick={() => handleCardClick(item.id)}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState type="video" />
              )}
            </TabsContent>

            <TabsContent value="image" className="mt-0">
              {imageItems.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 justify-center justify-items-center">
                  {imageItems.map((item) => (
                    <HistoryCard
                      key={item.id}
                      item={item}
                      onClick={() => handleCardClick(item.id)}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState type="image" />
              )}
            </TabsContent>
          </Tabs>
        </div>
      </main>

      {/* Auth Dialog */}
      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />
    </div>
  );
};

const EmptyState = ({ type }: { type: "video" | "image" }) => (
  <div className="flex flex-col items-center justify-center py-20 text-center">
    <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-muted/60 to-muted/30 flex items-center justify-center mb-6 shadow-sm border border-border/40">
      {type === "video" ? (
        <Video className="w-10 h-10 text-muted-foreground" />
      ) : (
        <Image className="w-10 h-10 text-muted-foreground" />
      )}
    </div>
    <h3 className="text-lg font-semibold text-foreground mb-2">
      暂无{type === "video" ? "视频" : "图文"}创作记录
    </h3>
    <p className="text-muted-foreground max-w-md">
      开始创作，您的作品将会显示在这里
    </p>
  </div>
);

export default History;
