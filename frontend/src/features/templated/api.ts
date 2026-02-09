import { request_json } from "@/shared/api/client";
import type {
  CreateVideoHistoryRequest,
  CreateVideoHistoryResponse,
  CreateVideoDraftRequest,
  ImageHistoryDetailResponse,
  ImageHistoryItem,
  ImageHistoryListResponse,
  TemplatedTemplate,
  TemplatedTemplatesResponse,
  UpdateVideoDraftRequest,
  VideoDraftItem,
  VideoDraftListResponse,
  VideoHistoryItem,
  VideoHistoryDetailResponse,
  VideoHistoryListResponse,
} from "@/features/templated/types";

export async function list_templated_templates(args: {
  page: number;
  limit: number;
  query?: string;
  token: string;
}): Promise<TemplatedTemplate[]> {
  const params = new URLSearchParams();
  params.set("page", String(args.page));
  params.set("limit", String(args.limit));
  if (args.query?.trim()) params.set("query", args.query.trim());

  const resp = await request_json<TemplatedTemplatesResponse>(`/templated/templates?${params.toString()}`, {
    token: args.token,
  });
  const items = resp?.data?.items;
  return Array.isArray(items) ? items : [];
}

export async function list_templated_gallery_templates(args: {
  token: string;
}): Promise<TemplatedTemplate[]> {
  const resp = await request_json<TemplatedTemplatesResponse>("/templated/templates/gallery", {
    token: args.token,
  });
  const items = resp?.data?.items;
  return Array.isArray(items) ? items : [];
}

export async function list_image_history(args: {
  limit: number;
  offset: number;
  token: string;
}): Promise<ImageHistoryItem[]> {
  const params = new URLSearchParams();
  params.set("limit", String(args.limit));
  params.set("offset", String(args.offset));

  const resp = await request_json<ImageHistoryListResponse>(`/history/images?${params.toString()}`, {
    token: args.token,
  });
  const items = resp?.data?.items;
  return Array.isArray(items) ? items : [];
}

export async function get_image_history_detail(args: {
  id: number;
  token: string;
}): Promise<ImageHistoryItem> {
  const resp = await request_json<ImageHistoryDetailResponse>(`/history/images/${args.id}`, {
    token: args.token,
  });
  return resp.data;
}

export async function create_video_history(args: {
  token: string;
  payload: CreateVideoHistoryRequest;
}): Promise<{ id: number; oss_url: string }> {
  const resp = await request_json<CreateVideoHistoryResponse>("/history/videos", {
    method: "POST",
    token: args.token,
    body: args.payload,
  });
  return resp.data;
}

export async function list_video_history(args: {
  limit: number;
  offset: number;
  token: string;
}): Promise<VideoHistoryItem[]> {
  const params = new URLSearchParams();
  params.set("limit", String(args.limit));
  params.set("offset", String(args.offset));

  const resp = await request_json<VideoHistoryListResponse>(`/history/videos?${params.toString()}`, {
    token: args.token,
  });
  const items = resp?.data?.items;
  return Array.isArray(items) ? items : [];
}

export async function get_video_history_detail(args: {
  id: number;
  token: string;
}): Promise<VideoHistoryItem> {
  const resp = await request_json<VideoHistoryDetailResponse>(`/history/videos/${args.id}`, {
    token: args.token,
  });
  return resp.data;
}

export async function list_video_drafts(args: {
  limit: number;
  offset: number;
  token: string;
}): Promise<VideoDraftItem[]> {
  const params = new URLSearchParams();
  params.set("limit", String(args.limit));
  params.set("offset", String(args.offset));

  const resp = await request_json<VideoDraftListResponse>(`/history/drafts?${params.toString()}`, {
    token: args.token,
  });
  const items = resp?.data?.items;
  return Array.isArray(items) ? items : [];
}

export async function create_video_draft(args: {
  token: string;
  payload: CreateVideoDraftRequest;
}): Promise<VideoDraftItem> {
  const resp = await request_json<{ code: number; message: string; data: VideoDraftItem }>(
    "/history/drafts",
    {
      method: "POST",
      token: args.token,
      body: args.payload,
    }
  );
  return resp.data;
}

export async function update_video_draft(args: {
  id: number;
  token: string;
  payload: UpdateVideoDraftRequest;
}): Promise<VideoDraftItem> {
  const resp = await request_json<{ code: number; message: string; data: VideoDraftItem }>(
    `/history/drafts/${args.id}`,
    {
      method: "PUT",
      token: args.token,
      body: args.payload,
    }
  );
  return resp.data;
}

