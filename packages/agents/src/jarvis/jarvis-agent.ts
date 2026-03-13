import type {
  JarvisHandoffDecisionInput,
  JarvisHandoffDecisionOutput,
  JarvisRoutingInput,
  JarvisRoutingOutput
} from '@gsgroup/schemas';
import { HierarchicalAgent, type AgentExecutionContext, type AgentResult } from '../base-agent';
import { agentRegistry } from '../registry';

const JARVIS_ROUTE_PROMPT_KEY = 'jarvis.route_mission';
const JARVIS_HANDOFF_PROMPT_KEY = 'jarvis.evaluate_handoff';

const detectMissionType = (input: JarvisRoutingInput): JarvisRoutingOutput['missionType'] => {
  if (input.missionTypeHint) {
    return input.missionTypeHint;
  }

  const normalized = input.command.toLowerCase();
  if (['oportun', 'trafego', 'anuncio', 'ads', 'produto vencedor', 'relatorio'].some((term) => normalized.includes(term))) {
    return 'opportunity_mining';
  }

  return 'store_creation';
};

const detectOpportunityIntent = (command: string): boolean => {
  const normalized = command.toLowerCase();
  return ['oportun', 'trafego', 'anuncio', 'ads', 'produto vencedor', 'relatorio'].some((term) =>
    normalized.includes(term),
  );
};

const buildFallbackRoutingOutput = (input: JarvisRoutingInput): JarvisRoutingOutput => {
  const missionType = detectMissionType(input);
  const routeToRafael =
    input.preferredManager === 'rafael' ||
    missionType === 'opportunity_mining' ||
    (input.preferredManager !== 'caio' && detectOpportunityIntent(input.command));

  return routeToRafael
    ? {
        missionType: 'opportunity_mining',
        executiveAgentCode: 'jarvis',
        teamCode: 'opportunities',
        managerAgentCode: 'rafael',
        assignedAgentCode: 'rafael',
        intent: 'discover_opportunities',
        title: 'Missao de mineracao de oportunidades',
        summary: 'JARVIS encaminhou a demanda para Rafael e seu time de oportunidades.',
        rationale: 'A solicitacao envolve analise de oportunidades, anuncios, trafego ou relatorios.'
      }
    : {
        missionType: 'store_creation',
        executiveAgentCode: 'jarvis',
        teamCode: 'creation',
        managerAgentCode: 'caio',
        assignedAgentCode: 'caio',
        intent: 'create_store',
        title: 'Missao de criacao de loja',
        summary: 'JARVIS encaminhou a demanda para Caio e seu time de criacao.',
        rationale: 'A solicitacao envolve onboarding, setup operacional, produtos ou visual de loja.'
      };
};

const buildFallbackHandoffDecision = (
  input: JarvisHandoffDecisionInput,
): JarvisHandoffDecisionOutput => {
  const recommendation = input.handoff.recommendation;
  const highRiskSignals = input.handoff.risks.filter((risk) =>
    ['compliance', 'regulatorio', 'sinal ausente', 'risco alto', 'bloqueio'].some((term) =>
      risk.toLowerCase().includes(term),
    ),
  );
  const evidenceCoverage = input.handoff.evidenceCoverage;
  const isStrongOpportunity =
    recommendation === 'approve_for_creation' &&
    input.handoff.opportunityScore >= 78 &&
    input.handoff.confidenceScore >= 76 &&
    evidenceCoverage >= 72 &&
    highRiskSignals.length === 0 &&
    !input.handoff.escalationRequired &&
    !input.handoff.humanReviewRequired;

  const shouldOpenCreationMission = isStrongOpportunity;
  const shouldCreateApprovalGate =
    !shouldOpenCreationMission &&
    recommendation !== 'reject' &&
    input.handoff.opportunityScore >= 62 &&
    input.handoff.confidenceScore >= 58 &&
    evidenceCoverage >= 48;

  const rationale = shouldOpenCreationMission
    ? 'Oportunidade aprovada com score, confianca e cobertura de evidencia suficientes para abrir criacao automaticamente.'
    : shouldCreateApprovalGate
      ? 'Oportunidade promissora, mas exige gate humano por cobertura parcial, risco ou confianca abaixo do threshold de autonomia.'
      : 'Oportunidade bloqueada por evidencia fraca, recomendacao negativa ou risco elevado.';

  return {
    executiveAgentCode: 'jarvis',
    targetTeamCode: 'creation',
    targetManagerAgentCode: 'caio',
    shouldOpenCreationMission,
    shouldCreateApprovalGate,
    status: shouldOpenCreationMission
      ? 'auto_routed'
      : shouldCreateApprovalGate
        ? 'approval_required'
        : 'blocked',
    rationale,
    confidenceScore: input.handoff.confidenceScore,
    escalationRequired: input.handoff.escalationRequired,
    humanReviewRequired: input.handoff.humanReviewRequired || shouldCreateApprovalGate,
    suggestedMode: input.handoff.suggestedMode
  };
};

export class JarvisAgent extends HierarchicalAgent<JarvisRoutingInput, JarvisRoutingOutput> {
  readonly version = '0.4.0';
  readonly profile = agentRegistry.jarvis;

