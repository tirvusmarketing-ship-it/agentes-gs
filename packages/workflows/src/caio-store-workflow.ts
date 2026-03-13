import type { AgentReasoningService } from '@gsgroup/ai';
import { generateId, type StructuredLogger } from '@gsgroup/core';
import { type Prisma } from '@gsgroup/db';
import {
  CaioAgent,
  createCreationSpecialistRegistry,
  type CreationSpecialistAgent
} from '@gsgroup/agents';
import type {
  CaioExecutionInput,
  CaioWorkflowStepKey,
  CreationSpecialistCode
} from '@gsgroup/schemas';
import { createCaioJobRequestSchema } from '@gsgroup/schemas';
import { CaioJobService } from './services/caio-job-service';
import {
  MockCaioTools,
  type ApplyOperationalPresetOutput,
  type ApplyVisualThemeOutput,
  type CaioTools,
  type GenerateVisualBlueprintOutput,
  type MarkReadyForReviewOutput,
  type PrepareProductsImportOutput
} from './tools/caio-tools';

type WorkflowRunStatus = 'completed' | 'failed' | 'skipped';

export interface CaioWorkflowExecutionResult {
  status: WorkflowRunStatus;
  jobId: string;
  attempt: number;
  finalStatus?: 'waiting_review' | 'failed';
  errorMessage?: string;
}

interface WorkflowState {
  missionId?: string;
  teamCode: string;
  input: CaioExecutionInput;
  projectId?: string;
  storeId?: string;
  preset?: ApplyOperationalPresetOutput;
  products?: PrepareProductsImportOutput;
  visualBlueprint?: GenerateVisualBlueprintOutput;
  visualApplication?: ApplyVisualThemeOutput;
  review?: MarkReadyForReviewOutput;
  outputs: Record<string, Prisma.JsonValue>;
}

interface ExecuteStepConfig<TOutput extends Prisma.JsonValue> {
  jobId: string;
  missionId: string | undefined;
  attempt: number;
  sequence: number;
  stepKey: CaioWorkflowStepKey;
  inputSummary: Prisma.JsonValue | null;
  actorUserId: string;
  managerRunId: string | null;
  teamCode: string;
  specialistCode: CreationSpecialistCode;
  specialistInput: CaioExecutionInput;
  run: () => Promise<TOutput>;
}

export interface CaioStoreWorkflowDependencies {
  logger: StructuredLogger;
  jobService?: CaioJobService;
  agent?: CaioAgent;
  tools?: CaioTools;
  creationSpecialists?: Record<CreationSpecialistCode, CreationSpecialistAgent>;
  reasoningService?: AgentReasoningService;
}

export class CaioStoreWorkflowRunner {
  private readonly jobService: CaioJobService;
  private readonly agent: CaioAgent;
  private readonly tools: CaioTools;
  private readonly creationSpecialists: Record<CreationSpecialistCode, CreationSpecialistAgent>;
  private readonly logger: StructuredLogger;
  private readonly reasoningService: AgentReasoningService | undefined;

  constructor(dependencies: CaioStoreWorkflowDependencies) {
    this.logger = dependencies.logger;
    this.jobService = dependencies.jobService ?? new CaioJobService();
    this.agent = dependencies.agent ?? new CaioAgent();
    this.tools = dependencies.tools ?? new MockCaioTools();
    this.reasoningService = dependencies.reasoningService;
    this.creationSpecialists =
      dependencies.creationSpecialists ?? createCreationSpecialistRegistry();
  }

