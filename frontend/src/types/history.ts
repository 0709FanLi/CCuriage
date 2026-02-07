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
}
