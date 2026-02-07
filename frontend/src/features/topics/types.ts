export type TopicCategory =
  | "recommended"
  | "people"
  | "behavior"
  | "medical"
  | "device"
  | "nutrition"
  | "custom";

export type TopicItem = {
  id: string;
  title: string;
  category: TopicCategory;
  tags: string[];
  isHot?: boolean;
  isTrending?: boolean;
  linkUrl?: string | null;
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
};