  async run(jobId: string): Promise<CaioWorkflowExecutionResult> {
    const startResult = await this.jobService.startWorkflow(jobId, (payload) =>
      createCaioJobRequestSchema.parse(payload),
    );

    if (!startResult.shouldRun) {
      this.logger.info('Job skipped because it is already finalized', {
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
      workflow: 'caio_store_workflow',
      jobId,
      attempt
    });

    const state: WorkflowState = {
      input: startResult.input,
      teamCode: startResult.job.teamCode ?? 'creation',
      outputs: {},
      ...(startResult.job.missionId ? { missionId: startResult.job.missionId } : {})
    };

    const actorUserId = state.input.requestedByUserId;
    let managerRunId: string | null = null;
    let managerOutput: Awaited<ReturnType<CaioAgent['execute']>>['output'] | null = null;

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
        mode: state.input.mode,
        inputSnapshot: state.input as unknown as Prisma.InputJsonValue,
        agentName: this.agent.name,
        agentRole: 'manager',
        delegatedByAgentCode: 'jarvis',
        assignedToAgentCode: 'caio',
        supervisedByAgentCode: 'jarvis',
        agentVersion: this.agent.version,
        actorUserId
      });
      managerRunId = managerRun.id;

      const agentResult = await this.agent.execute(state.input, {
        runId: generateId(),
        logger: workflowLogger.child({ component: 'manager' }),
        now: new Date(),
        ...(this.reasoningService ? { reasoningService: this.reasoningService } : {})
      });

      if (agentResult.status !== 'completed' || !agentResult.output) {
        throw new Error(agentResult.reason ?? 'Caio agent could not produce an execution plan');
      }

      managerOutput = agentResult.output;
      state.outputs.agent = managerOutput as unknown as Prisma.JsonValue;

      await this.executeStep({
        jobId,
        attempt,
        sequence: 1,
        stepKey: 'validate_input',
        inputSummary: {
          mode: state.input.mode,
          cloneType: state.input.cloneType,
          hasOpportunityHandoff: Boolean(state.input.opportunityHandoff)
        },
        actorUserId,
        managerRunId,
        missionId: state.missionId,
        teamCode: state.teamCode,
        specialistCode: managerOutput.stepAssignments.validate_input,
        specialistInput: state.input,
        run: async () =>
          ({
            valid: true,
            mode: state.input.mode,
            requiredSource:
              state.input.mode === 'external_reference_blueprint'
                ? 'sourceUrl'
                : state.input.mode === 'clone_internal_store'
                  ? 'sourceStoreId'
                  : 'optional',
            handoffConsumed: Boolean(state.input.opportunityHandoff)
          }) as unknown as Prisma.JsonValue
      });

      await this.executeStep({
        jobId,
        attempt,
        sequence: 2,
        stepKey: 'create_or_prepare_project',
        inputSummary: {
          projectName: state.input.projectName,
          market: state.input.market,
          language: state.input.language
        },
        actorUserId,
        managerRunId,
        missionId: state.missionId,
        teamCode: state.teamCode,
        specialistCode: managerOutput.stepAssignments.create_or_prepare_project,
        specialistInput: state.input,
        run: async () => {
          const projectRecord = await this.tools.createProjectRecord(state.input);

          const project = await this.jobService.createOrPrepareProject({
            jobId,
            requestedByUserId: state.input.requestedByUserId,
            projectName: projectRecord.name,
            projectDescription: projectRecord.description,
            market: projectRecord.market,
            language: projectRecord.language
          });

          state.projectId = project.id;

          return {
            projectId: project.id,
            projectSlug: project.slug,
            prepared: true,
            handoffSource: projectRecord.handoffSource
          } as unknown as Prisma.JsonValue;
        }
      });

      await this.executeStep({
        jobId,
        attempt,
        sequence: 3,
        stepKey: 'create_store_draft',
        inputSummary: {
          brandName: state.input.brandName,
          currency: state.input.currency
        },
        actorUserId,
        managerRunId,
        missionId: state.missionId,
        teamCode: state.teamCode,
        specialistCode: managerOutput.stepAssignments.create_store_draft,
        specialistInput: state.input,
        run: async () => {
          if (!state.projectId) {
            throw new Error('Project is required before creating store draft');
          }

          const storeDraft = await this.tools.createStoreDraft(state.input);
          const store = await this.jobService.createStoreDraft({
            jobId,
            projectId: state.projectId,
            requestedByUserId: state.input.requestedByUserId,
            storeName: storeDraft.name,
            brandName: storeDraft.brandName,
            market: storeDraft.market,
            language: storeDraft.language,
            currency: storeDraft.currency,
            domain: storeDraft.domain
          });

          state.storeId = store.id;
          await this.jobService.attachShopifyStoreContext({
            storeId: store.id,
            actorUserId,
            bootstrap: storeDraft
          });
          state.outputs.bootstrap = {
            shopifyContext: storeDraft.shopifyContext ?? null,
            pendingManualActions: storeDraft.pendingManualActions ?? []
          } as unknown as Prisma.JsonValue;

          return {
            storeId: store.id,
            storeSlug: store.slug,
            status: 'configuring',
            sourceReferenceUrl: storeDraft.sourceReferenceUrl,
            shopifyContext: storeDraft.shopifyContext ?? null,
            pendingManualActions: storeDraft.pendingManualActions ?? []
          } as unknown as Prisma.JsonValue;
        }
      });