  async execute(
    input: JarvisRoutingInput,
    context: AgentExecutionContext,
  ): Promise<AgentResult<JarvisRoutingOutput>> {
    const logger = context.logger.child({
      agent: this.name,
      runId: context.runId
    });
    const fallbackOutput = buildFallbackRoutingOutput(input);
    const reasoningService = context.reasoningService;
    const reasoningAttempt =
      reasoningService?.isEnabled(JARVIS_ROUTE_PROMPT_KEY)
        ? await reasoningService.tryRunPrompt<
            JarvisRoutingInput,
            {
              missionType: 'store_creation' | 'opportunity_mining';
              teamCode: 'creation' | 'opportunities';
              managerAgentCode: 'caio' | 'rafael';
              assignedAgentCode: 'caio' | 'rafael';
              intent: 'create_store' | 'discover_opportunities';
              title: string;
              summary: string;
              rationale: string;
              confidenceScore: number;
              rationaleSummary: string;
            }
          >({
            promptKey: JARVIS_ROUTE_PROMPT_KEY,
            input,
            ...(context.signal ? { signal: context.signal } : {})
          })
        : null;
    const aiOutput =
      reasoningAttempt?.status === 'completed'
        ? {
            missionType: reasoningAttempt.output.missionType,
            executiveAgentCode: 'jarvis' as const,
            teamCode: reasoningAttempt.output.teamCode,
            managerAgentCode: reasoningAttempt.output.managerAgentCode,
            assignedAgentCode: reasoningAttempt.output.assignedAgentCode,
            intent: reasoningAttempt.output.intent,
            title: reasoningAttempt.output.title,
            summary: reasoningAttempt.output.summary,
            rationale: reasoningAttempt.output.rationale
          }
        : null;
    const output = aiOutput ?? fallbackOutput;
    const aiRecord = reasoningService?.buildRecord(
      JARVIS_ROUTE_PROMPT_KEY,
      reasoningAttempt ?? null,
      {
        fallbackUsed: aiOutput === null && reasoningAttempt !== null
      },
    );

    logger.info('Jarvis routed mission', {
      managerAgentCode: output.managerAgentCode,
      missionType: output.missionType,
      decisionSource: aiOutput ? 'ai' : 'deterministic'
    });

    return {
      status: 'completed',
      output,
      metadata: {
        decisionSource: aiOutput ? 'ai' : 'deterministic',
        ...(aiRecord ? { ai: aiRecord } : {})
      }
    };
  }

  async evaluateHandoff(
    input: JarvisHandoffDecisionInput,
    context: AgentExecutionContext,
  ): Promise<AgentResult<JarvisHandoffDecisionOutput>> {
    const logger = context.logger.child({
      agent: this.name,
      runId: context.runId,
      phase: 'handoff'
    });
    const fallbackOutput = buildFallbackHandoffDecision(input);
    const reasoningService = context.reasoningService;
    const reasoningAttempt =
      reasoningService?.isEnabled(JARVIS_HANDOFF_PROMPT_KEY)
        ? await reasoningService.tryRunPrompt<
            JarvisHandoffDecisionInput,
            {
              status: 'auto_routed' | 'approval_required' | 'blocked';
              shouldOpenCreationMission: boolean;
              shouldCreateApprovalGate: boolean;
              suggestedMode:
                | 'create_from_scratch'
                | 'clone_internal_store'
                | 'external_reference_blueprint'
                | 'setup_and_clone';
              rationale: string;
              confidenceScore: number;
              rationaleSummary: string;
            }
          >({
            promptKey: JARVIS_HANDOFF_PROMPT_KEY,
            input,
            ...(context.signal ? { signal: context.signal } : {})
          })
        : null;
    const hardBlocked =
      input.handoff.recommendation === 'reject' || input.handoff.escalationRequired;
    const autoRouteDisallowed =
      hardBlocked ||
      input.handoff.opportunityScore < 76 ||
      input.handoff.confidenceScore < 72 ||
      input.handoff.evidenceCoverage < 66 ||
      input.handoff.humanReviewRequired;
    const aiOutput =
      reasoningAttempt?.status === 'completed'
        ? {
            executiveAgentCode: 'jarvis' as const,
            targetTeamCode: 'creation' as const,
            targetManagerAgentCode: 'caio' as const,
            shouldOpenCreationMission:
              autoRouteDisallowed ? false : reasoningAttempt.output.shouldOpenCreationMission,
            shouldCreateApprovalGate:
              hardBlocked
                ? false
                : autoRouteDisallowed
                  ? true
                : reasoningAttempt.output.shouldCreateApprovalGate,
            status:
              hardBlocked
                ? 'blocked'
                : autoRouteDisallowed && reasoningAttempt.output.status === 'auto_routed'
                  ? 'approval_required'
                  : reasoningAttempt.output.status,
            rationale: reasoningAttempt.output.rationale,
            confidenceScore: Math.round(
              (input.handoff.confidenceScore + reasoningAttempt.output.confidenceScore) / 2,
            ),
            escalationRequired: input.handoff.escalationRequired,
            humanReviewRequired:
              input.handoff.humanReviewRequired ||
              reasoningAttempt.output.status !== 'auto_routed' ||
              autoRouteDisallowed,
            suggestedMode: reasoningAttempt.output.suggestedMode
          }
        : null;
    const output = aiOutput ?? fallbackOutput;
    const aiRecord = reasoningService?.buildRecord(
      JARVIS_HANDOFF_PROMPT_KEY,
      reasoningAttempt ?? null,
      {
        fallbackUsed: aiOutput === null && reasoningAttempt !== null
      },
    );

    logger.info('Jarvis evaluated opportunity handoff', {
      sourceMissionId: input.sourceMissionId,
      status: output.status,
      confidenceScore: output.confidenceScore,
      opportunityScore: input.handoff.opportunityScore,
      evidenceCoverage: input.handoff.evidenceCoverage,
      missingSignals: input.handoff.missingSignals,
      decisionSource: aiOutput ? 'ai' : 'deterministic'
    });

    return {
      status: 'completed',
      output,
      metadata: {
        decisionSource: aiOutput ? 'ai' : 'deterministic',
        ...(aiRecord ? { ai: aiRecord } : {})
      }
    };
  }
}
