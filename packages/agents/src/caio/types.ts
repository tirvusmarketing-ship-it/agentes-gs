import type { CaioMode, CaioWorkflowStepKey, CreationSpecialistCode } from '@gsgroup/schemas';

export interface CaioExecutionOutput {
  mode: CaioMode;
  goal: string;
  stepPlan: CaioWorkflowStepKey[];
  stepAssignments: Record<CaioWorkflowStepKey, CreationSpecialistCode>;
  managerConfidenceScore: number;
  qualityGate: {
    humanReviewRequired: boolean;
    escalationRequired: boolean;
  };
  executionHints: {
    cloneSourceType: 'none' | 'internal_store' | 'external_reference';
    shouldPrepareProducts: boolean;
    shouldGenerateVisualBlueprint: boolean;
    consumedOpportunityHandoff: boolean;
  };
  nextState: 'ready_for_review';
}
