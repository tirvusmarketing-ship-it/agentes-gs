import { z } from 'zod';
import { agentCodeSchema, teamCodeSchema } from './agents';

export const scoreSchema = z.number().min(0).max(100);

export const autonomyAssessmentSchema = z.object({
  confidenceScore: scoreSchema,
  qualityScore: scoreSchema.optional(),
  escalationRequired: z.boolean().default(false),
  humanReviewRequired: z.boolean().default(false),
  approvalGate: z.string().min(2).max(120).optional(),
  rationale: z.string().min(3).max(2000),
  reasons: z.array(z.string().min(2).max(240)).max(12).default([])
});

export const opportunityAdSignalSchema = z.object({
  headline: z.string().min(3).max(240),
  evidenceType: z.enum(['scale', 'creative', 'offer', 'geography', 'pattern']),
  intensity: z.enum(['low', 'medium', 'high']),
  geography: z.string().min(2).max(80).optional(),
  recurringPattern: z.string().min(2).max(160).optional(),
  creativeNotes: z.array(z.string().min(2).max(200)).max(8).default([]),
  evidenceScore: scoreSchema,
  source: z.string().min(3).max(500)
});

export const opportunityAdAnalysisSchema = z.object({
  provider: z.enum(['seeded_heuristic', 'manual_enriched', 'external_ready']),
  advertisingIntensity: z.enum(['low', 'medium', 'high']),
  observedAdCount: z.number().int().min(0),
  activeAdsEstimate: z.number().int().min(0),
  creativeAngles: z.array(z.string().min(2).max(200)).max(12),
  regions: z.array(z.string().min(2).max(80)).max(12),
  recurrencePatterns: z.array(z.string().min(2).max(160)).max(12),
  creativesObserved: z.array(z.string().min(2).max(200)).max(12),
  scaleEvidenceScore: scoreSchema,
  evidenceScore: scoreSchema,
  evidenceConfidence: scoreSchema,
  confidenceScore: scoreSchema,
  missingSignals: z.array(z.string().min(2).max(200)).max(8).default([]),
  signals: z.array(opportunityAdSignalSchema).max(12)
});

export const opportunityTrafficAssessmentSchema = z.object({
  analyzedStore: z.string().url(),
  monthlyTrafficEstimate: z.number().int().min(0),
  trafficBand: z.enum(['low', 'medium', 'high']),
  confidenceScore: scoreSchema,
  thresholdPassed: z.boolean(),
  sourceType: z.enum(['modeled', 'manual_hint', 'seeded_provider', 'external_provider']),
  evidenceNotes: z.array(z.string().min(2).max(240)).max(12),
  evidenceConfidence: scoreSchema
});

export const opportunityProductCandidateSchema = z.object({
  title: z.string().min(2).max(160),
  score: scoreSchema,
  salesLikelihoodScore: scoreSchema,
  rationale: z.string().min(3).max(500),
  commercialSignals: z.array(z.string().min(2).max(200)).max(8),
  matchedHints: z.array(z.string().min(2).max(120)).max(8),
  evidenceConfidence: scoreSchema
});

export const opportunityProductAssessmentSchema = z.object({
  rankedProducts: z.array(opportunityProductCandidateSchema).min(1).max(10),
  primaryProduct: z.string().min(2).max(160),
  rationale: z.string().min(3).max(600),
  confidenceScore: scoreSchema,
  evidenceConfidence: scoreSchema,
  observedProducts: z.array(z.string().min(2).max(160)).max(12),
  detectedProducts: z.array(z.string().min(2).max(160)).min(1).max(12)
});

export const opportunityRecommendationSchema = z.enum([
  'approve_for_creation',
  'review_manually',
  'reject'
]);

