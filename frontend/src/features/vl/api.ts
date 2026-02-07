import { request_json } from "@/shared/api/client";
import type {
  AnalyzeVideoResponseData,
  MedeoEnvelope,
  VideoAiCacheResponseData,
  SocialKitResponseData,
} from "@/features/vl/types";

export async function analyze_video(args: {
  token: string;
  video_url: string;
  fps?: number;
}): Promise<AnalyzeVideoResponseData> {
  const resp = await request_json<MedeoEnvelope<AnalyzeVideoResponseData>>("/vl/analyze-video", {
    method: "POST",
    token: args.token,
    body: { video_url: args.video_url, fps: args.fps },
  });
  return resp.data;
}

export async function generate_social_kit(args: {
  token: string;
  video_url?: string | null;
  voiceover_script: string;
  analysis: string;
  topic_title?: string | null;
  topic_tags?: string[];
  model?: string;
}): Promise<SocialKitResponseData> {
  const qs = new URLSearchParams();
  if (args.model) qs.set("model", args.model);
  const resp = await request_json<MedeoEnvelope<SocialKitResponseData>>(`/vl/social-kit?${qs.toString()}`, {
    method: "POST",
    token: args.token,
    body: {
      video_url: args.video_url ?? null,
      voiceover_script: args.voiceover_script,
      analysis: args.analysis,
      topic_title: args.topic_title ?? null,
      topic_tags: args.topic_tags ?? [],
    },
  });
  return resp.data;
}

export async function get_video_cache(args: {
  token: string;
  video_url: string;
}): Promise<VideoAiCacheResponseData | null> {
  const qs = new URLSearchParams({ video_url: args.video_url });
  const resp = await request_json<MedeoEnvelope<VideoAiCacheResponseData | null>>(
    `/vl/cache?${qs.toString()}`,
    {
      method: "GET",
      token: args.token,
    }
  );
  return resp.data ?? null;
}