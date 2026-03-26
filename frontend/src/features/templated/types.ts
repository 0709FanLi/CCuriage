export type TemplatedTemplate = {
  id: string;
  name: string;
  width?: number | null;
  height?: number | null;
  thumbnailUrl?: string | null;
};

export type TemplatedTemplatesResponse = {
  code: number;
  message: string;
  data: {
    items: TemplatedTemplate[];
  };
};

export type ImageHistoryItem = {
  id: number;
  template_id?: string | null;
  template_name?: string | null;
  thumbnail_url?: string | null;
  oss_url: string;
  created_at: string;
};

export type ImageHistoryListResponse = {
  code: number;
  message: string;
  data: {
    items: ImageHistoryItem[];
  };
};

export type ImageHistoryDetailResponse = {
  code: number;
  message: string;
  data: ImageHistoryItem;
};

export type CreateVideoHistoryRequest = {
  video_url: string;
  topic_title?: string | null;
  template_id?: string | null;
  template_name?: string | null;
  thumbnail_url?: string | null;
  script?: string | null;
  skip_transfer?: boolean;
};

export type CreateVideoHistoryResponse = {
  code: number;
  message: string;
  data: {
    id: number;
    oss_url: string;
  };
};

export type VideoHistoryItem = {
  id: number;
  topic_title?: string | null;
  template_id?: string | null;
  template_name?: string | null;
  thumbnail_url?: string | null;
  script?: string | null;
  source_url?: string | null;
  oss_url: string;
  created_at: string;
};

export type VideoHistoryListResponse = {
  code: number;
  message: string;
  data: {
    items: VideoHistoryItem[];
  };
};

export type VideoHistoryDetailResponse = {
  code: number;
  message: string;
  data: VideoHistoryItem;
};

export type CreateVideoDraftRequest = {
  draft_key?: string | null;
  topic_title?: string | null;
  topic_tags?: string[];
  template_id?: string | null;
  template_name?: string | null;
  thumbnail_url?: string | null;
  script?: string | null;
  aspect_ratio?: string | null;
  duration_seconds?: number | null;
  asset_sources?: string[];
  reference_urls?: string[];
};

export type UpdateVideoDraftRequest = {
  draft_key?: string | null;
  topic_title?: string | null;
  topic_tags?: string[] | null;
  template_id?: string | null;
  template_name?: string | null;
  thumbnail_url?: string | null;
  script?: string | null;
  aspect_ratio?: string | null;
  duration_seconds?: number | null;
  asset_sources?: string[] | null;
  reference_urls?: string[] | null;
};

export type VideoDraftItem = {
  id: number;
  draft_key?: string | null;
  topic_title?: string | null;
  topic_tags?: string[];
  template_id?: string | null;
  template_name?: string | null;
  thumbnail_url?: string | null;
  script?: string | null;
  aspect_ratio?: string | null;
  duration_seconds?: number | null;
  asset_sources?: string[];
  reference_urls?: string[];
  created_at: string;
  updated_at: string;
};

export type VideoDraftListResponse = {
  code: number;
  message: string;
  data: {
    items: VideoDraftItem[];
  };
};

