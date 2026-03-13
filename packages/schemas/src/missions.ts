import { z } from 'zod';
import { agentCodeSchema, teamCodeSchema } from './agents';
import { opportunityCreationHandoffSchema } from './pipeline';

export const missionTypeSchema = z.enum([
  'store_creation',
  'store_setup',
  'opportunity_mining',
  'ad_performance_analysis',
  'budget_optimization',
  'financial_review',
  'post_sales_review',
  'operation_support'
]);

export const missionStatusSchema = z.enum([
  'queued',
  'running',
  'waiting_review',
  'completed',
  'failed',
  'cancelled'
]);

export const jarvisIntentSchema = z.enum([
  'create_store',
  'discover_opportunities',
  'report_status',
  'escalate_issue'
]);

export const jarvisRoutingInputSchema = z.object({
  command: z.string().min(2).max(2000),
  requestedByUserId: z.string().min(1),
  missionTypeHint: missionTypeSchema.optional(),
  teamCodeHint: teamCodeSchema.optional(),
  requiredCapabilities: z.array(z.string().min(2)).max(12).default([]),
  preferredManager: agentCodeSchema.optional(),
  context: z.record(z.string(), z.unknown()).default({})
});

export const jarvisRoutingOutputSchema = z.object({
  missionType: missionTypeSchema,
  executiveAgentCode: z.literal('jarvis'),
  teamCode: teamCodeSchema,
  managerAgentCode: agentCodeSchema,
  assignedAgentCode: agentCodeSchema,
  intent: jarvisIntentSchema,
  title: z.string().min(3).max(160),
  summary: z.string().min(3).max(500),
  rationale: z.string().min(3).max(500)
});

export const jarvisHandoffDecisionInputSchema = z.object({
  sourceMissionId: z.string().min(1),
  sourceJobId: z.string().min(1),
  requestedByUserId: z.string().min(1),
  handoff: opportunityCreationHandoffSchema
});

export const jarvisHandoffDecisionOutputSchema = z.object({
  executiveAgentCode: z.literal('jarvis'),
  targetTeamCode: z.literal('creation'),
  targetManagerAgentCode: z.literal('caio'),
  shouldOpenCreationMission: z.boolean(),
  shouldCreateApprovalGate: z.boolean(),
  status: z.enum(['auto_routed', 'approval_required', 'blocked']),
  rationale: z.string().min(3).max(500),
  confidenceScore: z.number().min(0).max(100),
  escalationRequired: z.boolean(),
  humanReviewRequired: z.boolean(),
  suggestedMode: z.enum([
    'create_from_scratch',
    'clone_internal_store',
    'external_reference_blueprint',
    'setup_and_clone'
  ])
});

export const missionListFilterSchema = z.object({
  status: missionStatusSchema.optional(),
  type: missionTypeSchema.optional(),
  teamCode: teamCodeSchema.optional(),
  manager: agentCodeSchema.optional(),
  assignedAgent: agentCodeSchema.optional()
});

export type MissionType = z.infer<typeof missionTypeSchema>;
export type MissionStatus = z.infer<typeof missionStatusSchema>;
export type JarvisIntent = z.infer<typeof jarvisIntentSchema>;
export type JarvisRoutingInput = z.infer<typeof jarvisRoutingInputSchema>;
export type JarvisRoutingOutput = z.infer<typeof jarvisRoutingOutputSchema>;
export type JarvisHandoffDecisionInput = z.infer<typeof jarvisHandoffDecisionInputSchema>;
export type JarvisHandoffDecisionOutput = z.infer<typeof jarvisHandoffDecisionOutputSchema>;
export type MissionListFilter = z.infer<typeof missionListFilterSchema>;
