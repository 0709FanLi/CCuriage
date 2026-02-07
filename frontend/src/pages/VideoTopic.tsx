import { useEffect } from "react";
import type { WorkflowStep } from "@/types/workflow";
import { WorkflowProvider, useWorkflow } from "@/context/WorkflowContext";
import { WorkflowLayout } from "@/components/workflow/WorkflowLayout";

const VideoWorkflowStep = ({ step }: { step: WorkflowStep }) => {
  const { creationType, setCreationType, setCurrentStep } = useWorkflow();

  useEffect(() => {
    if (creationType !== "video") setCreationType("video");
  }, [creationType, setCreationType]);

  useEffect(() => {
    setCurrentStep(step);
  }, [setCurrentStep, step]);

  return <WorkflowLayout />;
};

const VideoTopic = () => {
  return (
    <WorkflowProvider>
      <VideoWorkflowStep step={1} />
    </WorkflowProvider>
  );
};

export default VideoTopic;