      await this.executeStep({
        jobId,
        attempt,
        sequence: 4,
        stepKey: 'apply_operational_preset',
        inputSummary: {
          mode: state.input.mode,
          cloneType: state.input.cloneType
        },
        actorUserId,
        managerRunId,
        missionId: state.missionId,
        teamCode: state.teamCode,
        specialistCode: managerOutput.stepAssignments.apply_operational_preset,
        specialistInput: state.input,
        run: async () => {
          if (!state.storeId) {
            throw new Error('Store must exist before applying preset');
          }

          const presetOutput = await this.tools.applyOperationalPreset(state.input);
          const persisted = await this.jobService.applyOperationalPresetToStore({
            storeId: state.storeId,
            actorUserId,
            preset: presetOutput
          });

          state.preset = presetOutput;
          state.outputs.preset = {
            preset: presetOutput,
            persisted
          } as unknown as Prisma.JsonValue;

          return state.outputs.preset;
        }
      });

      await this.executeStep({
        jobId,
        attempt,
        sequence: 5,
        stepKey: 'prepare_products_import',
        inputSummary: {
          cloneType: state.input.cloneType,
          hasOpportunityHandoff: Boolean(state.input.opportunityHandoff)
        },
        actorUserId,
        managerRunId,
        missionId: state.missionId,
        teamCode: state.teamCode,
        specialistCode: managerOutput.stepAssignments.prepare_products_import,
        specialistInput: state.input,
        run: async () => {
          if (!state.storeId) {
            throw new Error('Store must exist before preparing products');
          }

          const productsOutput = await this.tools.prepareProductsImport(state.input);
          const persisted =
            productsOutput.products.length > 0
              ? await this.jobService.seedStoreProducts({
                  storeId: state.storeId,
                  actorUserId,
                  products: productsOutput.products
                })
              : {
                  created: 0,
                  updated: 0,
                  reused: 0,
                  failed: 0,
                  pendingManualActions: 0
                };

          state.products = productsOutput;
          state.outputs.products = {
            products: productsOutput,
            persisted
          } as unknown as Prisma.JsonValue;

          return state.outputs.products;
        }
      });

      await this.executeStep({
        jobId,
        attempt,
        sequence: 6,
        stepKey: 'generate_visual_blueprint',
        inputSummary: {
          mode: state.input.mode,
          sourceStoreId: state.input.sourceStoreId ?? null,
          sourceUrl: state.input.sourceUrl ?? null
        },
        actorUserId,
        managerRunId,
        missionId: state.missionId,
        teamCode: state.teamCode,
        specialistCode: managerOutput.stepAssignments.generate_visual_blueprint,
        specialistInput: state.input,
        run: async () => {
          if (!state.storeId) {
            throw new Error('Store must exist before generating visual blueprint');
          }

          const blueprintOutput = await this.tools.generateVisualBlueprint(state.input);
          await this.jobService.saveStoreVisualBlueprint({
            storeId: state.storeId,
            actorUserId,
            blueprint: blueprintOutput as unknown as Prisma.InputJsonValue
          });

          state.visualBlueprint = blueprintOutput;
          state.outputs.visualBlueprint = blueprintOutput as unknown as Prisma.JsonValue;
          return state.outputs.visualBlueprint;
        }
      });

