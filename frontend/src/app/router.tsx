import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import { ProtectedRoute } from "@/features/auth/components/ProtectedRoute";

const VideoTopic = lazy(() => import("@/pages/VideoTopic"));
const VideoTemplates = lazy(() => import("@/pages/VideoTemplates"));
const VideoScript = lazy(() => import("@/pages/VideoScript"));
const VideoResult = lazy(() => import("@/pages/VideoResult"));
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

