import { AgentPromptRegistry, type StructuredOutputSchema } from '@gsgroup/ai';
import type {
  CaioExecutionInput,
  JarvisHandoffDecisionInput,
  JarvisRoutingInput,
  OpportunityAdAnalysis,
  OpportunityExecutiveReport,
  OpportunityMiningRequest,
  OpportunityProductAssessment,
  OpportunityTrafficAssessment,
} from '@gsgroup/schemas';
import { z } from 'zod';
import type { GenerateVisualBlueprintOutput } from '../tools/caio-tools';

export const AI_PROMPT_KEYS = {
  jarvisRouteMission: 'jarvis.route_mission',
  jarvisEvaluateHandoff: 'jarvis.evaluate_handoff',
  helenaExecutiveSummary: 'helena.executive_summary',
  rafaelManagerFinalize: 'rafael.manager_finalize',
  ninaVisualAssetIntelligence: 'nina.visual_asset_intelligence',
} as const;

const jsonText = (value: unknown): string => JSON.stringify(value, null, 2);

const createStructuredSchema = <TOutput>(
  name: string,
  description: string,
  jsonSchema: Record<string, unknown>,
  schema: z.ZodType<TOutput>,
): StructuredOutputSchema<TOutput> => ({
  name,
  description,
  jsonSchema,
  parse: (value) => schema.parse(value),
});

const scoreSchema = z.number().min(0).max(100);
const recommendationSchema = z.enum(['approve_for_creation', 'review_manually', 'reject']);
const cloneModeSchema = z.enum(['exact_clone_authorized', 'inspired_clone']);
const sourceOwnershipSchema = z.enum(['owned', 'licensed', 'third_party_reference']);
const assetPolicySchema = z.enum(['reuse_authorized', 'generate_new', 'manual_required']);
const themeMutationLevelSchema = z.enum(['safe', 'moderate', 'advanced']);
const pendingAssetStatusSchema = z.enum(['pending_asset', 'brief_ready']);

const jarvisRouteAIPayloadSchema = z.object({
  missionType: z.enum(['store_creation', 'opportunity_mining']),
  teamCode: z.enum(['creation', 'opportunities']),
  managerAgentCode: z.enum(['caio', 'rafael']),
  assignedAgentCode: z.enum(['caio', 'rafael']),
  intent: z.enum(['create_store', 'discover_opportunities']),
  title: z.string().min(3).max(160),
  summary: z.string().min(3).max(500),
  rationale: z.string().min(3).max(500),
  confidenceScore: scoreSchema,
  rationaleSummary: z.string().min(3).max(600),
});

const jarvisRouteAIPayloadJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'missionType',
    'teamCode',
    'managerAgentCode',
    'assignedAgentCode',
    'intent',
    'title',
    'summary',
    'rationale',
    'confidenceScore',
    'rationaleSummary',
  ],
  properties: {
    missionType: { type: 'string', enum: ['store_creation', 'opportunity_mining'] },
    teamCode: { type: 'string', enum: ['creation', 'opportunities'] },
    managerAgentCode: { type: 'string', enum: ['caio', 'rafael'] },
    assignedAgentCode: { type: 'string', enum: ['caio', 'rafael'] },
    intent: { type: 'string', enum: ['create_store', 'discover_opportunities'] },
    title: { type: 'string' },
    summary: { type: 'string' },
    rationale: { type: 'string' },
    confidenceScore: { type: 'number', minimum: 0, maximum: 100 },
    rationaleSummary: { type: 'string' },
  },
} as const;

const jarvisHandoffAIPayloadSchema = z.object({
  status: z.enum(['auto_routed', 'approval_required', 'blocked']),
  shouldOpenCreationMission: z.boolean(),
  shouldCreateApprovalGate: z.boolean(),
  suggestedMode: z.enum([
    'create_from_scratch',
    'clone_internal_store',
    'external_reference_blueprint',
    'setup_and_clone',
  ]),
  rationale: z.string().min(3).max(500),
  confidenceScore: scoreSchema,
  rationaleSummary: z.string().min(3).max(700),
});

const jarvisHandoffAIPayloadJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'status',
    'shouldOpenCreationMission',
    'shouldCreateApprovalGate',
    'suggestedMode',
    'rationale',
    'confidenceScore',
    'rationaleSummary',
  ],
  properties: {
    status: { type: 'string', enum: ['auto_routed', 'approval_required', 'blocked'] },
    shouldOpenCreationMission: { type: 'boolean' },
    shouldCreateApprovalGate: { type: 'boolean' },
    suggestedMode: {
      type: 'string',
      enum: [
        'create_from_scratch',
        'clone_internal_store',
        'external_reference_blueprint',
        'setup_and_clone',
      ],
    },
    rationale: { type: 'string' },
    confidenceScore: { type: 'number', minimum: 0, maximum: 100 },
    rationaleSummary: { type: 'string' },
  },
} as const;

const helenaExecutiveSummaryAIPayloadSchema = z.object({
  executiveSummary: z.string().min(3).max(1500),
  handoffSummary: z.string().min(3).max(1500),
  nextAction: z.string().min(3).max(240),
  strengths: z.array(z.string().min(2).max(240)).min(2).max(8),
  risks: z.array(z.string().min(2).max(240)).min(1).max(8),
  rationaleSummary: z.string().min(3).max(700),
  qualityScore: scoreSchema,
});

const helenaExecutiveSummaryAIPayloadJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'executiveSummary',
    'handoffSummary',
    'nextAction',
    'strengths',
    'risks',
    'rationaleSummary',
    'qualityScore',
  ],
  properties: {
    executiveSummary: { type: 'string' },
    handoffSummary: { type: 'string' },
    nextAction: { type: 'string' },
    strengths: {
      type: 'array',
      items: { type: 'string' },
      minItems: 2,
      maxItems: 8,
    },
    risks: {
      type: 'array',
      items: { type: 'string' },
      minItems: 1,
      maxItems: 8,
    },
    rationaleSummary: { type: 'string' },
    qualityScore: { type: 'number', minimum: 0, maximum: 100 },
  },
} as const;

const rafaelManagerFinalizeAIPayloadSchema = z.object({
  opportunityScore: scoreSchema,
  confidenceScore: scoreSchema,
  evidenceCoverage: scoreSchema,
  recommendation: recommendationSchema,
  strengths: z.array(z.string().min(2).max(240)).min(2).max(8),
  risks: z.array(z.string().min(2).max(240)).min(1).max(8),
  missingSignals: z.array(z.string().min(2).max(200)).max(8),
  executiveSummary: z.string().min(3).max(1500),
  handoffSummary: z.string().min(3).max(1500),
  nextAction: z.string().min(3).max(240),
  managerSummary: z.string().min(3).max(600),
  rationaleSummary: z.string().min(3).max(700),
  qualityScore: scoreSchema,
});

const rafaelManagerFinalizeAIPayloadJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'opportunityScore',
    'confidenceScore',
    'evidenceCoverage',
    'recommendation',
    'strengths',
    'risks',
    'missingSignals',
    'executiveSummary',
    'handoffSummary',
    'nextAction',
    'managerSummary',
    'rationaleSummary',
    'qualityScore',
  ],
  properties: {
    opportunityScore: { type: 'number', minimum: 0, maximum: 100 },
    confidenceScore: { type: 'number', minimum: 0, maximum: 100 },
    evidenceCoverage: { type: 'number', minimum: 0, maximum: 100 },
    recommendation: { type: 'string', enum: ['approve_for_creation', 'review_manually', 'reject'] },
    strengths: {
      type: 'array',
      items: { type: 'string' },
      minItems: 2,
      maxItems: 8,
    },
    risks: {
      type: 'array',
      items: { type: 'string' },
      minItems: 1,
      maxItems: 8,
    },
    missingSignals: {
      type: 'array',
      items: { type: 'string' },
      maxItems: 8,
    },
    executiveSummary: { type: 'string' },
    handoffSummary: { type: 'string' },
    nextAction: { type: 'string' },
    managerSummary: { type: 'string' },
    rationaleSummary: { type: 'string' },
    qualityScore: { type: 'number', minimum: 0, maximum: 100 },
  },
} as const;

const assetBriefSchema = z.object({
  key: z.string().min(2).max(120),
  title: z.string().min(2).max(160),
  purpose: z.string().min(3).max(300),
  prompt: z.string().min(3).max(1600),
  required: z.boolean(),
  notes: z.string().max(400).nullable(),
});

const pendingAssetSchema = z.object({
  key: z.string().min(2).max(120),
  title: z.string().min(2).max(160),
  requiredFor: z.string().min(2).max(120),
  reason: z.string().min(3).max(300),
  status: pendingAssetStatusSchema,
});

