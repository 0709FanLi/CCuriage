import { useMemo, useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { UserAvatar } from "@/components/UserAvatar";
import { AuthDialog } from "@/components/auth/AuthDialog";
import { useAuthStore } from "@/features/auth/store";
import { get_video_history_detail } from "@/features/templated/api";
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
  const resetWorkflow = useWorkflow((s) => s.resetWorkflow);
  const params = useParams();
  const token = useAuthStore((s) => s.token) ?? "";
  const [authOpen, setAuthOpen] = useState(false);
  const location = useLocation();
  const historyVideoUrl =
    (location.state as { historyVideoUrl?: string; historyType?: string } | null)?.historyVideoUrl ??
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
    enabled: Boolean(token) && record_id !== null,
    staleTime: 10_000,
    retry: false,
  });
  const require_login_then = (path: string) => {
    if (token) {
      navigate(path);
      return;
    }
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
            <Logo size="sm" onClick={() => {
              resetWorkflow();
              navigate("/");
            }} className="cursor-pointer" />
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
          {!video_detail_query.data ? (
            <div className="py-16 text-center text-muted-foreground">
              {video_detail_query.isLoading ? "加载中..." : "暂无历史详情"}
            </div>
          ) : null}
        </div>
      </main>

      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />
    </div>
  );
}
