export type GenerateScriptRequest = {
  inspiration: string;
  prompt?: string;
  style: string;
  totalDuration: number;
  segmentDuration?: number;
  enableSearch?: boolean;
  referenceImageUrls?: string[];
};

export type GenerateScriptResponse = {
  code: number;
  message: string;
  data: {
    script: string;
    meta?: Record<string, unknown>;
  };
};

export type ScriptPromptResponse = {
  code: number;
  message: string;
  data: {
    prompt: string;
  };
};

