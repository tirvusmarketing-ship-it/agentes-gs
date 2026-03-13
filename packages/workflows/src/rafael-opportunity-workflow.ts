import type { AgentReasoningService } from '@gsgroup/ai';
import { generateId, type StructuredLogger } from '@gsgroup/core';
import { type Prisma } from '@gsgroup/db';
import {
  RafaelAgent,
  createOpportunitiesSpecialistRegistry,
  type OpportunitiesSpecialistAgent
} from '@gsgroup/agents';
import type {
  OpportunityAdAnalysis,
  OpportunityExecutiveReport,
  OpportunityMiningRequest,
  OpportunityProductAssessment,
  OpportunityTrafficAssessment,
  OpportunityWorkflowStepKey,
  OpportunitiesSpecialistCode
} from '@gsgroup/schemas';
import { opportunityMiningRequestSchema } from '@gsgroup/schemas';
import { CaioJobService } from './services/caio-job-service';
import { PipelineService } from './services/pipeline-service';
import {
  MockRafaelTools,
  type OpportunityValidationOutput,
  type RafaelTools
} from './tools/rafael-tools';

type WorkflowRunStatus = 'completed' | 'failed' | 'skipped';

export interface RafaelOpportunityExecutionResult {
  status: WorkflowRunStatus;
  jobId: string;
  attempt: number;
  finalStatus?: 'completed' | 'failed';
  errorMessage?: string;
}

interface WorkflowState {
  missionId?: string;
  teamCode: string;
  input: OpportunityMiningRequest;
  validation?: OpportunityValidationOutput;
  adAnalysis?: OpportunityAdAnalysis;
  traffic?: OpportunityTrafficAssessment;
  products?: OpportunityProductAssessment;
  executiveReport?: OpportunityExecutiveReport;
}

interface ExecuteStepConfig<TOutput extends Prisma.JsonValue> {
  jobId: string;
  missionId: string | undefined;
  teamCode: string;
  attempt: number;
  sequence: number;
  stepKey: OpportunityWorkflowStepKey;
  inputSummary: Prisma.JsonValue | null;
  actorUserId: string;
  managerRunId: string;
  specialistCode: OpportunitiesSpecialistCode;
  specialistInput: OpportunityMiningRequest;
  run: () => Promise<TOutput>;
}

export interface RafaelOpportunityWorkflowDependencies {
  logger: StructuredLogger;
  pipelineService: PipelineService;
  jobService?: CaioJobService;
  agent?: RafaelAgent;
  tools?: RafaelTools;
  opportunitySpecialists?: Record<OpportunitiesSpecialistCode, OpportunitiesSpecialistAgent>;
  reasoningService?: AgentReasoningService;
}

export class RafaelOpportunityWorkflowRunner {
  private readonly jobService: CaioJobService;
  private readonly pipelineService: PipelineService;
  private readonly agent: RafaelAgent;
  private readonly tools: RafaelTools;
  private readonly opportunitySpecialists: Record<
    OpportunitiesSpecialistCode,
    OpportunitiesSpecialistAgent
  >;
  private readonly logger: StructuredLogger;
  private readonly reasoningService: AgentReasoningService | undefined;

  constructor(dependencies: RafaelOpportunityWorkflowDependencies) {
    this.logger = dependencies.logger;
    this.pipelineService = dependencies.pipelineService;
    this.jobService = dependencies.jobService ?? new CaioJobService();
    this.agent = dependencies.agent ?? new RafaelAgent();
    this.tools = dependencies.tools ?? new MockRafaelTools();
    this.reasoningService = dependencies.reasoningService;
    this.opportunitySpecialists =
      dependencies.opportunitySpecialists ?? createOpportunitiesSpecialistRegistry();
  }

