import { useMemo, useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Download, Image as ImageIcon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { zhCN } from "date-fns/locale";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Logo } from "@/components/Logo";
import { UserAvatar } from "@/components/UserAvatar";
import { AuthDialog } from "@/components/auth/AuthDialog";
import { useAuthStore } from "@/features/auth/store";
import { get_image_history_detail, get_video_history_detail } from "@/features/templated/api";
import { WorkflowProvider, useWorkflow } from "@/context/WorkflowContext";
import { ResultPage } from "@/components/workflow/ResultPage";

const VideoHistoryResult = ({
  url,
  meta,
}: {
  url: string;
  meta?: {
    script?: string | null;
    topic_title?: string | null;
    template_name?: string | null;
    source_url?: string | null;
  };
}) => {
  const { creationType, setCreationType, setCurrentStep } = useWorkflow();

  useEffect(() => {
    if (creationType !== "video") setCreationType("video");
  }, [creationType, setCreationType]);

  useEffect(() => {
    setCurrentStep(4);
  }, [setCurrentStep]);

  return <ResultPage historyVideoUrlOverride={url} historyMeta={meta ?? null} />;
};

export default function HistoryDetail() {
  const navigate = useNavigate();
  const params = useParams();
  const token = useAuthStore((s) => s.token) ?? "";
  const [authOpen, setAuthOpen] = useState(false);
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const location = useLocation();
  const historyVideoUrl =
    (location.state as { historyVideoUrl?: string; historyType?: string } | null)?.historyVideoUrl ??
    null;
  const historyType =
    (location.state as { historyVideoUrl?: string; historyType?: string } | null)?.historyType ??
    null;

  const record_id = useMemo(() => {
    const raw = params.id;
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }, [params.id]);

  const video_detail_query = useQuery({
    queryKey: ["history-video-detail", record_id],
    queryFn: () => get_video_history_detail({ id: record_id!, token }),
    enabled: Boolean(token) && record_id !== null && historyType !== "image",
    staleTime: 10_000,
    retry: false,
  });

  const detail_query = useQuery({
    queryKey: ["history-image-detail", record_id],
    queryFn: () => get_image_history_detail({ id: record_id!, token }),
    enabled:
      Boolean(token) &&
      record_id !== null &&
      !historyVideoUrl &&
      (historyType === "image" || video_detail_query.status === "error"),
    staleTime: 10_000,
    retry: false,
  });

  const item = detail_query.data ?? null;
  const require_login_then = (path: string) => {
    if (token) {
      navigate(path);
      return;
    }
    setPendingPath(path);
    setAuthOpen(true);
  };

  if (historyVideoUrl) {
    return (
      <WorkflowProvider>
        <VideoHistoryResult
          url={historyVideoUrl}
          meta={{
            script: video_detail_query.data?.script ?? null,
            topic_title: video_detail_query.data?.topic_title ?? null,
            template_name: video_detail_query.data?.template_name ?? null,
            source_url: video_detail_query.data?.source_url ?? null,
          }}
        />
      </WorkflowProvider>
    );
  }

  if (video_detail_query.data?.oss_url) {
    return (
      <WorkflowProvider>
        <VideoHistoryResult
          url={video_detail_query.data.oss_url}
          meta={{
            script: video_detail_query.data?.script ?? null,
            topic_title: video_detail_query.data?.topic_title ?? null,
            template_name: video_detail_query.data?.template_name ?? null,
            source_url: video_detail_query.data?.source_url ?? null,
          }}
        />
      </WorkflowProvider>
    );
  }

  return (
    <div className="min-h-screen bg-background">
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
            <Logo size="sm" onClick={() => navigate("/")} className="cursor-pointer" />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground">AI驱动</span>
            <UserAvatar
              size="sm"
              onLoginClick={() => setAuthOpen(true)}
              onHistoryClick={() => require_login_then("/history")}
            />
            {item?.oss_url ? (
              <Button asChild className="gap-2 gradient-brand shadow-glow-primary">
                <a href={item.oss_url} target="_blank" rel="noreferrer">
                  <Download className="w-4 h-4" />
                  下载图片
                </a>
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <main className="container mx-auto px-6 pt-24 pb-12">
        <div className="max-w-4xl mx-auto">
          {!item ? (
            <div className="py-16 text-center text-muted-foreground">
              {video_detail_query.isLoading || detail_query.isLoading ? "加载中..." : "暂无历史详情"}
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <ImageIcon className="w-4 h-4" />
                    <span className="text-sm">图文海报</span>
                  </div>
                  <h1 className="text-2xl font-bold text-foreground mt-2">
                    {item.template_name ?? "图文作品"}
                  </h1>
                  <div className="text-sm text-muted-foreground mt-2">
                    {format(new Date(item.created_at), "yyyy年MM月dd日 HH:mm", { locale: zhCN })}
                  </div>
                </div>
              </div>

              <Card className="overflow-hidden border-border/50 bg-card/50">
                <div className="bg-muted">
                  <img
                    src={item.oss_url}
                    alt={item.template_name ?? "image"}
                    className="w-full h-auto"
                  />
                </div>
              </Card>
            </div>
          )}
        </div>
      </main>

      <AuthDialog
        open={authOpen}
        onOpenChange={setAuthOpen}
        onLoginSuccess={() => {
          if (!pendingPath) return;
          const target = pendingPath;
          setPendingPath(null);
          navigate(target);
        }}
      />
    </div>
  );
}
