export class ApiError extends Error {
  public readonly status: number;
  public readonly detail: string;
  public readonly code?: string;
  public readonly requestId?: string;
  public readonly retryable?: boolean;

  constructor(args: {
    status: number;
    detail: string;
    code?: string;
    requestId?: string;
    retryable?: boolean;
  }) {
    super(args.detail);
    this.name = "ApiError";
    this.status = args.status;
    this.detail = args.detail;
    this.code = args.code;
    this.requestId = args.requestId;
    this.retryable = args.retryable;
  }
}

type ErrorPayload = {
  detail: string;
  code?: string;
  requestId?: string;
  retryable?: boolean;
};

function get_string_field(input: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = input[key];
    if (typeof value === "string" && value.trim()) {
      return value;
    }
  }
  return undefined;
}

export async function parse_error_payload(response: Response): Promise<ErrorPayload> {
  try {
    const data: unknown = await response.json();
    if (data && typeof data === "object") {
      const obj = data as Record<string, unknown>;
      const detail = get_string_field(obj, ["message", "detail"]) || response.statusText || "请求失败";
      const code = get_string_field(obj, ["code"]);
      const requestId = get_string_field(obj, ["request_id", "requestId"]);
      const retryable = typeof obj.retryable === "boolean" ? obj.retryable : undefined;
      return { detail, code, requestId, retryable };
    }
    return { detail: response.statusText || "请求失败" };
  } catch {
    return { detail: response.statusText || "请求失败" };
  }
}

export async function parse_error_detail(response: Response): Promise<string> {
  const payload = await parse_error_payload(response);
  return payload.detail;
}

