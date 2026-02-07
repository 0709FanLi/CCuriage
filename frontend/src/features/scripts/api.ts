import { request_json } from "@/shared/api/client";
import type { GenerateScriptRequest, GenerateScriptResponse, ScriptPromptResponse } from "@/features/scripts/types";

export async function generate_script(args: {
  token: string;
  body: GenerateScriptRequest;
  model?: string;
}): Promise<GenerateScriptResponse["data"]> {
  const params = new URLSearchParams();
  if (args.model) params.set("model", args.model);
  const suffix = params.toString() ? `?${params.toString()}` : "";

  const resp = await request_json<GenerateScriptResponse>(`/scripts/generate${suffix}`, {
    method: "POST",
    token: args.token,
    body: args.body,
  });
  return resp.data;
}

export async function get_script_prompt(args: { token: string }): Promise<string> {
  const resp = await request_json<ScriptPromptResponse>("/scripts/prompt", {
    method: "GET",
    token: args.token,
  });
  return resp.data.prompt ?? "";
}

export async function update_script_prompt(args: { token: string; prompt: string }): Promise<string> {
  const resp = await request_json<ScriptPromptResponse>("/scripts/prompt", {
    method: "PUT",
    token: args.token,
    body: { prompt: args.prompt },
  });
  return resp.data.prompt ?? "";
}

