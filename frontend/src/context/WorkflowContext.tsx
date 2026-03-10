import type React from "react";
import { create } from "zustand";
import type { WorkflowState, CreationType, Topic, Template, WorkflowStep } from "@/types/workflow";

interface WorkflowStore extends WorkflowState {
  setCreationType: (type: CreationType) => void;
  setSelectedTopic: (topic: Topic | null) => void;
  setSelectedTemplate: (template: Template | null) => void;
  setCurrentStep: (step: number) => void;
  updateTaskCard: (updates: Partial<WorkflowState["taskCard"]>) => void;
  toggleNavExpanded: () => void;
  resetWorkflow: () => void;
  goToStep: (step: WorkflowStep) => void;
}

const initialState: WorkflowState = {
  currentStep: 0,
  creationType: null,
  selectedTopic: null,
  selectedTemplate: null,
  taskCard: {
    topic: null,
    template: null,
    script: "",
    script_prompt: "",
    script_prompt_loaded: false,
    script_generation_inflight: false,
    generation_locked: false,
    draft_id: null,
    draft_key: null,
    assets: [],
    reference_urls: [],
    aspectRatio: "16:9",
    model: "default",
    duration_seconds: 20,
    asset_sources: [],
    medeo_media_ids: [],
  },
  isNavExpanded: false,
};

export const useWorkflow = create<WorkflowStore>((set) => ({
  ...initialState,
  setCreationType: (type) =>
    set((prev) => {
      // Switching creation type is an upstream change: reset downstream states.
      if (prev.creationType !== type) {
        return {
          ...initialState,
          creationType: type,
          currentStep: type ? 1 : 0,
          isNavExpanded: Boolean(type),
        };
      }
      return {
        ...prev,
        creationType: type,
        currentStep: type ? Math.max(1, prev.currentStep) : 0,
        isNavExpanded: Boolean(type),
      };
    }),
  setSelectedTopic: (topic) =>
    set((prev) => {
      const prev_id = prev.selectedTopic?.id ?? null;
      const next_id = topic?.id ?? null;

      // Clear all if topic is cleared.
      if (!topic) {
        return {
          ...prev,
          selectedTopic: null,
          selectedTemplate: null,
          currentStep: prev.creationType ? 1 : 0,
          taskCard: {
            ...prev.taskCard,
            topic: null,
            template: null,
            script: "",
            draft_id: null,
            draft_key: null,
            assets: [],
            reference_urls: [],
            medeo_media_ids: [],
            script_generation_inflight: false,
          },
        };
      }

      // Topic unchanged: update topic object only (e.g. title edited), keep downstream.
      if (prev_id && prev_id === next_id) {
        return {
          ...prev,
          selectedTopic: topic,
          // Do not force step jump if user is already later.
          currentStep: Math.max(prev.currentStep, 2),
          taskCard: { ...prev.taskCard, topic },
        };
      }

      // Topic changed: clear downstream steps (template/script/refs/media_ids).
      return {
        ...prev,
        selectedTopic: topic,
        selectedTemplate: null,
        currentStep: 2,
        taskCard: {
          ...prev.taskCard,
          topic,
          template: null,
          script: "",
          draft_id: null,
          draft_key: null,
          assets: [],
          reference_urls: [],
          medeo_media_ids: [],
          script_generation_inflight: false,
        },
      };
    }),
  setSelectedTemplate: (template) =>
    set((prev) => {
      const prev_id = prev.selectedTemplate?.id ?? null;
      const next_id = template?.id ?? null;

      // Clear template if unset.
      if (!template) {
        return {
          ...prev,
          selectedTemplate: null,
          currentStep: prev.selectedTopic ? 2 : prev.creationType ? 1 : 0,
          taskCard: {
            ...prev.taskCard,
            template: null,
            script: "",
            draft_id: null,
            draft_key: null,
            assets: [],
            reference_urls: [],
            medeo_media_ids: [],
            script_generation_inflight: false,
          },
        };
      }

      // Template unchanged: update template object only, keep downstream.
      if (prev_id && prev_id === next_id) {
        return {
          ...prev,
          selectedTemplate: template,
          currentStep: Math.max(prev.currentStep, 3),
          taskCard: { ...prev.taskCard, template },
        };
      }

      // Template changed: keep topic, clear script-related downstream.
      return {
        ...prev,
        selectedTemplate: template,
        currentStep: 3,
        taskCard: {
          ...prev.taskCard,
          template,
          script: "",
          draft_id: null,
          draft_key: null,
          assets: [],
          reference_urls: [],
          medeo_media_ids: [],
          script_generation_inflight: false,
        },
      };
    }),
  setCurrentStep: (step) => set((prev) => ({ ...prev, currentStep: step })),
  updateTaskCard: (updates) =>
    set((prev) => ({ ...prev, taskCard: { ...prev.taskCard, ...updates } })),
  toggleNavExpanded: () => set((prev) => ({ ...prev, isNavExpanded: !prev.isNavExpanded })),
  resetWorkflow: () => {
    try {
      localStorage.removeItem("ccuriage_video_generation_state_v1");
    } catch {
      // ignore
    }
    set(initialState);
  },
  goToStep: (step) => set((prev) => ({ ...prev, currentStep: step })),
}));

// Backward compatibility: keep a provider component for existing imports.
export const WorkflowProvider = ({ children }: { children: React.ReactNode }) => children;
