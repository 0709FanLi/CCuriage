export type TopicCategory =
  | "recommended"
  | "people"
  | "behavior"
  | "medical"
  | "device"
  | "nutrition"
  | "custom";

export type TopicSecondaryTag = "精选" | "小红书" | "视频号" | "抖音" | "快手";

export type TopicItem = {
  id: string;
  title: string;
  category: TopicCategory;
  tags: string[];
  isHot?: boolean;
  isTrending?: boolean;
  linkUrl?: string | null;
  templateLinkUrl?: string | null;
};

export type TopicCreateRequest = {
  title: string;
  category: Exclude<TopicCategory, "recommended" | "custom">;
  isTrending?: boolean;
};

export type TopicUpdateRequest = {
  title: string;
  isTrending?: boolean;
  linkUrl?: string | null;
  templateLinkUrl?: string | null;
};

