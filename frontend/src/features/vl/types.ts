import type { VideoAuditStatusResponseData } from "@/features/audit/types";

export interface AnalyzeVideoResponseData {
  voiceover_script: string;
  analysis: string;
  raw: string;
  used_model: string;
}

export interface SocialTitles {
  title_a: string;
  title_b: string;
  title_c: string;
}

export interface SocialKitResponseData {
  titles: SocialTitles;
  caption: string;
  tags: string[];
  used_model: string;
  raw: string;
}

export interface VideoAiCacheResponseData {
  video_url: string;
  analysis: AnalyzeVideoResponseData | null;
  social_kit: SocialKitResponseData | null;
  audit_task_id: string | null;
  audit_status: VideoAuditStatusResponseData | null;
}

export interface MedeoEnvelope<T> {
  code: number;
  message: string;
  data: T;
}

