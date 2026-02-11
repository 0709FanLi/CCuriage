export type MedeoRecipe = {
  id: string;
  name: string;
  description?: string | null;
  thumb_url?: string | null;
  video_url?: string | null;
  highlight_video_url?: string | null;
  user_prompt?: string | null;
  label?: string | null;
  status?: string | null;
  is_free?: boolean | null;
  is_new?: boolean | null;
  daily_free_limit?: number | null;
  daily_free_used?: number | null;
};

export type MedeoRecipesResponse = {
  code: number;
  message: string;
  data: {
    has_more: boolean;
    next_cursor: string | null;
    list: MedeoRecipe[];
  };
};

export type MedeoInitiateResponse = {
  code: number;
  message: string;
  data: {
    project_id?: string | null;
    video_draft_id?: string | null;
    chat_session_id: string;
  };
};

export type MedeoLastTaskStatusResponse = {
  code: number;
  message: string;
  data: {
    status: string;
    video_draft_op_record_id?: string | null;
    debug?: {
      todo_list_count?: number | null;
      script_content_length?: number | null;
      last_applied_notif_id?: string | null;
    } | null;
  };
};

export type MedeoRenderJobResponse = {
  code: number;
  message: string;
  data: {
    video_draft_op_record_id?: string | null;
    status?: string | null;
    result?: {
      url?: string | null;
      full_url?: string | null;
      metadata?: Record<string, unknown> | null;
    } | null;
  };
};

export type MedeoResolveMediaIdsResponse = {
  code: number;
  message: string;
  data: {
    media_ids: string[];
  };
};

