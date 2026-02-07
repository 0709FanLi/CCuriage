import { env } from "@/shared/config/env";
import { ApiError, parse_error_detail } from "@/shared/api/errors";

export type UploadAssetsResponse = {
  code: number;
  message: string;
  data: {
    files: { filename: string; url: string; size: number; content_type: string }[];
    count: number;
  };
};

export async function upload_assets(args: {
  token: string;
  files: File[];
}): Promise<string[]> {
  if (!args.files.length) return [];

  const url = `${env.apiBaseUrl}/files/upload-assets`;
  const form = new FormData();
  for (const f of args.files) form.append("files", f);

  const resp = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${args.token}` },
    body: form,
  });

  if (!resp.ok) {
    const detail = await parse_error_detail(resp);
    throw new ApiError({ status: resp.status, detail });
  }

  const data = (await resp.json()) as UploadAssetsResponse;
  const urls = data?.data?.files?.map((f) => f.url) ?? [];
  return urls.filter(Boolean);
}

