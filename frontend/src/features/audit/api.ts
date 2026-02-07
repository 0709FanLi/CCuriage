import { request_json } from "@/shared/api/client";
import type {
  CreateVideoAuditTaskResponseData,
  MedeoEnvelope,
  VideoAuditStatusResponseData,
} from "@/features/audit/types";

export async function create_video_audit_task(args: {
  token: string;
  video_url: string;
}): Promise<CreateVideoAuditTaskResponseData> {
  const resp = await request_json<MedeoEnvelope<CreateVideoAuditTaskResponseData>>("/audit/videos", {
    method: "POST",
    token: args.token,
    body: { video_url: args.video_url },
  });
  return resp.data;
}

export async function get_video_audit_status(args: {
  token: string;
  task_id: string;
}): Promise<VideoAuditStatusResponseData> {
  const resp = await request_json<MedeoEnvelope<VideoAuditStatusResponseData>>(
    `/audit/videos/${encodeURIComponent(args.task_id)}`,
    { token: args.token }
  );
  return resp.data;
}

