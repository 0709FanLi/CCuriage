import React from "react";

type ErrorBoundaryProps = {
  children: React.ReactNode;
  fallback?: React.ReactNode;
};

type ErrorBoundaryState = {
  hasError: boolean;
  error?: Error;
};

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error) {
    // 企业级建议：这里接入 Sentry/LogRocket 等
    // eslint-disable-next-line no-console
    console.error("Unhandled error:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <div className="min-h-screen flex items-center justify-center bg-background">
            <div className="max-w-md w-full p-6 rounded-xl border border-border bg-card text-card-foreground">
              <div className="text-lg font-semibold mb-2">页面发生错误</div>
              <div className="text-sm text-muted-foreground">
                请刷新重试；如果问题持续出现，请联系管理员。
              </div>
              <button
                className="mt-4 inline-flex items-center justify-center h-9 px-4 rounded-md bg-primary text-primary-foreground"
                onClick={() => window.location.reload()}
              >
                刷新页面
              </button>
            </div>
          </div>
        )
      );
    }

    return this.props.children;
  }
}