const generationPlanAssetSchema = z.object({
  key: z.string().min(2).max(120),
  assetType: z.enum(['hero', 'banner', 'section_graphic', 'icon_set']),
  disposition: z.enum(['reused_authorized', 'generated_new', 'manual_required']),
  destinationSections: z.array(z.string().min(2).max(120)).min(1).max(6),
  generationPrompt: z.string().min(3).max(1600).nullable(),
  sourceReference: z.string().min(2).max(500).nullable(),
  rationale: z.string().min(3).max(400),
  humanReviewRequired: z.boolean(),
});

const ninaVisualAssetIntelligenceAIPayloadSchema = z.object({
  cloneMode: cloneModeSchema,
  sourceOwnership: sourceOwnershipSchema,
  assetPolicy: assetPolicySchema,
  themeMutationLevel: themeMutationLevelSchema,
  notes: z.string().min(3).max(1200),
  bannerRequirements: z.array(z.string().min(3).max(240)).min(1).max(8),
  assetBriefs: z.array(assetBriefSchema).min(1).max(8),
  pendingVisualAssets: z.array(pendingAssetSchema).min(0).max(8),
  pendingHeroAssets: z.array(pendingAssetSchema).min(0).max(4),
  assetGenerationPlan: z.object({
    assets: z.array(generationPlanAssetSchema).min(1).max(8),
    pendingActions: z.array(z.string().min(3).max(240)).max(8),
    qualityScore: scoreSchema,
    rationaleSummary: z.string().min(3).max(700),
  }),
  visualGenerationSummary: z.object({
    reusedAuthorized: z.number().int().min(0).max(20),
    generatedNew: z.number().int().min(0).max(20),
    manualRequired: z.number().int().min(0).max(20),
    pendingAssets: z.number().int().min(0).max(20),
    qualityScore: scoreSchema,
    rationaleSummary: z.string().min(3).max(700),
  }),
  rationaleSummary: z.string().min(3).max(700),
});

const ninaVisualAssetIntelligenceAIPayloadJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'cloneMode',
    'sourceOwnership',
    'assetPolicy',
    'themeMutationLevel',
    'notes',
    'bannerRequirements',
    'assetBriefs',
    'pendingVisualAssets',
    'pendingHeroAssets',
    'assetGenerationPlan',
    'visualGenerationSummary',
    'rationaleSummary',
  ],
  properties: {
    cloneMode: { type: 'string', enum: ['exact_clone_authorized', 'inspired_clone'] },
    sourceOwnership: { type: 'string', enum: ['owned', 'licensed', 'third_party_reference'] },
    assetPolicy: { type: 'string', enum: ['reuse_authorized', 'generate_new', 'manual_required'] },
    themeMutationLevel: { type: 'string', enum: ['safe', 'moderate', 'advanced'] },
    notes: { type: 'string' },
    bannerRequirements: {
      type: 'array',
      items: { type: 'string' },
      minItems: 1,
      maxItems: 8,
    },
    assetBriefs: {
      type: 'array',
      minItems: 1,
      maxItems: 8,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['key', 'title', 'purpose', 'prompt', 'required', 'notes'],
        properties: {
          key: { type: 'string' },
          title: { type: 'string' },
          purpose: { type: 'string' },
          prompt: { type: 'string' },
          required: { type: 'boolean' },
          notes: { type: ['string', 'null'] },
        },
      },
    },
    pendingVisualAssets: {
      type: 'array',
      maxItems: 8,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['key', 'title', 'requiredFor', 'reason', 'status'],
        properties: {
          key: { type: 'string' },
          title: { type: 'string' },
          requiredFor: { type: 'string' },
          reason: { type: 'string' },
          status: { type: 'string', enum: ['pending_asset', 'brief_ready'] },
        },
      },
    },
    pendingHeroAssets: {
      type: 'array',
      maxItems: 4,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['key', 'title', 'requiredFor', 'reason', 'status'],
        properties: {
          key: { type: 'string' },
          title: { type: 'string' },
          requiredFor: { type: 'string' },
          reason: { type: 'string' },
          status: { type: 'string', enum: ['pending_asset', 'brief_ready'] },
        },
      },
    },
    assetGenerationPlan: {
      type: 'object',
      additionalProperties: false,
      required: ['assets', 'pendingActions', 'qualityScore', 'rationaleSummary'],
      properties: {
        assets: {
          type: 'array',
          minItems: 1,
          maxItems: 8,
          items: {
            type: 'object',
            additionalProperties: false,
            required: [
              'key',
              'assetType',
              'disposition',
              'destinationSections',
              'generationPrompt',
              'sourceReference',
              'rationale',
              'humanReviewRequired',
            ],
            properties: {
              key: { type: 'string' },
              assetType: {
                type: 'string',
                enum: ['hero', 'banner', 'section_graphic', 'icon_set'],
              },
              disposition: {
                type: 'string',
                enum: ['reused_authorized', 'generated_new', 'manual_required'],
              },
              destinationSections: {
                type: 'array',
                items: { type: 'string' },
                minItems: 1,
                maxItems: 6,
              },
              generationPrompt: {
                anyOf: [{ type: 'string' }, { type: 'null' }],
              },
              sourceReference: {
                anyOf: [{ type: 'string' }, { type: 'null' }],
              },
              rationale: { type: 'string' },
              humanReviewRequired: { type: 'boolean' },
            },
          },
        },
        pendingActions: {
          type: 'array',
          items: { type: 'string' },
          maxItems: 8,
        },
        qualityScore: { type: 'number', minimum: 0, maximum: 100 },
        rationaleSummary: { type: 'string' },
      },
    },
    visualGenerationSummary: {
      type: 'object',
      additionalProperties: false,
      required: [
        'reusedAuthorized',
        'generatedNew',
        'manualRequired',
        'pendingAssets',
        'qualityScore',
        'rationaleSummary',
      ],
      properties: {
        reusedAuthorized: { type: 'integer', minimum: 0, maximum: 20 },
        generatedNew: { type: 'integer', minimum: 0, maximum: 20 },
        manualRequired: { type: 'integer', minimum: 0, maximum: 20 },
        pendingAssets: { type: 'integer', minimum: 0, maximum: 20 },
        qualityScore: { type: 'number', minimum: 0, maximum: 100 },
        rationaleSummary: { type: 'string' },
      },
    },
    rationaleSummary: { type: 'string' },
  },
} as const;

