export class ApiError extends Error {
  public readonly status: number;
  public readonly detail: string;

  constructor(args: { status: number; detail: string }) {
    super(args.detail);
    this.name = "ApiError";
    this.status = args.status;
    this.detail = args.detail;
  }
}

export async function parse_error_detail(response: Response): Promise<string> {
  try {
    const data = await response.json();
    const detail = (data as any)?.detail;
    if (typeof detail === "string" && detail.trim()) return detail;
    return response.statusText || "请求失败";
  } catch {
    return response.statusText || "请求失败";
  }
}