      await this.executeStep({
        jobId,
        attempt,
        sequence: 7,
        stepKey: 'apply_visual_theme',
        inputSummary: {
          storeId: state.storeId ?? null,
          blueprintId: state.visualBlueprint?.blueprintId ?? null,
          targetSections: state.visualBlueprint?.targetSections ?? []
        },
        actorUserId,
        managerRunId,
        missionId: state.missionId,
        teamCode: state.teamCode,
        specialistCode: managerOutput.stepAssignments.apply_visual_theme,
        specialistInput: state.input,
        run: async () => {
          if (!state.storeId || !state.visualBlueprint) {
            throw new Error('Store and visual blueprint are required before theme application');
          }

          const visualApplicationOutput = await this.tools.applyVisualTheme(state.input, {
            visualBlueprint: state.visualBlueprint
          });

          state.visualApplication = visualApplicationOutput;
          state.visualBlueprint = {
            ...state.visualBlueprint,
            visualApplication: visualApplicationOutput
          } as GenerateVisualBlueprintOutput;
          await this.jobService.saveStoreVisualBlueprint({
            storeId: state.storeId,
            actorUserId,
            blueprint: state.visualBlueprint as unknown as Prisma.InputJsonValue
          });

          state.outputs.visualApplication = visualApplicationOutput as unknown as Prisma.JsonValue;
          state.outputs.visualBlueprint = state.visualBlueprint as unknown as Prisma.JsonValue;
          return state.outputs.visualApplication;
        }
      });

      await this.executeStep({
        jobId,
        attempt,
        sequence: 8,
        stepKey: 'finalize_ready_for_review',
        inputSummary: {
          projectId: state.projectId ?? null,
          storeId: state.storeId ?? null
        },
        actorUserId,
        managerRunId,
        missionId: state.missionId,
        teamCode: state.teamCode,
        specialistCode: managerOutput.stepAssignments.finalize_ready_for_review,
        specialistInput: state.input,
        run: async () => {
          if (!state.storeId) {
            throw new Error('Store must exist before finalization');
          }

          const reviewOutput = await this.tools.markReadyForReview(state.input, {
            ...(state.preset ? { preset: state.preset } : {}),
            ...(state.products ? { products: state.products } : {}),
            ...(state.visualBlueprint ? { visualBlueprint: state.visualBlueprint } : {}),
            ...(state.visualApplication ? { visualApplication: state.visualApplication } : {})
          });
          await this.jobService.storeQualityAssessment({
            storeId: state.storeId,
            actorUserId,
            qualityAssessment: reviewOutput as unknown as Prisma.InputJsonValue
          });
          await this.jobService.markStoreReadyForReview(state.storeId);

          await this.jobService.createPendingApproval({
            ...(state.missionId ? { missionId: state.missionId } : {}),
            jobId,
            ...(state.projectId ? { projectId: state.projectId } : {}),
            storeId: state.storeId,
            requestedByUserId: state.input.requestedByUserId,
            reason:
              reviewOutput.evaluation === 'correction_required'
                ? 'Store configurada com pontos pendentes e requer correcao validada por humano.'
                : reviewOutput.evaluation === 'visual_pending'
                  ? 'Store pronta em estrutura, mas ainda com pendencias visuais controladas para revisao humana.'
                : 'Store is ready for review and requires human approval.',
            gateKey: 'store_review',
            metadata: {
              qualityScore: reviewOutput.qualityScore,
              issues: reviewOutput.issues,
              evaluation: reviewOutput.evaluation,
              pendingManualActions: reviewOutput.pendingManualActions
            } as unknown as Prisma.InputJsonValue
          });

          state.review = reviewOutput;
          state.outputs.review = reviewOutput as unknown as Prisma.JsonValue;

          const finalResult = {
            finalState: 'waiting_review',
            gate: reviewOutput.evaluation,
            review: reviewOutput,
            artifacts: state.outputs
          } as unknown as Prisma.InputJsonValue;

          await this.jobService.markJobReadyForReview({
            jobId,
            actorUserId,
            result: finalResult
          });

          return finalResult as unknown as Prisma.JsonValue;
        }
      });