  async run(jobId: string): Promise<RafaelOpportunityExecutionResult> {
    const startResult = await this.jobService.startWorkflow(jobId, (payload) =>
      opportunityMiningRequestSchema.parse(payload),
    );

    if (!startResult.shouldRun) {
      this.logger.info('Opportunity job skipped because it is already finalized', {
        jobId: startResult.job.id,
        status: startResult.job.status
      });

      return {
        status: 'skipped',
        jobId: startResult.job.id,
        attempt: startResult.attempt
      };
    }

    const attempt = startResult.attempt;
    const workflowLogger = this.logger.child({
      workflow: 'rafael_opportunity_workflow',
      jobId,
      attempt
    });

    const state: WorkflowState = {
      input: startResult.input,
      teamCode: startResult.job.teamCode ?? 'opportunities',
      ...(startResult.job.missionId ? { missionId: startResult.job.missionId } : {})
    };

    const actorUserId = state.input.requestedByUserId;
    let managerRunId: string | null = null;

    try {
      const executiveRun =
        state.missionId
          ? await this.jobService.getLatestMissionAgentRun(state.missionId, 'jarvis')
          : null;

      const managerRun = await this.jobService.startAgentRun({
        ...(executiveRun?.id ? { parentRunId: executiveRun.id } : {}),
        ...(state.missionId ? { missionId: state.missionId } : {}),
        teamCode: state.teamCode,
        jobId,
        attempt,
        mode: 'opportunity_mining',
        inputSnapshot: state.input as unknown as Prisma.InputJsonValue,
        agentName: this.agent.name,
        agentRole: 'manager',
        delegatedByAgentCode: 'jarvis',
        assignedToAgentCode: 'rafael',
        supervisedByAgentCode: 'jarvis',
        agentVersion: this.agent.version,
        actorUserId
      });
      managerRunId = managerRun.id;

      const planResult = await this.agent.execute(
        {
          phase: 'plan',
          mission: state.input
        },
        {
          runId: generateId(),
          logger: workflowLogger.child({ component: 'manager_plan' }),
          now: new Date(),
          ...(this.reasoningService ? { reasoningService: this.reasoningService } : {})
        },
      );

      if (planResult.status !== 'completed' || !planResult.output) {
        throw new Error(planResult.reason ?? 'Rafael could not produce an opportunity plan');
      }

      await this.executeStep({
        jobId,
        missionId: state.missionId,
        teamCode: state.teamCode,
        attempt,
        sequence: 1,
        stepKey: 'validate_target',
        inputSummary: {
          storeUrl: state.input.storeUrl,
          niche: state.input.niche,
          market: state.input.market
        },
        actorUserId,
        managerRunId,
        specialistCode: planResult.output.stepAssignments.validate_target ?? 'murilo',
        specialistInput: state.input,
        run: async () => {
          const output = await this.tools.validateTarget(state.input);
          state.validation = output;
          return output as unknown as Prisma.JsonValue;
        }
      });

      await this.executeStep({
        jobId,
        missionId: state.missionId,
        teamCode: state.teamCode,
        attempt,
        sequence: 2,
        stepKey: 'analyze_ad_signals',
        inputSummary: {
          adLibraryLinks: state.input.adLibraryLinks ?? [],
          storeUrl: state.input.storeUrl
        },
        actorUserId,
        managerRunId,
        specialistCode: planResult.output.stepAssignments.analyze_ad_signals ?? 'murilo',
        specialistInput: state.input,
        run: async () => {
          const output = await this.tools.analyzeAdLibrarySignals(state.input);
          state.adAnalysis = output;
          return output as unknown as Prisma.JsonValue;
        }
      });

      await this.executeStep({
        jobId,
        missionId: state.missionId,
        teamCode: state.teamCode,
        attempt,
        sequence: 3,
        stepKey: 'estimate_store_traffic',
        inputSummary: {
          storeUrl: state.input.storeUrl,
          market: state.input.market
        },
        actorUserId,
        managerRunId,
        specialistCode: planResult.output.stepAssignments.estimate_store_traffic ?? 'felipe',
        specialistInput: state.input,
        run: async () => {
          const output = await this.tools.estimateStoreTraffic(state.input);
          state.traffic = output;
          return output as unknown as Prisma.JsonValue;
        }
      });

      await this.executeStep({
        jobId,
        missionId: state.missionId,
        teamCode: state.teamCode,
        attempt,
        sequence: 4,
        stepKey: 'detect_store_products',
        inputSummary: {
          productHints: state.input.productHints ?? [],
          niche: state.input.niche
        },
        actorUserId,
        managerRunId,
        specialistCode: planResult.output.stepAssignments.detect_store_products ?? 'bianca',
        specialistInput: state.input,
        run: async () => {
          const output = await this.tools.detectStoreProducts(state.input);
          state.products = output;
          return output as unknown as Prisma.JsonValue;
        }
      });

      await this.executeStep({
        jobId,
        missionId: state.missionId,
        teamCode: state.teamCode,
        attempt,
        sequence: 5,
        stepKey: 'consolidate_executive_report',
        inputSummary: {
          storeUrl: state.input.storeUrl,
          niche: state.input.niche,
          trafficBand: state.traffic?.trafficBand ?? null
        },
        actorUserId,
        managerRunId,
        specialistCode: planResult.output.stepAssignments.consolidate_executive_report ?? 'helena',
        specialistInput: state.input,
        run: async () => {
          if (!state.adAnalysis || !state.traffic || !state.products) {
            throw new Error('Analises anteriores sao obrigatorias antes do relatorio executivo.');
          }

          const output = await this.tools.consolidateExecutiveReport({
            input: state.input,
            adAnalysis: state.adAnalysis,
            traffic: state.traffic,
            products: state.products
          });

          state.executiveReport = output;
          return output as unknown as Prisma.JsonValue;
        }
      });

      if (!state.executiveReport) {
        throw new Error('Relatorio executivo nao foi gerado.');
      }

      const finalResult = await this.agent.execute(
        {
          phase: 'finalize',
          mission: state.input,
          specialistFindings: state.executiveReport
        },
        {
          runId: generateId(),
          logger: workflowLogger.child({ component: 'manager_finalize' }),
          now: new Date(),
          ...(this.reasoningService ? { reasoningService: this.reasoningService } : {})
        },
      );

      if (finalResult.status !== 'completed' || !finalResult.output?.finalReport) {
        throw new Error(finalResult.reason ?? 'Rafael could not finalize the opportunity report');
      }

      const handoffProcessing =
        state.missionId && finalResult.output.handoff
          ? await this.pipelineService.processOpportunityHandoff({
              sourceMissionId: state.missionId,
              sourceJobId: jobId,
              requestedByUserId: actorUserId,
              report: finalResult.output.finalReport,
              handoffCandidate: finalResult.output.handoff
            })
          : null;

      const finalStep = await this.jobService.startStep({
        jobId,
        stepKey: 'finalize_recommendation',
        stepName: 'finalize_recommendation',
        sequence: 6,
        attempt,
        input: {
          opportunityScore: state.executiveReport.opportunityScore,
          recommendation: state.executiveReport.recommendation,
          confidenceScore: state.executiveReport.confidenceScore
        },
        actorUserId
      });

      const finalOutput = {
        report: finalResult.output.finalReport,
        handoff: handoffProcessing?.handoff ?? null,
        routing: handoffProcessing?.jarvisDecision ?? null,
        creationLaunch: handoffProcessing?.creationLaunch ?? null,
        manager: {
          summary: finalResult.output.summary,
          delegatedSpecialists: finalResult.output.delegatedSpecialists,
          managerConfidenceScore: finalResult.output.managerConfidenceScore,
          ai: finalResult.metadata ?? null
        }
      } as unknown as Prisma.JsonValue;

      await this.jobService.completeStep({
        stepId: finalStep.id,
        jobId,
        stepKey: 'finalize_recommendation',
        output: finalOutput,
        actorUserId
      });

      await this.jobService.completeAgentRun({
        agentRunId: managerRun.id,
        outputSnapshot: {
          report: finalResult.output.finalReport,
          handoff: handoffProcessing?.handoff ?? null,
          routing: handoffProcessing?.jarvisDecision ?? null,
          managerMetadata: finalResult.metadata ?? null
        } as unknown as Prisma.InputJsonValue,
        confidenceScore: finalResult.output.managerConfidenceScore,
        qualityScore: finalResult.output.finalReport.evidenceCoverage,
        escalationRequired: finalResult.output.escalationRequired,
        humanReviewRequired: finalResult.output.humanReviewRequired,
        evaluation: {
          opportunityScore: finalResult.output.finalReport.opportunityScore,
          recommendation: finalResult.output.finalReport.recommendation,
          evidenceCoverage: finalResult.output.finalReport.evidenceCoverage,
          missingSignals: finalResult.output.finalReport.missingSignals,
          strengths: finalResult.output.finalReport.strengths,
          risks: finalResult.output.finalReport.risks,
          nextAction: finalResult.output.finalReport.nextAction,
          ai: finalResult.metadata ?? null
        } as Prisma.InputJsonValue,
        actorUserId
      });

      if (state.missionId) {
        await this.jobService.updateMissionAssessment({
          missionId: state.missionId,
          confidenceScore: finalResult.output.managerConfidenceScore,
          qualityScore: finalResult.output.finalReport.evidenceCoverage,
          escalationRequired: finalResult.output.escalationRequired,
          humanReviewRequired: finalResult.output.humanReviewRequired,
          evaluation: {
            opportunityScore: finalResult.output.finalReport.opportunityScore,
            recommendation: finalResult.output.finalReport.recommendation,
            evidenceCoverage: finalResult.output.finalReport.evidenceCoverage,
            missingSignals: finalResult.output.finalReport.missingSignals,
            nextAction: finalResult.output.finalReport.nextAction,
            handoffId: handoffProcessing?.handoff.id ?? null,
            creationMissionId: handoffProcessing?.creationLaunch?.missionId ?? null,
            ai: finalResult.metadata ?? null
          } as Prisma.InputJsonValue
        });
      }

      await this.jobService.markJobCompleted({
        jobId,
        actorUserId,
        result: finalOutput as Prisma.InputJsonValue
      });

      const toolAudit = await this.tools.createAuditLog({
        action: 'workflow_completed',
        metadata: {
          attempt,
          mode: 'opportunity_mining',
          teamCode: state.teamCode,
          recommendation: finalResult.output.finalReport.recommendation
        }
      });

      await this.jobService.recordAudit({
        action: toolAudit.action,
        entityType: 'job',
        entityId: jobId,
        ...(state.missionId ? { missionId: state.missionId } : {}),
        jobId,
        actorUserId,
        metadata: toolAudit.metadata as unknown as Prisma.InputJsonValue
      });

      return {
        status: 'completed',
        jobId,
        attempt,
        finalStatus: 'completed'
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown workflow error';
      const willRetry = attempt < startResult.job.maxAttempts;

      if (managerRunId) {
        await this.jobService.failAgentRun({
          agentRunId: managerRunId,
          errorMessage: message
        });
      }

      await this.jobService.markJobFailed({
        jobId,
        actorUserId,
        errorMessage: message,
        willRetry
      });

      return {
        status: 'failed',
        jobId,
        attempt,
        finalStatus: 'failed',
        errorMessage: message
      };
    }
  }

  private async executeStep<TOutput extends Prisma.JsonValue>(
    config: ExecuteStepConfig<TOutput>,
  ): Promise<TOutput> {
    const specialistAgent = this.opportunitySpecialists[config.specialistCode];
    const step = await this.jobService.startStep({
      jobId: config.jobId,
      stepKey: config.stepKey,
      stepName: config.stepKey,
      sequence: config.sequence,
      attempt: config.attempt,
      input: config.inputSummary,
      actorUserId: config.actorUserId
    });

    const specialistRun = await this.jobService.startAgentRun({
      parentRunId: config.managerRunId,
      ...(config.missionId ? { missionId: config.missionId } : {}),
      teamCode: config.teamCode,
      jobId: config.jobId,
      attempt: config.attempt,
      mode: config.stepKey,
      inputSnapshot: {
        stepKey: config.stepKey,
        summary: config.inputSummary
      } as Prisma.InputJsonValue,
      agentName: specialistAgent.name,
      agentRole: 'specialist',
      delegatedByAgentCode: 'rafael',
      assignedToAgentCode: config.specialistCode,
      supervisedByAgentCode: 'rafael',
      agentVersion: specialistAgent.version,
      actorUserId: config.actorUserId
    });

    try {
      const specialistResult = await specialistAgent.execute(config.specialistInput, {
        runId: generateId(),
        logger: this.logger.child({
          workflow: 'rafael_opportunity_workflow',
          stepKey: config.stepKey,
          specialist: config.specialistCode
        }),
        now: new Date(),
        ...(this.reasoningService ? { reasoningService: this.reasoningService } : {})
      });

      if (specialistResult.status !== 'completed' || !specialistResult.output) {
        throw new Error(specialistResult.reason ?? 'Specialist could not complete delegated step.');
      }

      const executionOutput = await config.run();
      const output = {
        specialist: specialistResult.output,
        execution: executionOutput
      } as unknown as TOutput;

      await this.jobService.completeAgentRun({
        agentRunId: specialistRun.id,
        outputSnapshot: specialistResult.output as unknown as Prisma.InputJsonValue,
        ...(typeof specialistResult.output.confidenceScore === 'number'
          ? { confidenceScore: specialistResult.output.confidenceScore }
          : {}),
        ...(typeof specialistResult.output.qualityScore === 'number'
          ? { qualityScore: specialistResult.output.qualityScore }
          : {}),
        evaluation: {
          summary: specialistResult.output.summary,
          strengths: specialistResult.output.strengths ?? [],
          risks: specialistResult.output.risks ?? [],
          handoffNotes: specialistResult.output.handoffNotes ?? [],
          ...(specialistResult.metadata ? { metadata: specialistResult.metadata } : {})
        } as Prisma.InputJsonValue,
        actorUserId: config.actorUserId
      });

      await this.jobService.completeStep({
        stepId: step.id,
        jobId: config.jobId,
        stepKey: config.stepKey,
        output,
        actorUserId: config.actorUserId
      });

      return output;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown step error';
      await this.jobService.failAgentRun({
        agentRunId: specialistRun.id,
        errorMessage: message
      });
      await this.jobService.failStep({
        stepId: step.id,
        jobId: config.jobId,
        stepKey: config.stepKey,
        errorMessage: message,
        actorUserId: config.actorUserId
      });
      throw error;
    }
  }
}