export type JarvisRouteAIPayload = z.infer<typeof jarvisRouteAIPayloadSchema>;
export type JarvisHandoffAIPayload = z.infer<typeof jarvisHandoffAIPayloadSchema>;
export type HelenaExecutiveSummaryAIPayload = z.infer<
  typeof helenaExecutiveSummaryAIPayloadSchema
>;
export type RafaelManagerFinalizeAIPayload = z.infer<
  typeof rafaelManagerFinalizeAIPayloadSchema
>;
export type NinaVisualAssetIntelligenceAIPayload = z.infer<
  typeof ninaVisualAssetIntelligenceAIPayloadSchema
>;

export interface HelenaExecutiveSummaryPromptInput {
  input: OpportunityMiningRequest;
  adAnalysis: OpportunityAdAnalysis;
  traffic: OpportunityTrafficAssessment;
  products: OpportunityProductAssessment;
  baselineReport: OpportunityExecutiveReport;
}

export interface RafaelManagerFinalizePromptInput {
  mission: OpportunityMiningRequest;
  baselineReport: OpportunityExecutiveReport;
}

export interface NinaVisualAssetPromptInput {
  request: CaioExecutionInput;
  baselineBlueprint: GenerateVisualBlueprintOutput;
  inferredCloneMode: z.infer<typeof cloneModeSchema>;
  inferredSourceOwnership: z.infer<typeof sourceOwnershipSchema>;
  inferredAssetPolicy: z.infer<typeof assetPolicySchema>;
}

