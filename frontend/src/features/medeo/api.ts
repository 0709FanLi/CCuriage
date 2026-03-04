import { request_json } from "@/shared/api/client";
import type {
  MedeoInitiateResponse,
  MedeoLastTaskStatusResponse,
  MedeoRecipe,
  MedeoRecipesResponse,
  MedeoResolveMediaIdsResponse,
  MedeoRenderJobResponse,
} from "@/features/medeo/types";

export async function list_medeo_recipes_page(args?: {
  limit?: number;
  order?: "asc" | "desc";
  cursor?: string | null;
}): Promise<{ list: MedeoRecipe[]; has_more: boolean; next_cursor: string | null }> {
  const params = new URLSearchParams();
  params.set("limit", String(args?.limit ?? 24));
  params.set("order", args?.order ?? "desc");
  if (args?.cursor) params.set("ending_before", args.cursor);

  const resp = await request_json<MedeoRecipesResponse>(`/medeo/recipes?${params.toString()}`);
  const list = Array.isArray(resp?.data?.list) ? resp.data.list : [];
  const has_more = Boolean(resp?.data?.has_more);
  const next_cursor = (resp?.data?.next_cursor as string | null | undefined) ?? null;
  return { list, has_more, next_cursor };
}

export async function medeo_initiate_project(args: {
  token: string;
  prompt: string;
  recipe_id: string;
  aspect_ratio: "16:9" | "9:16";
  duration_seconds: number;
  asset_sources: Array<"ai_videos" | "ai_images" | "my_uploaded_assets" | "stock_videos">;
  reference_urls: string[];
  media_ids?: string[];
}): Promise<MedeoInitiateResponse["data"]> {
  const duration_ms = Math.max(0, Math.min(60, args.duration_seconds)) * 1000;

  const asset_sources = Array.isArray(args.asset_sources) ? args.asset_sources : [];

  const resp = await request_json<MedeoInitiateResponse>("/medeo/projects/initiate", {
    method: "POST",
    token: args.token,
    body: {
      prompt: args.prompt,
      settings: {
        duration_ms,
        aspect_ratio: args.aspect_ratio,
        recipe_id: args.recipe_id,
        asset_sources,
      },
      reference_urls: args.reference_urls,
      media_ids: args.media_ids ?? [],
    },
  });
  return resp.data;
}

export async function medeo_last_task_status(args: {
  token: string;
  chat_session_id: string;
}): Promise<MedeoLastTaskStatusResponse["data"]> {
  const resp = await request_json<MedeoLastTaskStatusResponse>(
    `/medeo/chat-sessions/${encodeURIComponent(args.chat_session_id)}/last-task-status`,
    { token: args.token }
  );
  return resp.data;
}

export async function medeo_create_render_job(args: {
  token: string;
  video_draft_op_record_id: string;
}): Promise<MedeoRenderJobResponse["data"]> {
  const resp = await request_json<MedeoRenderJobResponse>("/medeo/render-video-jobs", {
    method: "POST",
    token: args.token,
    body: { video_draft_op_record_id: args.video_draft_op_record_id },
  });
  return resp.data;
}

export async function medeo_get_render_job(args: {
  token: string;
  video_draft_op_record_id: string;
}): Promise<MedeoRenderJobResponse["data"]> {
  const params = new URLSearchParams();
  params.set("video_draft_op_record_id", args.video_draft_op_record_id);
  const resp = await request_json<MedeoRenderJobResponse>(`/medeo/render-video-jobs?${params.toString()}`, {
    token: args.token,
  });
  return resp.data;
}

export async function medeo_resolve_media_ids(args: {
  token: string;
  reference_urls: string[];
}): Promise<string[]> {
  const resp = await request_json<MedeoResolveMediaIdsResponse>("/medeo/medias:resolve", {
    method: "POST",
    token: args.token,
    body: { reference_urls: args.reference_urls },
  });
  return Array.isArray(resp.data.media_ids) ? resp.data.media_ids : [];
}