      if (state.missionId && state.review) {
        await this.jobService.updateMissionAssessment({
          missionId: state.missionId,
          confidenceScore: managerOutput.managerConfidenceScore,
          qualityScore: state.review.qualityScore,
          escalationRequired:
            managerOutput.qualityGate.escalationRequired || state.review.escalationRequired,
          humanReviewRequired:
            managerOutput.qualityGate.humanReviewRequired || state.review.humanReviewRequired,
          evaluation: {
            consumedOpportunityHandoff: managerOutput.executionHints.consumedOpportunityHandoff,
            opportunityConfidence: state.input.opportunityHandoff?.confidenceScore ?? null,
            opportunityScore: state.input.opportunityHandoff?.opportunityScore ?? null,
            qualityChecklist: state.review.checklist,
            issues: state.review.issues,
            evaluation: state.review.evaluation,
            pendingManualActions: state.review.pendingManualActions
          } as unknown as Prisma.InputJsonValue
        });
      }

      await this.jobService.completeAgentRun({
        agentRunId: managerRun.id,
        outputSnapshot: {
          managerPlan: managerOutput,
          review: state.review ?? null,
          artifacts: state.outputs
        } as unknown as Prisma.InputJsonValue,
        confidenceScore: managerOutput.managerConfidenceScore,
        ...(typeof state.review?.qualityScore === 'number'
          ? { qualityScore: state.review.qualityScore }
          : {}),
        escalationRequired:
          managerOutput.qualityGate.escalationRequired || Boolean(state.review?.escalationRequired),
        humanReviewRequired:
          managerOutput.qualityGate.humanReviewRequired || Boolean(state.review?.humanReviewRequired),
        evaluation: {
          consumedOpportunityHandoff: managerOutput.executionHints.consumedOpportunityHandoff,
          handoffSummary: state.input.opportunityHandoff?.handoffSummary ?? null,
          reviewTicket: state.review?.reviewTicket ?? null,
          finalGate: state.review?.evaluation ?? null,
          pendingManualActions: state.review?.pendingManualActions ?? []
        } as unknown as Prisma.InputJsonValue,
        actorUserId
      });

      if (state.input.opportunityHandoff && state.missionId) {
        await this.jobService.recordAudit({
          action: 'mission_handoff_consumed_by_creation',
          entityType: 'mission',
          entityId: state.missionId,
          missionId: state.missionId,
          jobId,
          actorUserId,
          metadata: {
            sourceMissionId: state.input.opportunityHandoff.sourceMissionId,
            primaryProduct: state.input.opportunityHandoff.primaryProduct,
            opportunityScore: state.input.opportunityHandoff.opportunityScore
          } as Prisma.InputJsonValue
        });
      }

      const toolAudit = await this.tools.createAuditLog({
        action: 'workflow_completed',
        metadata: {
          attempt,
          mode: state.input.mode,
          consumedOpportunityHandoff: Boolean(state.input.opportunityHandoff)
        }
      });

      await this.jobService.recordAudit({
        action: toolAudit.action,
        entityType: 'job',
        entityId: jobId,
        ...(state.missionId ? { missionId: state.missionId } : {}),
        jobId,
        ...(state.projectId ? { projectId: state.projectId } : {}),
        ...(state.storeId ? { storeId: state.storeId } : {}),
        actorUserId,
        metadata: toolAudit.metadata as unknown as Prisma.InputJsonValue
      });

      return {
        status: 'completed',
        jobId,
        attempt,
        finalStatus: 'waiting_review'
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
    const specialistAgent = this.creationSpecialists[config.specialistCode];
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
      ...(config.managerRunId ? { parentRunId: config.managerRunId } : {}),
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
      delegatedByAgentCode: 'caio',
      assignedToAgentCode: config.specialistCode,
      supervisedByAgentCode: 'caio',
      agentVersion: specialistAgent.version,
      actorUserId: config.actorUserId
    });

    try {
      const specialistResult = await specialistAgent.execute(config.specialistInput, {
        runId: generateId(),
        logger: this.logger.child({
          workflow: 'caio_store_workflow',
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
