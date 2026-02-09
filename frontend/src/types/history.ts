import type { Topic, Template, CreationType } from "./workflow";

export interface CreationHistoryItem {
  id: string;
  type: CreationType;
  topic: Topic;
  template: Template;
  thumbnail: string;
  title: string;
  createdAt: Date;
  duration?: string;
  aspectRatio: "16:9" | "9:16";
  model: string;
  script: string;
  outputUrl?: string;
  isDraft?: boolean;
  draftPayload?: {
    draftKey?: string | null;
    script?: string | null;
    aspectRatio?: "16:9" | "9:16" | null;
    durationSeconds?: number | null;
    assetSources?: string[] | null;
    referenceUrls?: string[] | null;
    topicTags?: string[] | null;
    templateId?: string | null;
    templateName?: string | null;
    thumbnailUrl?: string | null;
  };
}
