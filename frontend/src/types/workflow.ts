export type CreationType = "video" | "image" | null;

export interface Topic {
  id: string;
  title: string;
  category: string;
  tags: string[];
  isHot?: boolean;
  isTrending?: boolean;
  linkUrl?: string | null;
}

export interface Template {
  id: string;
  name: string;
  type: CreationType;
  thumbnail: string;
  description: string;
}

export interface TaskCard {
  topic: Topic | null;
  template: Template | null;
  script: string;
  script_prompt?: string;
  script_prompt_loaded?: boolean;
  script_generation_inflight?: boolean;
  generation_locked?: boolean;
  draft_id?: number | null;
  draft_key?: string | null;
  assets: File[];
  reference_urls: string[];
  aspectRatio: "16:9" | "9:16";
  model: string;
  duration_seconds: number;
  asset_sources: Array<"ai_videos" | "ai_images" | "my_uploaded_assets" | "stock_videos">;
  medeo_media_ids: string[];
}

export interface WorkflowState {
  currentStep: number;
  creationType: CreationType;
  selectedTopic: Topic | null;
  selectedTemplate: Template | null;
  taskCard: TaskCard;
  isNavExpanded: boolean;
}

export type WorkflowStep = 1 | 2 | 3 | 4;

export const STEP_LABELS: Record<WorkflowStep, string> = {
  1: "灵感选题",
  2: "选择模板",
  3: "任务配置",
  4: "内容生成",
};

export const TOPIC_CATEGORIES = [
  { id: "recommended", label: "推荐" },
  { id: "people", label: "健康人物" },
  { id: "behavior", label: "行为健康" },
  { id: "medical", label: "医疗健康" },
  { id: "nutrition", label: "营养健康" },
  { id: "device", label: "健康器械" },
  { id: "custom", label: "自定义" },
] as const;
