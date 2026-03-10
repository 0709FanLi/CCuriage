import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import { ProtectedRoute } from "@/features/auth/components/ProtectedRoute";

const videoTopicFactory = () => import("@/pages/VideoTopic");
const videoTemplatesFactory = () => import("@/pages/VideoTemplates");
const videoScriptFactory = () => import("@/pages/VideoScript");
const videoResultFactory = () => import("@/pages/VideoResult");

const VideoTopic = lazy(videoTopicFactory);
const VideoTemplates = lazy(videoTemplatesFactory);
const VideoScript = lazy(videoScriptFactory);
const VideoResult = lazy(videoResultFactory);

const History = lazy(() => import("@/pages/History"));
const HistoryDetail = lazy(() => import("@/pages/HistoryDetail"));
const NotFound = lazy(() => import("@/pages/NotFound"));

function PageLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
      <div className="text-sm text-muted-foreground">加载中...</div>
    </div>
  );
}

export function AppRouter() {
  // 首屏加载完成后，利用空闲时间预加载工作流后续页面的代码包
  // 这样既不会阻塞首屏渲染，又能避免点击下一步时出现白屏加载
  useEffect(() => {
    const preload = () => {
      videoTopicFactory();
      videoTemplatesFactory();
      videoScriptFactory();
      videoResultFactory();
    };

    if ("requestIdleCallback" in window) {
      window.requestIdleCallback(preload);
    } else {
      setTimeout(preload, 2000);
    }
  }, []);

  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/" element={<Navigate to="/video/topic" replace />} />
        <Route path="/video/topic" element={<VideoTopic />} />
        <Route path="/video/templates" element={<VideoTemplates />} />
        <Route path="/video/script" element={<VideoScript />} />
        <Route path="/video/result" element={<VideoResult />} />
        <Route path="/image/topic" element={<Navigate to="/video/topic" replace />} />
        <Route path="/image/templates" element={<Navigate to="/video/topic" replace />} />
        <Route path="/image/editor/:templateId" element={<Navigate to="/video/topic" replace />} />
        <Route
          path="/history"
          element={
            <ProtectedRoute>
              <History />
            </ProtectedRoute>
          }
        />
        <Route
          path="/history/:id"
          element={
            <ProtectedRoute>
              <HistoryDetail />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}


