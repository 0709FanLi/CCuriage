export const env = {
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "/api",
  templatedEmbedId: import.meta.env.VITE_TEMPLATED_EMBED_ID as string | undefined,
  /**
   * Medeo mock mode
   * - Default: disabled (always use real Medeo)
   * - Override via VITE_MEDEO_MOCK=true/false/1/0
   */
  medeoMockEnabled: (() => {
    const raw = import.meta.env.VITE_MEDEO_MOCK as string | undefined;
    if (raw === undefined) return false;
    const v = raw.trim().toLowerCase();
    if (v === "1" || v === "true") return true;
    if (v === "0" || v === "false") return false;
    return false;
  })(),
  medeoMockDelayMs: (() => {
    const raw = import.meta.env.VITE_MEDEO_MOCK_DELAY_MS as string | undefined;
    const n = Number(raw ?? 60000);
    if (!Number.isFinite(n)) return 60000;
    return Math.max(0, Math.min(10 * 60 * 1000, Math.floor(n)));
  })(),
  medeoMockVideoUrl: (import.meta.env.VITE_MEDEO_MOCK_VIDEO_URL as string | undefined) ?? "",
} as const;

