import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

/**
 * Suppress a known browser-extension error:
 * "Could not establish connection. Receiving end does not exist."
 *
 * Some extensions inject a content script that listens to SPA route changes and
 * sends messages to a background page. When that background receiver is absent,
 * it may trigger an unhandled promise rejection on every navigation.
 *
 * We only suppress this exact message to avoid hiding real application errors.
 */
const should_suppress_extension_connection_error = (value: unknown): boolean => {
  if (!value) return false;
  const message =
    value instanceof Error
      ? value.message
      : typeof value === "string"
        ? value
        : typeof value === "object" && "message" in (value as Record<string, unknown>)
          ? String((value as Record<string, unknown>).message ?? "")
          : "";
  return (
    message.includes("Could not establish connection") &&
    message.includes("Receiving end does not exist")
  );
};

window.addEventListener("unhandledrejection", (event) => {
  if (should_suppress_extension_connection_error(event.reason)) {
    event.preventDefault();
  }
});

window.addEventListener("error", (event) => {
  // Some injected scripts surface this as an uncaught error event.
  if (should_suppress_extension_connection_error(event.error ?? event.message)) {
    event.preventDefault();
  }
});

createRoot(document.getElementById("root")!).render(<App />);

// 输出当前应用版本号
const appVersion = import.meta.env.VITE_APP_VERSION || "1.0";
console.log(`%c CCuriage Version: ${appVersion} %c`, "background: #1e40af; color: #fff; border-radius: 3px; padding: 2px 4px;", "");

const load_non_critical_styles = () => {
  void import("./effects.css");
};

if ("requestIdleCallback" in window) {
  (window as Window & { requestIdleCallback: (cb: () => void, options?: { timeout: number }) => void })
    .requestIdleCallback(load_non_critical_styles, { timeout: 1500 });
} else {
  window.setTimeout(load_non_critical_styles, 800);
}
