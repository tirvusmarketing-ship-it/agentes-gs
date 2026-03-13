import type {
  OpportunitiesSpecialistCode,
  OpportunityCreationHandoff,
  OpportunityExecutiveReport,
  OpportunityMiningRequest,
  OpportunityWorkflowStepKey
} from '@gsgroup/schemas';
import { HierarchicalAgent, type AgentExecutionContext, type AgentResult } from '../base-agent';
import { agentRegistry } from '../registry';

const RAFAEL_FINALIZE_PROMPT_KEY = 'rafael.manager_finalize';

const clampScore = (value: number, min = 0, max = 100): number =>
  Math.max(min, Math.min(max, Math.round(value)));

const detectHighRisk = (risks: string[]): boolean =>
  risks.some((risk) =>
    ['compliance', 'regulatorio', 'risco alto', 'sinal insuficiente', 'bloqueio'].some((term) =>
      risk.toLowerCase().includes(term),
    ),
  );

const deriveRecommendation = (report: OpportunityExecutiveReport) =>
  report.opportunityScore >= 82 && report.confidenceScore >= 80 && report.evidenceCoverage >= 74
    ? 'approve_for_creation'
    : report.opportunityScore >= 66 && report.confidenceScore >= 64
      ? 'review_manually'
      : 'reject';

export interface RafaelManagerInput {
  phase: 'plan' | 'finalize';
  mission: OpportunityMiningRequest;
  specialistFindings?: OpportunityExecutiveReport;
}

export interface RafaelManagerOutput {
  focus: 'opportunity_mining';
  delegatedSpecialists: OpportunitiesSpecialistCode[];
  stepPlan: OpportunityWorkflowStepKey[];
  stepAssignments: Partial<Record<OpportunityWorkflowStepKey, OpportunitiesSpecialistCode>>;
  summary: string;
  managerConfidenceScore: number;
  humanReviewRequired: boolean;
  escalationRequired: boolean;
  handoff?: OpportunityCreationHandoff;
  finalReport?: OpportunityExecutiveReport;
}

export class RafaelAgent extends HierarchicalAgent<RafaelManagerInput, RafaelManagerOutput> {
  readonly version = '0.4.0';
  readonly profile = agentRegistry.rafael;

