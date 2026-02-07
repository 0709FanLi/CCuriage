import { useEffect } from "react";
import type { WorkflowStep } from "@/types/workflow";
import { WorkflowProvider, useWorkflow } from "@/context/WorkflowContext";
import { WorkflowLayout } from "@/components/workflow/WorkflowLayout";

const ImageWorkflowStep = ({ step }: { step: WorkflowStep }) => {
  const { creationType, setCreationType, setCurrentStep } = useWorkflow();

  useEffect(() => {
    if (creationType !== "image") setCreationType("image");
  }, [creationType, setCreationType]);

  useEffect(() => {
    setCurrentStep(step);
  }, [setCurrentStep, step]);

  return <WorkflowLayout />;
};

const ImageTopic = () => {
  return (
    <WorkflowProvider>
      <ImageWorkflowStep step={1} />
    </WorkflowProvider>
  );
};

export default ImageTopic;
