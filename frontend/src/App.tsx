import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import { ErrorBoundary } from "@/app/ErrorBoundary";
import { ThemeProvider } from "@/app/ThemeProvider";
import { AppRouter } from "@/app/router";

const queryClient = new QueryClient();
const GlobalAuthDialog = lazy(() => import("@/components/auth/GlobalAuthDialog").then((m) => ({ default: m.GlobalAuthDialog })));

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <ErrorBoundary>
          <BrowserRouter>
            <Suspense fallback={null}>
              <GlobalAuthDialog />
            </Suspense>
            <AppRouter />
          </BrowserRouter>
        </ErrorBoundary>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