  async execute(
    input: RafaelManagerInput,
    context: AgentExecutionContext,
  ): Promise<AgentResult<RafaelManagerOutput>> {
    context.logger.info('Rafael workflow phase executed', {
      runId: context.runId,
      phase: input.phase,
      storeUrl: input.mission.storeUrl
    });

    if (input.phase === 'finalize') {
      if (!input.specialistFindings) {
        return {
          status: 'failed',
          reason: 'Rafael precisa dos achados dos especialistas para consolidar o relatorio.'
        };
      }

      const reasoningService = context.reasoningService;
      const baselineReport = input.specialistFindings;
      const reasoningAttempt =
        reasoningService?.isEnabled(RAFAEL_FINALIZE_PROMPT_KEY)
          ? await reasoningService.tryRunPrompt<
              {
                mission: OpportunityMiningRequest;
                baselineReport: OpportunityExecutiveReport;
              },
              {
                opportunityScore: number;
                confidenceScore: number;
                evidenceCoverage: number;
                recommendation: 'approve_for_creation' | 'review_manually' | 'reject';
                strengths: string[];
                risks: string[];
                missingSignals: string[];
                executiveSummary: string;
                handoffSummary: string;
                nextAction: string;
                managerSummary: string;
                rationaleSummary: string;
                qualityScore: number;
              }
            >({
              promptKey: RAFAEL_FINALIZE_PROMPT_KEY,
              input: {
                mission: input.mission,
                baselineReport
              },
              ...(context.signal ? { signal: context.signal } : {})
            })
          : null;
      const aiReport =
        reasoningAttempt?.status === 'completed'
          ? {
              ...baselineReport,
              opportunityScore: clampScore(
                reasoningAttempt.output.opportunityScore,
                Math.max(0, baselineReport.opportunityScore - 12),
                Math.min(100, baselineReport.opportunityScore + 12),
              ),
              confidenceScore: clampScore(
                reasoningAttempt.output.confidenceScore,
                Math.max(0, baselineReport.confidenceScore - 10),
                Math.min(100, baselineReport.confidenceScore + 10),
              ),
              evidenceCoverage: clampScore(
                reasoningAttempt.output.evidenceCoverage,
                Math.max(0, baselineReport.evidenceCoverage - 8),
                Math.min(100, baselineReport.evidenceCoverage + 8),
              ),
              strengths: reasoningAttempt.output.strengths,
              risks: reasoningAttempt.output.risks,
              missingSignals: reasoningAttempt.output.missingSignals,
              executiveSummary: reasoningAttempt.output.executiveSummary,
              handoffSummary: reasoningAttempt.output.handoffSummary,
              nextAction: reasoningAttempt.output.nextAction,
            }
          : null;
      const finalReport: OpportunityExecutiveReport = aiReport
        ? {
            ...aiReport,
            recommendation: deriveRecommendation(aiReport),
            escalationRequired:
              detectHighRisk(aiReport.risks) || aiReport.confidenceScore < 62,
            humanReviewRequired:
              deriveRecommendation(aiReport) !== 'approve_for_creation' ||
              aiReport.evidenceCoverage < 70
          }
        : baselineReport;
      const managerSummary =
        reasoningAttempt?.status === 'completed'
          ? reasoningAttempt.output.managerSummary
          : 'Rafael consolidou os achados do time de oportunidades e devolveu a recomendacao final.';
      const aiRecord = reasoningService?.buildRecord(
        RAFAEL_FINALIZE_PROMPT_KEY,
        reasoningAttempt ?? null,
        {
          fallbackUsed: reasoningAttempt?.status !== 'completed' && reasoningAttempt !== null
        },
      );

      return {
        status: 'completed',
        output: {
          focus: 'opportunity_mining',
          delegatedSpecialists: ['murilo', 'felipe', 'bianca', 'helena'],
          stepPlan: [
            'validate_target',
            'analyze_ad_signals',
            'estimate_store_traffic',
            'detect_store_products',
            'consolidate_executive_report',
            'finalize_recommendation'
          ],
          stepAssignments: {
            validate_target: 'murilo',
            analyze_ad_signals: 'murilo',
            estimate_store_traffic: 'felipe',
            detect_store_products: 'bianca',
            consolidate_executive_report: 'helena'
          },
          summary: managerSummary,
          managerConfidenceScore: finalReport.confidenceScore,
          humanReviewRequired: finalReport.humanReviewRequired,
          escalationRequired: finalReport.escalationRequired,
          handoff: {
            sourceMissionId: 'pending',
            sourceJobId: 'pending',
            sourceTeamCode: 'opportunities',
            targetTeamCode: 'creation',
            storeUrl: finalReport.analyzedStore,
            niche: finalReport.niche,
            market: finalReport.market,
            primaryProduct: finalReport.primaryProduct,
            detectedProducts: finalReport.detectedProducts,
            adSignals: finalReport.adSignals,
            trafficEstimate: finalReport.trafficEstimate,
            opportunityScore: finalReport.opportunityScore,
            recommendation: finalReport.recommendation,
            executiveSummary: finalReport.executiveSummary,
            handoffSummary: finalReport.handoffSummary,
            evidenceCoverage: finalReport.evidenceCoverage,
            missingSignals: finalReport.missingSignals,
            confidenceScore: finalReport.confidenceScore,
            strengths: finalReport.strengths,
            risks: finalReport.risks,
            humanReviewRequired: finalReport.humanReviewRequired,
            escalationRequired: finalReport.escalationRequired,
            suggestedMode: 'setup_and_clone',
            suggestedCloneType: 'visual_and_products',
            targetManagerAgentCode: 'caio',
            createdByAgentCode: 'jarvis'
          },
          finalReport
        },
        metadata: {
          decisionSource: reasoningAttempt?.status === 'completed' ? 'ai' : 'deterministic',
          ...(aiRecord ? { ai: aiRecord } : {})
        }
      };
    }

    return {
      status: 'completed',
      output: {
        focus: 'opportunity_mining',
        delegatedSpecialists: ['murilo', 'felipe', 'bianca', 'helena'],
        stepPlan: [
          'validate_target',
          'analyze_ad_signals',
          'estimate_store_traffic',
          'detect_store_products',
          'consolidate_executive_report',
          'finalize_recommendation'
        ],
        stepAssignments: {
          validate_target: 'murilo',
          analyze_ad_signals: 'murilo',
          estimate_store_traffic: 'felipe',
          detect_store_products: 'bianca',
          consolidate_executive_report: 'helena'
        },
        summary:
          'Rafael estruturou a mineracao de oportunidades, definiu guardrails de evidencia e distribuiu a missao para Murilo, Felipe, Bianca e Helena.',
        managerConfidenceScore: input.mission.confidenceOverride ?? 80,
        humanReviewRequired: (input.mission.manualSignals?.length ?? 0) === 0,
        escalationRequired: false
      }
    };
  }
}
