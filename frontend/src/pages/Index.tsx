import { WorkflowProvider, useWorkflow } from "@/context/WorkflowContext";
import { HeroSection } from "@/components/landing/HeroSection";
import { WorkflowLayout } from "@/components/workflow/WorkflowLayout";

const IndexContent = () => {
  const { creationType } = useWorkflow();

  if (!creationType) {
    return <HeroSection />;
  }

  return <WorkflowLayout />;
};

const Index = () => {
  return (
    <WorkflowProvider>
      <IndexContent />
    </WorkflowProvider>
  );
};

export default Index;