export const buildDefaultAgentPromptRegistry = (): AgentPromptRegistry =>
  new AgentPromptRegistry()
    .register<JarvisRoutingInput, JarvisRouteAIPayload>({
      key: AI_PROMPT_KEYS.jarvisRouteMission,
      agentCode: 'jarvis',
      modelProfileId: 'jarvis_operational',
      schema: createStructuredSchema(
        'jarvis_route_mission',
        'Route an internal mission to the correct operational team with a concise rationale.',
        jarvisRouteAIPayloadJsonSchema,
        jarvisRouteAIPayloadSchema,
      ),
      buildMessages: (input) => [
        {
          role: 'system',
          content:
            'Voce e JARVIS, uma camada executiva operacional. Decida apenas entre os times opportunities e creation. Seja objetivo, seguro e orientado a guardrails. Nunca invente times novos.',
        },
        {
          role: 'user',
          content: `Classifique esta missao e devolva JSON valido.\n${jsonText(input)}`,
        },
      ],
    })
    .register<JarvisHandoffDecisionInput, JarvisHandoffAIPayload>({
      key: AI_PROMPT_KEYS.jarvisEvaluateHandoff,
      agentCode: 'jarvis',
      modelProfileId: 'jarvis_operational',
      schema: createStructuredSchema(
        'jarvis_evaluate_handoff',
        'Evaluate whether an opportunity handoff should auto-route to creation, require approval, or be blocked.',
        jarvisHandoffAIPayloadJsonSchema,
        jarvisHandoffAIPayloadSchema,
      ),
      buildMessages: (input) => [
        {
          role: 'system',
          content:
            'Voce e JARVIS. Avalie handoffs opportunity -> creation com guardrails de autonomia. Prefira approval_required quando houver ambiguidade. So use auto_routed quando os sinais estiverem fortes e o risco estiver controlado.',
        },
        {
          role: 'user',
          content: `Avalie este handoff e devolva apenas JSON valido.\n${jsonText(input)}`,
        },
      ],
    })
    .register<HelenaExecutiveSummaryPromptInput, HelenaExecutiveSummaryAIPayload>({
      key: AI_PROMPT_KEYS.helenaExecutiveSummary,
      agentCode: 'helena',
      modelProfileId: 'helena_executive',
      schema: createStructuredSchema(
        'helena_executive_summary',
        'Synthesize the executive summary and handoff summary for an opportunity report.',
        helenaExecutiveSummaryAIPayloadJsonSchema,
        helenaExecutiveSummaryAIPayloadSchema,
      ),
      buildMessages: (input) => [
        {
          role: 'system',
          content:
            'Voce e Helena, especialista em consolidacao executiva. Sua funcao e transformar sinais imperfeitos em sintese operacional clara, sem exagerar a confianca. Escreva em pt-BR.',
        },
        {
          role: 'user',
          content: `Consolide um resumo executivo e um handoff operacional para o time do Caio.\n${jsonText(
            input,
          )}`,
        },
      ],
    })
    .register<RafaelManagerFinalizePromptInput, RafaelManagerFinalizeAIPayload>({
      key: AI_PROMPT_KEYS.rafaelManagerFinalize,
      agentCode: 'rafael',
      modelProfileId: 'rafael_manager',
      schema: createStructuredSchema(
        'rafael_manager_finalize',
        'Finalize the opportunity recommendation with guarded scores and concise rationale.',
        rafaelManagerFinalizeAIPayloadJsonSchema,
        rafaelManagerFinalizeAIPayloadSchema,
      ),
      buildMessages: (input) => [
        {
          role: 'system',
          content:
            'Voce e Rafael, gerente do time de oportunidades. Reavalie o relatorio com pragmatismo, sem autonomia cega. Ajuste score, confianca e recomendacao de forma responsavel. Escreva em pt-BR.',
        },
        {
          role: 'user',
          content: `Finalize esta oportunidade e devolva apenas JSON valido.\n${jsonText(input)}`,
        },
      ],
    })
    .register<NinaVisualAssetPromptInput, NinaVisualAssetIntelligenceAIPayload>({
      key: AI_PROMPT_KEYS.ninaVisualAssetIntelligence,
      agentCode: 'nina',
      modelProfileId: 'nina_visual',
      schema: createStructuredSchema(
        'nina_visual_asset_intelligence',
        'Plan safe visual assets and clone policy for Shopify theme application.',
        ninaVisualAssetIntelligenceAIPayloadJsonSchema,
        ninaVisualAssetIntelligenceAIPayloadSchema,
      ),
      buildMessages: (input) => [
        {
          role: 'system',
          content:
            'Voce e Nina, especialista visual. Respeite rigorosamente autorizacao de assets. exact_clone_authorized so e permitido quando a origem for owned ou licensed. Para third_party_reference, prefira inspired_clone e generate_new. Escreva em pt-BR.',
        },
        {
          role: 'user',
          content: `Enriqueça o planejamento visual, os briefs e o plano de assets.\n${jsonText(input)}`,
        },
      ],
    });
