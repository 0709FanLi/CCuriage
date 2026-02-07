import { Navigate, useLocation } from "react-router-dom";
import type React from "react";

import { useAuthStore } from "@/features/auth/store";

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const isLoggedIn = Boolean(useAuthStore((s) => s.user && s.token));

  if (!isLoggedIn) {
    return <Navigate to="/" replace state={{ from: location.pathname }} />;
  }

  return children;
}

