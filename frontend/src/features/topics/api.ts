import { request_json } from "@/shared/api/client";
import type {
  TopicCategory,
  TopicCreateRequest,
  TopicItem,
  TopicSecondaryTag,
  TopicUpdateRequest,
} from "@/features/topics/types";

type TopicListResponse = {
  items: Array<{
    id: number;
    title: string;
    category: TopicCategory;
    tags: string[];
    is_hot: boolean;
    is_trending: boolean;
    link_url?: string | null;
    template_link_url?: string | null;
  }>;
  total: number;
};

export async function list_topics(args: {
  category?: TopicCategory;
  secondaryTag?: TopicSecondaryTag;
  excludeCategory?: TopicCategory;
  q?: string;
  isHot?: boolean;
  isTrending?: boolean;
  hasVideo?: boolean;
  source?: string;
  limit?: number;
  offset?: number;
  token?: string;
}): Promise<{ items: TopicItem[]; total: number }> {
  const params = new URLSearchParams();
  if (args.category) params.set("category", args.category);
  if (args.secondaryTag) params.set("secondaryTag", args.secondaryTag);
  if (args.excludeCategory) params.set("excludeCategory", args.excludeCategory);
  if (args.q) params.set("q", args.q);
  if (typeof args.isHot === "boolean") params.set("isHot", String(args.isHot));
  if (typeof args.isTrending === "boolean") params.set("isTrending", String(args.isTrending));
  if (typeof args.hasVideo === "boolean") params.set("hasVideo", String(args.hasVideo));
  if (args.source) params.set("source", args.source);
  if (typeof args.limit === "number") params.set("limit", String(args.limit));
  if (typeof args.offset === "number") params.set("offset", String(args.offset));

  const data = await request_json<TopicListResponse>(`/topics?${params.toString()}`, {
    token: args.token,
  });
  return {
    items: data.items.map((t) => ({
      id: String(t.id),
      title: t.title,
      category: t.category,
      tags: t.tags ?? [],
      isHot: t.is_hot,
      isTrending: t.is_trending,
      linkUrl: t.link_url ?? null,
      templateLinkUrl: t.template_link_url ?? null,
    })),
    total: data.total,
  };
}

export async function create_topic(args: { payload: TopicCreateRequest; token?: string }): Promise<TopicItem> {
  const data = await request_json<{
    id: number;
    title: string;
    category: TopicCategory;
    tags: string[];
    is_hot: boolean;
    is_trending: boolean;
    link_url?: string | null;
    template_link_url?: string | null;
  }>("/topics", {
    method: "POST",
    token: args.token,
    body: {
      title: args.payload.title,
      category: args.payload.category,
      tags: [],
      is_trending: Boolean(args.payload.isTrending),
      is_hot: false,
      link_url: null,
      template_link_url: null,
    },
  });

  return {
    id: String(data.id),
    title: data.title,
    category: data.category,
    tags: data.tags ?? [],
    isHot: data.is_hot,
    isTrending: data.is_trending,
    linkUrl: data.link_url ?? null,
    templateLinkUrl: data.template_link_url ?? null,
  };
}

export async function create_custom_topic(args: { title: string; token?: string }): Promise<TopicItem> {
  const trimmed = args.title.trim();
  if (!trimmed) {
    throw new Error("title is required");
  }
  const data = await request_json<{
    id: number;
    title: string;
    category: TopicCategory;
    tags: string[];
    is_hot: boolean;
    is_trending: boolean;
    link_url?: string | null;
    template_link_url?: string | null;
  }>("/topics", {
    method: "POST",
    token: args.token,
    body: {
      title: trimmed,
      category: "custom",
      tags: [],
      is_trending: false,
      is_hot: false,
      link_url: null,
      template_link_url: null,
    },
  });

  return {
    id: String(data.id),
    title: data.title,
    category: data.category,
    tags: data.tags ?? [],
    isHot: data.is_hot,
    isTrending: data.is_trending,
    linkUrl: data.link_url ?? null,
    templateLinkUrl: data.template_link_url ?? null,
  };
}

export async function update_topic(topic_id: string, payload: TopicUpdateRequest): Promise<TopicItem> {
  const data = await request_json<{
    id: number;
    title: string;
    category: TopicCategory;
    tags: string[];
    is_hot: boolean;
    is_trending: boolean;
    link_url?: string | null;
    template_link_url?: string | null;
  }>(`/topics/${encodeURIComponent(topic_id)}`, {
    method: "PATCH",
    body: {
      title: payload.title,
      is_trending: Boolean(payload.isTrending),
      link_url: payload.linkUrl ?? null,
      template_link_url: payload.templateLinkUrl ?? null,
    },
  });

  return {
    id: String(data.id),
    title: data.title,
    category: data.category,
    tags: data.tags ?? [],
    isHot: data.is_hot,
    isTrending: data.is_trending,
    linkUrl: data.link_url ?? null,
    templateLinkUrl: data.template_link_url ?? null,
  };
}

export async function delete_topic(topic_id: string, token?: string): Promise<void> {
  await request_json(`/topics/${encodeURIComponent(topic_id)}`, {
    method: "DELETE",
    token,
  });
}

