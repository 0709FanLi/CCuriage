import { request_json } from "@/shared/api/client";

export type HotspotTitle = {
  title: string;
};

type HotspotListResponse = {
  daily_summary: string;
  hotspots: HotspotTitle[];
};

export async function list_hotspots(): Promise<HotspotTitle[]> {
  const data = await request_json<HotspotListResponse>("/hotspots");
  return Array.isArray(data.hotspots) ? data.hotspots : [];
}

export async function refresh_hotspots(): Promise<{ count: number }> {
  const data = await request_json<{ count: number }>("/hotspots/refresh", {
    method: "POST",
  });
  return data;
}

