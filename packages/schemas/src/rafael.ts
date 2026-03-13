import { z } from 'zod';
import { scoreSchema } from './pipeline';

export const opportunityWorkflowStepKeySchema = z.enum([
  'validate_target',
  'analyze_ad_signals',
  'estimate_store_traffic',
  'detect_store_products',
  'consolidate_executive_report',
  'finalize_recommendation',
]);

export const manualSignalSourceSchema = z.enum([
  'operator',
  'analyst',
  'client',
  'external_tool'
]);

export const manualSignalTypeSchema = z.enum([
  'ad',
  'traffic',
  'product',
  'market',
  'risk'
]);

export const manualSignalSchema = z.object({
  source: manualSignalSourceSchema,
  signalType: manualSignalTypeSchema,
  note: z.string().min(3).max(500),
  confidence: scoreSchema.optional()
});

export const opportunityMiningRequestSchema = z.object({
  requestedByUserId: z.string().min(1).default('system'),
  storeUrl: z.string().url(),
  niche: z.string().min(2).max(120),
  market: z.string().min(2).max(80),
  notes: z.string().max(2000).optional(),
  adLibraryLinks: z.array(z.string().url()).max(12).optional(),
  productHints: z.array(z.string().min(2).max(120)).max(12).optional(),
  observedProducts: z.array(z.string().min(2).max(160)).max(12).optional(),
  estimatedTrafficHint: z.number().int().positive().max(5_000_000).optional(),
  manualSignals: z.array(manualSignalSchema).max(20).optional(),
  analystNotes: z.string().max(4000).optional(),
  confidenceOverride: scoreSchema.optional()
});

export type OpportunityWorkflowStepKey = z.infer<typeof opportunityWorkflowStepKeySchema>;
export type ManualSignalSource = z.infer<typeof manualSignalSourceSchema>;
export type ManualSignalType = z.infer<typeof manualSignalTypeSchema>;
export type ManualSignal = z.infer<typeof manualSignalSchema>;
export type OpportunityMiningRequest = z.infer<typeof opportunityMiningRequestSchema>;
