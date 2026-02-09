import { useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import type { WorkflowStep } from "@/types/workflow";
import { WorkflowProvider, useWorkflow } from "@/context/WorkflowContext";
import { WorkflowLayout } from "@/components/workflow/WorkflowLayout";

const VideoWorkflowStep = ({ step }: { step: WorkflowStep }) => {
  const { creationType, setCreationType, setCurrentStep, setSelectedTopic, setSelectedTemplate, updateTaskCard } =
    useWorkflow();
  const location = useLocation();
  const draft = useMemo(() => {
    const state = location.state as { draft?: Record<string, unknown> } | null;
    return state?.draft ?? null;
  }, [location.state]);

  useEffect(() => {
    if (creationType !== "video") setCreationType("video");
  }, [creationType, setCreationType]);

  useEffect(() => {
    setCurrentStep(step);
  }, [setCurrentStep, step]);

  useEffect(() => {
    if (!draft) return;
    const topic_title = typeof draft.topicTitle === "string" ? draft.topicTitle : "短视频";
    const topic_tags = Array.isArray(draft.topicTags)
      ? draft.topicTags.map((x) => String(x))
      : [];
    const draft_id = typeof draft.draftId === "number" ? draft.draftId : null;
    const draft_key = typeof draft.draftKey === "string" ? draft.draftKey : null;
    const template_id = typeof draft.templateId === "string" ? draft.templateId : "medeo";
    const template_name = typeof draft.templateName === "string" ? draft.templateName : "视频模板";
    const thumbnail_url = typeof draft.thumbnailUrl === "string" ? draft.thumbnailUrl : "";
    const script = typeof draft.script === "string" ? draft.script : "";
    const aspect_ratio =
      draft.aspectRatio === "16:9" || draft.aspectRatio === "9:16" ? draft.aspectRatio : "9:16";
    const duration_seconds =
      typeof draft.durationSeconds === "number" && !Number.isNaN(draft.durationSeconds)
        ? draft.durationSeconds
        : 20;
    const asset_sources = Array.isArray(draft.assetSources)
      ? draft.assetSources.map((x) => String(x))
      : [];
    const reference_urls = Array.isArray(draft.referenceUrls)
      ? draft.referenceUrls.map((x) => String(x))
      : [];

    setSelectedTopic({
      id: `draft-topic-${template_id}`,
      title: topic_title,
      category: "video",
      tags: topic_tags,
    });
    setSelectedTemplate({
      id: template_id,
      name: template_name,
      type: "video",
      thumbnail: thumbnail_url,
      description: "",
    });
    updateTaskCard({
      script,
      aspectRatio: aspect_ratio,
      duration_seconds,
      asset_sources,
      reference_urls,
      draft_id,
      draft_key,
    });
  }, [draft, setSelectedTemplate, setSelectedTopic, updateTaskCard]);

  return <WorkflowLayout />;
};

const VideoScript = () => {
  return (
    <WorkflowProvider>
      <VideoWorkflowStep step={3} />
    </WorkflowProvider>
  );
};

export default VideoScript;
