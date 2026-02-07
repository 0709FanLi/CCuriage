export interface MedeoEnvelope<T> {
  code: number;
  message: string;
  data: T;
}

export interface CreateVideoAuditTaskResponseData {
  task_id: string;
}

export interface VideoAuditStatusResponseData {
  task_id: string;
  status: "pending" | "success" | "fail";
  compliant: boolean | null;
  involve_dimension: string[];
  raw: Record<string, unknown> | null;
  age_seconds?: number | null;
}

