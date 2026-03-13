import { z } from 'zod';
import { teamCodeSchema } from './agents';
import { workflowJobPayloadSchema } from './jobs';
import { opportunityCreationHandoffSchema } from './pipeline';

export const caioModeSchema = z.enum([
  'create_from_scratch',
  'clone_internal_store',
  'external_reference_blueprint',
  'setup_and_clone',
]);

export const caioCloneTypeSchema = z.enum([
  'public_visual_only',
  'visual_and_products',
  'products_only',
]);

export const ninaCloneModeSchema = z.enum(['exact_clone_authorized', 'inspired_clone']);

export const ninaSourceOwnershipSchema = z.enum([
  'owned',
  'licensed',
  'third_party_reference',
]);

export const ninaAssetPolicySchema = z.enum([
  'reuse_authorized',
  'generate_new',
  'manual_required',
]);

export const caioWorkflowStepKeySchema = z.enum([
  'validate_input',
  'create_or_prepare_project',
  'create_store_draft',
  'apply_operational_preset',
  'generate_visual_blueprint',
  'apply_visual_theme',
  'prepare_products_import',
  'finalize_ready_for_review',
]);

const baseCaioExecutionInputSchema = z.object({
  requestedByUserId: z.string().min(1).default('system'),
  projectName: z.string().min(2).max(120),
  brandName: z.string().min(2).max(120),
  market: z.string().min(2).max(80),
  language: z.string().min(2).max(40),
  currency: z
    .string()
    .trim()
    .length(3)
    .transform((value) => value.toUpperCase()),
  cloneType: caioCloneTypeSchema.default('visual_and_products'),
  cloneMode: ninaCloneModeSchema.optional(),
  sourceOwnership: ninaSourceOwnershipSchema.optional(),
  assetPolicy: ninaAssetPolicySchema.optional(),
  opportunityHandoff: opportunityCreationHandoffSchema.optional(),
  notes: z.string().max(2000).optional(),
});

export const createFromScratchSchema = baseCaioExecutionInputSchema.extend({
  mode: z.literal('create_from_scratch'),
  sourceUrl: z.string().url().optional(),
  sourceStoreId: z.string().min(1).optional(),
});

export const cloneInternalStoreSchema = baseCaioExecutionInputSchema.extend({
  mode: z.literal('clone_internal_store'),
  sourceStoreId: z.string().min(1),
  sourceUrl: z.string().url().optional(),
});

export const externalReferenceBlueprintSchema = baseCaioExecutionInputSchema.extend({
  mode: z.literal('external_reference_blueprint'),
  sourceUrl: z.string().url(),
  sourceStoreId: z.string().min(1).optional(),
});

export const setupAndCloneSchema = baseCaioExecutionInputSchema.extend({
  mode: z.literal('setup_and_clone'),
  sourceStoreId: z.string().min(1).optional(),
  sourceUrl: z.string().url().optional(),
});

export const caioExecutionInputSchema = z
  .discriminatedUnion('mode', [
    createFromScratchSchema,
    cloneInternalStoreSchema,
    externalReferenceBlueprintSchema,
    setupAndCloneSchema,
  ])
  .superRefine((value, context) => {
    if (value.mode === 'setup_and_clone' && !value.sourceStoreId && !value.sourceUrl) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'setup_and_clone requires sourceStoreId or sourceUrl',
      });
    }
  });

export const createCaioJobRequestSchema = caioExecutionInputSchema;

export const caioQueuePayloadSchema = workflowJobPayloadSchema;

export const jobListFilterSchema = z.object({
  status: z.enum(['queued', 'running', 'waiting_review', 'completed', 'failed', 'cancelled']).optional(),
  agent: z.string().min(1).optional(),
  mode: z.string().min(1).optional(),
  teamCode: teamCodeSchema.optional(),
});

export type CaioMode = z.infer<typeof caioModeSchema>;
export type CaioCloneType = z.infer<typeof caioCloneTypeSchema>;
export type NinaCloneMode = z.infer<typeof ninaCloneModeSchema>;
export type NinaSourceOwnership = z.infer<typeof ninaSourceOwnershipSchema>;
export type NinaAssetPolicy = z.infer<typeof ninaAssetPolicySchema>;
export type CaioWorkflowStepKey = z.infer<typeof caioWorkflowStepKeySchema>;
export type CaioExecutionInput = z.infer<typeof caioExecutionInputSchema>;
export type CaioRequest = CaioExecutionInput;
export type CreateCaioJobRequest = z.infer<typeof createCaioJobRequestSchema>;
export type CaioQueuePayload = z.infer<typeof caioQueuePayloadSchema>;
export type JobListFilter = z.infer<typeof jobListFilterSchema>;