export const opportunityExecutiveReportSchema = z.object({
  analyzedStore: z.string().url(),
  niche: z.string().min(2).max(120),
  market: z.string().min(2).max(80),
  trafficEstimate: z.number().int().min(0),
  trafficBand: z.enum(['low', 'medium', 'high']),
  adSignals: z.array(opportunityAdSignalSchema).max(12),
  detectedProducts: z.array(z.string().min(2).max(160)).min(1).max(12),
  primaryProduct: z.string().min(2).max(160),
  opportunityScore: scoreSchema,
  recommendation: opportunityRecommendationSchema,
  strengths: z.array(z.string().min(2).max(240)).max(12),
  risks: z.array(z.string().min(2).max(240)).max(12),
  nextAction: z.string().min(3).max(240),
  executiveSummary: z.string().min(3).max(1500),
  handoffSummary: z.string().min(3).max(1500),
  evidenceCoverage: scoreSchema,
  missingSignals: z.array(z.string().min(2).max(200)).max(8),
  confidenceScore: scoreSchema,
  escalationRequired: z.boolean().default(false),
  humanReviewRequired: z.boolean().default(false)
});

export const opportunityCreationHandoffSchema = z.object({
  sourceMissionId: z.string().min(1),
  sourceJobId: z.string().min(1),
  sourceTeamCode: z.literal('opportunities'),
  targetTeamCode: z.literal('creation'),
  storeUrl: z.string().url(),
  niche: z.string().min(2).max(120),
  market: z.string().min(2).max(80),
  primaryProduct: z.string().min(2).max(160),
  detectedProducts: z.array(z.string().min(2).max(160)).min(1).max(12),
  adSignals: z.array(opportunityAdSignalSchema).max(12),
  trafficEstimate: z.number().int().min(0),
  opportunityScore: scoreSchema,
  recommendation: opportunityRecommendationSchema,
  executiveSummary: z.string().min(3).max(1500),
  handoffSummary: z.string().min(3).max(1500),
  evidenceCoverage: scoreSchema,
  missingSignals: z.array(z.string().min(2).max(200)).max(8),
  confidenceScore: scoreSchema,
  strengths: z.array(z.string().min(2).max(240)).max(12),
  risks: z.array(z.string().min(2).max(240)).max(12),
  humanReviewRequired: z.boolean().default(false),
  escalationRequired: z.boolean().default(false),
  suggestedMode: z.enum([
    'create_from_scratch',
    'clone_internal_store',
    'external_reference_blueprint',
    'setup_and_clone'
  ]),
  suggestedCloneType: z.enum([
    'public_visual_only',
    'visual_and_products',
    'products_only'
  ]),
  targetManagerAgentCode: agentCodeSchema.default('caio'),
  createdByAgentCode: z.literal('jarvis')
});

export const handoffStatusSchema = z.enum([
  'ready',
  'approval_required',
  'auto_routed',
  'consumed',
  'rejected',
  'blocked'
]);

export const handoffListFilterSchema = z.object({
  status: handoffStatusSchema.optional(),
  sourceTeamCode: teamCodeSchema.optional(),
  targetTeamCode: teamCodeSchema.optional()
});

export const launchCreationFromHandoffSchema = z.object({
  requestedByUserId: z.string().min(1),
  approvedByUserId: z.string().min(1).optional(),
  note: z.string().max(1000).optional()
});

export type AutonomyAssessment = z.infer<typeof autonomyAssessmentSchema>;
export type OpportunityAdSignal = z.infer<typeof opportunityAdSignalSchema>;
export type OpportunityAdAnalysis = z.infer<typeof opportunityAdAnalysisSchema>;
export type OpportunityTrafficAssessment = z.infer<typeof opportunityTrafficAssessmentSchema>;
export type OpportunityProductCandidate = z.infer<typeof opportunityProductCandidateSchema>;
export type OpportunityProductAssessment = z.infer<typeof opportunityProductAssessmentSchema>;
export type OpportunityRecommendation = z.infer<typeof opportunityRecommendationSchema>;
export type OpportunityExecutiveReport = z.infer<typeof opportunityExecutiveReportSchema>;
export type OpportunityCreationHandoff = z.infer<typeof opportunityCreationHandoffSchema>;
export type HandoffStatus = z.infer<typeof handoffStatusSchema>;
export type HandoffListFilter = z.infer<typeof handoffListFilterSchema>;
export type LaunchCreationFromHandoffRequest = z.infer<typeof launchCreationFromHandoffSchema>;
