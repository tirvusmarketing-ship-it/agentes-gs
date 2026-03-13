import type { AgentReasoningService } from '@gsgroup/ai';
import { JarvisAgent } from '@gsgroup/agents';
import { NoopLogger, generateId, type StructuredLogger } from '@gsgroup/core';
import {
  ApprovalStatus,
  MissionHandoffStatus,
  MissionStatus,
  Prisma,
  prisma as defaultPrisma,
  type MissionHandoff,
  type PrismaClient
} from '@gsgroup/db';
import type { Queue } from 'bullmq';
import {
  enqueueCaioJob,
} from '../queue';
import type {
  CaioQueuePayload,
  CreateCaioJobRequest,
  HandoffListFilter,
  JarvisHandoffDecisionOutput,
  LaunchCreationFromHandoffRequest,
  OpportunityCreationHandoff,
  OpportunityExecutiveReport
} from '@gsgroup/schemas';
import {
  createCaioJobRequestSchema,
  handoffListFilterSchema,
  launchCreationFromHandoffSchema,
  opportunityCreationHandoffSchema
} from '@gsgroup/schemas';
import type { PublicJobStatus, PublicMissionStatus } from '../status-mappers';
import { dbJobStatusToPublic, dbMissionStatusToPublic } from '../status-mappers';
import { CaioJobService } from './caio-job-service';
import { MissionService } from './mission-service';

const handoffStatusToDb = (
  status: 'ready' | 'approval_required' | 'auto_routed' | 'consumed' | 'rejected' | 'blocked',
): MissionHandoffStatus => {
  switch (status) {
    case 'ready':
      return MissionHandoffStatus.READY;
    case 'approval_required':
      return MissionHandoffStatus.APPROVAL_REQUIRED;
    case 'auto_routed':
      return MissionHandoffStatus.AUTO_ROUTED;
    case 'consumed':
      return MissionHandoffStatus.CONSUMED;
    case 'rejected':
      return MissionHandoffStatus.REJECTED;
    case 'blocked':
      return MissionHandoffStatus.BLOCKED;
  }
};

const dbHandoffStatusToPublic = (
  status: MissionHandoffStatus,
): 'ready' | 'approval_required' | 'auto_routed' | 'consumed' | 'rejected' | 'blocked' => {
  switch (status) {
    case MissionHandoffStatus.READY:
      return 'ready';
    case MissionHandoffStatus.APPROVAL_REQUIRED:
      return 'approval_required';
    case MissionHandoffStatus.AUTO_ROUTED:
      return 'auto_routed';
    case MissionHandoffStatus.CONSUMED:
      return 'consumed';
    case MissionHandoffStatus.REJECTED:
      return 'rejected';
    case MissionHandoffStatus.BLOCKED:
      return 'blocked';
  }
};

const normalizeBrandName = (storeUrl: string): string => {
  const hostname = new URL(storeUrl).hostname.replace(/^www\./, '');
  const root = hostname.replace(/\.myshopify\.com$/i, '').split('.')[0] ?? hostname;
  return root
    .split(/[-_]/g)
    .filter(Boolean)
    .map((token) => token.charAt(0).toUpperCase() + token.slice(1))
    .join(' ');
};

const resolveLocaleFromMarket = (
  market: string,
): { language: string; currency: string } => {
  const normalized = market.toLowerCase();

  if (['br', 'brazil', 'brasil'].some((term) => normalized.includes(term))) {
    return {
      language: 'pt-BR',
      currency: 'BRL'
    };
  }

  if (['uk', 'united kingdom', 'reino unido'].some((term) => normalized.includes(term))) {
    return {
      language: 'en',
      currency: 'GBP'
    };
  }

  if (
    ['europe', 'eu', 'germany', 'france', 'italy', 'spain'].some((term) =>
      normalized.includes(term),
    )
  ) {
    return {
      language: 'en',
      currency: 'EUR'
    };
  }

  return {
    language: 'en',
    currency: 'USD'
  };
};

const buildCaioRequestFromHandoff = (
  handoff: OpportunityCreationHandoff,
  requestedByUserId: string,
): CreateCaioJobRequest => {
  const brandName = normalizeBrandName(handoff.storeUrl) || handoff.primaryProduct;
  const locale = resolveLocaleFromMarket(handoff.market);

  return createCaioJobRequestSchema.parse({
    requestedByUserId,
    mode: handoff.suggestedMode,
    cloneType: handoff.suggestedCloneType,
    projectName: `${brandName} | pipeline de criacao`,
    brandName,
    market: handoff.market,
    language: locale.language,
    currency: locale.currency,
    sourceUrl: handoff.storeUrl,
    notes: [
      `Resumo executivo: ${handoff.executiveSummary}`,
      `Handoff Rafael -> Caio: ${handoff.handoffSummary}`,
      `Opportunity score: ${handoff.opportunityScore}/100 | Confianca: ${handoff.confidenceScore}/100 | Coverage: ${handoff.evidenceCoverage}/100.`,
      `Forcas: ${handoff.strengths.join(' | ')}`,
      `Riscos: ${handoff.risks.join(' | ')}`
    ].join(' '),
    opportunityHandoff: handoff
  });
};

export interface MissionHandoffSummaryView {
  id: string;
  status: 'ready' | 'approval_required' | 'auto_routed' | 'consumed' | 'rejected' | 'blocked';
  handoffType: string;
  sourceMissionId: string;
  sourceJobId: string | null;
  targetMissionId: string | null;
  sourceTeamCode: string;
  targetTeamCode: string;
  createdByAgentCode: string;
  targetManagerAgentCode: string | null;
  confidenceScore: number | null;
  qualityScore: number | null;
  opportunityScore: number | null;
  escalationRequired: boolean;
  humanReviewRequired: boolean;
  summary: string | null;
  approvalReason: string | null;
  rejectionReason: string | null;
  payload: Prisma.JsonValue;
  sourceMissionTitle: string | null;
  targetMissionTitle: string | null;
  createdAt: string;
  updatedAt: string;
  consumedAt: string | null;
}

export interface PipelineSummaryView {
  checkedAt: string;
  opportunities: {
    completed: number;
    running: number;
  };
  creation: {
    running: number;
    waitingReview: number;
  };
  handoffs: {
    total: number;
    autoRouted: number;
    manualConsumed: number;
    approvalRequired: number;
    blocked: number;
    convertedToCreation: number;
  };
  approvals: {
    pending: number;
  };
  bottlenecks: string[];
}

export interface LaunchCreationFromHandoffResult {
  handoffId: string;
  handoffStatus: MissionHandoffSummaryView['status'];
  missionId: string;
  missionStatus: PublicMissionStatus;
  jobId: string;
  jobStatus: PublicJobStatus;
}

export interface ProcessOpportunityHandoffInput {
  sourceMissionId: string;
  sourceJobId: string;
  requestedByUserId: string;
  report: OpportunityExecutiveReport;
  handoffCandidate: OpportunityCreationHandoff;
}

export interface ProcessOpportunityHandoffResult {
  handoff: MissionHandoffSummaryView;
  jarvisDecision: JarvisHandoffDecisionOutput;
  creationLaunch: LaunchCreationFromHandoffResult | null;
}

interface PipelineServiceDependencies {
  prismaClient?: PrismaClient;
  logger?: StructuredLogger;
  jarvisAgent?: JarvisAgent;
  missionService?: MissionService;
  jobService?: CaioJobService;
  caioQueue: Queue<CaioQueuePayload>;
  maxAttempts?: number;
  retryBackoffMs?: number;
  reasoningService?: AgentReasoningService;
}

export class PipelineService {
  private readonly prismaClient: PrismaClient;
  private readonly logger: StructuredLogger;
  private readonly jarvisAgent: JarvisAgent;
  private readonly missionService: MissionService;
  private readonly jobService: CaioJobService;
  private readonly caioQueue: Queue<CaioQueuePayload>;
  private readonly maxAttempts: number;
  private readonly retryBackoffMs: number;
  private readonly reasoningService: AgentReasoningService | undefined;

  constructor(dependencies: PipelineServiceDependencies) {
    this.prismaClient = dependencies.prismaClient ?? defaultPrisma;
    this.logger = dependencies.logger ?? new NoopLogger();
    this.jarvisAgent = dependencies.jarvisAgent ?? new JarvisAgent();
    this.reasoningService = dependencies.reasoningService;
    this.jobService = dependencies.jobService ?? new CaioJobService(this.prismaClient);
    this.missionService =
      dependencies.missionService ??
      new MissionService({
        prismaClient: this.prismaClient,
        logger: this.logger,
        ...(this.reasoningService ? { reasoningService: this.reasoningService } : {})
      });
    this.caioQueue = dependencies.caioQueue;
    this.maxAttempts = dependencies.maxAttempts ?? 3;
    this.retryBackoffMs = dependencies.retryBackoffMs ?? 2000;
  }

  async processOpportunityHandoff(
    input: ProcessOpportunityHandoffInput,
  ): Promise<ProcessOpportunityHandoffResult> {
    const handoffPayload = opportunityCreationHandoffSchema.parse({
      ...input.handoffCandidate,
      sourceMissionId: input.sourceMissionId,
      sourceJobId: input.sourceJobId,
      createdByAgentCode: 'jarvis'
    });

    const jarvisDecisionResult = await this.jarvisAgent.evaluateHandoff(
      {
        requestedByUserId: input.requestedByUserId,
        sourceMissionId: input.sourceMissionId,
        sourceJobId: input.sourceJobId,
        handoff: handoffPayload
      },
      {
        runId: generateId(),
        logger: this.logger.child({ component: 'jarvis_handoff' }),
        now: new Date(),
        ...(this.reasoningService ? { reasoningService: this.reasoningService } : {})
      },
    );

    if (jarvisDecisionResult.status !== 'completed' || !jarvisDecisionResult.output) {
      throw new Error(
        jarvisDecisionResult.reason ?? 'Jarvis nao conseguiu avaliar o handoff de oportunidade.',
      );
    }

    const jarvisDecision = jarvisDecisionResult.output;
    const createdHandoff = await this.prismaClient.missionHandoff.create({
      data: {
        sourceMissionId: input.sourceMissionId,
        sourceJobId: input.sourceJobId,
        sourceTeamCode: 'opportunities',
        targetTeamCode: 'creation',
        status: handoffStatusToDb(jarvisDecision.status),
        handoffType: 'opportunity_to_creation',
        createdByAgentCode: 'jarvis',
        targetManagerAgentCode: jarvisDecision.targetManagerAgentCode,
        confidenceScore: handoffPayload.confidenceScore,
        qualityScore: handoffPayload.evidenceCoverage,
        opportunityScore: handoffPayload.opportunityScore,
        escalationRequired: handoffPayload.escalationRequired,
        humanReviewRequired: jarvisDecision.humanReviewRequired,
        summary: handoffPayload.handoffSummary,
        approvalReason: jarvisDecision.status === 'approval_required' ? jarvisDecision.rationale : null,
        rejectionReason: jarvisDecision.status === 'blocked' ? jarvisDecision.rationale : null,
        payload: handoffPayload as unknown as Prisma.InputJsonValue
      }
    });

    await this.jobService.recordAudit({
      action: 'mission_handoff_created',
      entityType: 'handoff',
      entityId: createdHandoff.id,
      missionId: input.sourceMissionId,
      jobId: input.sourceJobId,
      actorUserId: input.requestedByUserId,
      metadata: {
        sourceTeamCode: 'opportunities',
        targetTeamCode: 'creation',
        status: dbHandoffStatusToPublic(createdHandoff.status),
        opportunityScore: handoffPayload.opportunityScore,
        confidenceScore: handoffPayload.confidenceScore,
        evidenceCoverage: handoffPayload.evidenceCoverage,
        recommendation: handoffPayload.recommendation,
        ai: (jarvisDecisionResult.metadata ?? null) as Prisma.InputJsonValue,
      } as Prisma.InputJsonValue,
    });

    let creationLaunch: LaunchCreationFromHandoffResult | null = null;

    if (jarvisDecision.shouldCreateApprovalGate) {
      await this.jobService.createPendingApproval({
        missionId: input.sourceMissionId,
        handoffId: createdHandoff.id,
        jobId: input.sourceJobId,
        requestedByUserId: input.requestedByUserId,
        gateKey: 'opportunity_to_creation',
        reason: 'Oportunidade promissora aguardando aprovacao antes de abrir missao de criacao.',
        metadata: {
          rationale: jarvisDecision.rationale,
          confidenceScore: jarvisDecision.confidenceScore,
          evidenceCoverage: handoffPayload.evidenceCoverage,
          recommendation: handoffPayload.recommendation,
          risks: handoffPayload.risks
        } as Prisma.InputJsonValue
      });

      await this.jobService.recordAudit({
        action: 'mission_handoff_approval_requested',
        entityType: 'handoff',
        entityId: createdHandoff.id,
        missionId: input.sourceMissionId,
        jobId: input.sourceJobId,
        actorUserId: input.requestedByUserId,
        metadata: {
          gateKey: 'opportunity_to_creation',
          rationale: jarvisDecision.rationale
        }
      });
    }

    if (jarvisDecision.shouldOpenCreationMission) {
      creationLaunch = await this.launchCreationFromStoredHandoff(
        createdHandoff.id,
        {
          requestedByUserId: input.requestedByUserId,
          note: 'Criacao aberta automaticamente por JARVIS a partir de handoff aprovado.'
        },
        true,
      );
    }

    await this.jobService.updateMissionAssessment({
      missionId: input.sourceMissionId,
      confidenceScore: input.report.confidenceScore,
      qualityScore: input.report.evidenceCoverage,
      escalationRequired: input.report.escalationRequired,
      humanReviewRequired: input.report.humanReviewRequired,
      evaluation: {
        opportunityScore: input.report.opportunityScore,
        recommendation: input.report.recommendation,
        evidenceCoverage: input.report.evidenceCoverage,
        missingSignals: input.report.missingSignals,
        nextAction: input.report.nextAction,
        handoffStatus: creationLaunch?.handoffStatus ?? dbHandoffStatusToPublic(createdHandoff.status),
        strengths: input.report.strengths,
        risks: input.report.risks
      } as Prisma.InputJsonValue
    });

    return {
      handoff: await this.getHandoffByIdOrThrow(createdHandoff.id),
      jarvisDecision,
      creationLaunch
    };
  }

  async listHandoffs(filter: HandoffListFilter = {}): Promise<MissionHandoffSummaryView[]> {
    const parsed = handoffListFilterSchema.parse(filter);
    const handoffs = await this.prismaClient.missionHandoff.findMany({
      where: {
        ...(parsed.status ? { status: handoffStatusToDb(parsed.status) } : {}),
        ...(parsed.sourceTeamCode ? { sourceTeamCode: parsed.sourceTeamCode } : {}),
        ...(parsed.targetTeamCode ? { targetTeamCode: parsed.targetTeamCode } : {})
      },
      include: {
        sourceMission: {
          select: {
            title: true
          }
        },
        targetMission: {
          select: {
            title: true
          }
        }
      },
      orderBy: {
        createdAt: 'desc'
      },
      take: 50
    });

    return handoffs.map((handoff) => this.toHandoffView(handoff));
  }

  async getHandoffById(handoffId: string): Promise<MissionHandoffSummaryView | null> {
    const handoff = await this.prismaClient.missionHandoff.findUnique({
      where: { id: handoffId },
      include: {
        sourceMission: {
          select: {
            title: true
          }
        },
        targetMission: {
          select: {
            title: true
          }
        }
      }
    });

    return handoff ? this.toHandoffView(handoff) : null;
  }

  async launchCreationFromHandoff(
    handoffId: string,
    request: LaunchCreationFromHandoffRequest,
  ): Promise<LaunchCreationFromHandoffResult> {
    const parsed = launchCreationFromHandoffSchema.parse(request);
    return this.launchCreationFromStoredHandoff(handoffId, parsed, false);
  }

  async getPipelineSummary(): Promise<PipelineSummaryView> {
    const [
      handoffGroups,
      opportunityCompleted,
      opportunityRunning,
      creationRunning,
      creationWaitingReview,
      pendingApprovals
    ] = await Promise.all([
      this.prismaClient.missionHandoff.groupBy({
        by: ['status'],
        where: {
          sourceTeamCode: 'opportunities',
          targetTeamCode: 'creation'
        },
        _count: {
          _all: true
        }
      }),
      this.prismaClient.mission.count({
        where: {
          teamCode: 'opportunities',
          status: MissionStatus.COMPLETED
        }
      }),
      this.prismaClient.mission.count({
        where: {
          teamCode: 'opportunities',
          status: MissionStatus.RUNNING
        }
      }),
      this.prismaClient.mission.count({
        where: {
          teamCode: 'creation',
          status: MissionStatus.RUNNING
        }
      }),
      this.prismaClient.mission.count({
        where: {
          teamCode: 'creation',
          status: MissionStatus.WAITING_REVIEW
        }
      }),
      this.prismaClient.approval.count({
        where: {
          handoff: {
            sourceTeamCode: 'opportunities',
            targetTeamCode: 'creation'
          },
          status: ApprovalStatus.PENDING
        }
      })
    ]);

    const getCount = (status: MissionHandoffStatus): number =>
      handoffGroups.find((group) => group.status === status)?._count._all ?? 0;

    const autoRouted = getCount(MissionHandoffStatus.AUTO_ROUTED);
    const manualConsumed = getCount(MissionHandoffStatus.CONSUMED);
    const approvalRequired = getCount(MissionHandoffStatus.APPROVAL_REQUIRED);
    const blocked = getCount(MissionHandoffStatus.BLOCKED) + getCount(MissionHandoffStatus.REJECTED);

    const bottlenecks: string[] = [];

    if (approvalRequired > 0) {
      bottlenecks.push(`${approvalRequired} handoff(s) aguardando gate humano.`);
    }

    if (creationWaitingReview > 0) {
      bottlenecks.push(`${creationWaitingReview} missao(oes) de criacao aguardando revisao humana.`);
    }

    if (blocked > 0) {
      bottlenecks.push(`${blocked} oportunidade(s) bloqueada(s) antes do handoff para criacao.`);
    }

    return {
      checkedAt: new Date().toISOString(),
      opportunities: {
        completed: opportunityCompleted,
        running: opportunityRunning
      },
      creation: {
        running: creationRunning,
        waitingReview: creationWaitingReview
      },
      handoffs: {
        total: handoffGroups.reduce((accumulator, group) => accumulator + group._count._all, 0),
        autoRouted,
        manualConsumed,
        approvalRequired,
        blocked,
        convertedToCreation: autoRouted + manualConsumed
      },
      approvals: {
        pending: pendingApprovals
      },
      bottlenecks
    };
  }

  private async launchCreationFromStoredHandoff(
    handoffId: string,
    request: LaunchCreationFromHandoffRequest,
    autoLaunch: boolean,
  ): Promise<LaunchCreationFromHandoffResult> {
    const parsedRequest = launchCreationFromHandoffSchema.parse(request);
    const handoffRecord = await this.prismaClient.missionHandoff.findUnique({
      where: { id: handoffId }
    });

    if (!handoffRecord) {
      throw new Error(`Handoff ${handoffId} nao encontrado.`);
    }

    if (
      handoffRecord.targetMissionId &&
      (handoffRecord.status === MissionHandoffStatus.AUTO_ROUTED ||
        handoffRecord.status === MissionHandoffStatus.CONSUMED)
    ) {
      const targetMission = await this.prismaClient.mission.findUnique({
        where: { id: handoffRecord.targetMissionId },
        include: {
          jobs: {
            orderBy: {
              createdAt: 'asc'
            },
            take: 1
          }
        }
      });

      if (!targetMission || targetMission.jobs.length === 0) {
        throw new Error('Handoff ja aponta para missao de criacao, mas o job nao foi encontrado.');
      }

      const existingJob = targetMission.jobs[0];

      if (!existingJob) {
        throw new Error('Handoff ja aponta para missao de criacao, mas o job nao foi encontrado.');
      }

      return {
        handoffId,
        handoffStatus: dbHandoffStatusToPublic(handoffRecord.status),
        missionId: targetMission.id,
        missionStatus: dbMissionStatusToPublic(targetMission.status),
        jobId: existingJob.id,
        jobStatus: dbJobStatusToPublic(existingJob.status)
      };
    }

    if (
      handoffRecord.status === MissionHandoffStatus.BLOCKED ||
      handoffRecord.status === MissionHandoffStatus.REJECTED
    ) {
      throw new Error('Este handoff esta bloqueado para abertura de criacao.');
    }

    const handoffPayload = opportunityCreationHandoffSchema.parse(handoffRecord.payload);
    const creationRequest = buildCaioRequestFromHandoff(handoffPayload, parsedRequest.requestedByUserId);
    const createdMission = await this.missionService.createCaioMission(
      creationRequest,
      this.maxAttempts,
    );

    const queueJobId = await enqueueCaioJob(
      this.caioQueue,
      { jobId: createdMission.jobId },
      {
        attempts: this.maxAttempts,
        removeOnComplete: 1000,
        removeOnFail: 2000,
        backoff: {
          type: 'exponential',
          delay: this.retryBackoffMs
        }
      },
    );

    await this.jobService.markJobQueued(createdMission.jobId, queueJobId);

    if (parsedRequest.approvedByUserId) {
      await this.prismaClient.approval.updateMany({
        where: {
          handoffId,
          status: ApprovalStatus.PENDING
        },
        data: {
          approvedById: parsedRequest.approvedByUserId,
          status: ApprovalStatus.APPROVED,
          decisionNote: parsedRequest.note ?? (autoLaunch ? 'Aprovacao automatica por JARVIS.' : 'Aprovacao manual registrada.'),
          decidedAt: new Date()
        }
      });
    }

    const updatedHandoff = await this.prismaClient.missionHandoff.update({
      where: { id: handoffId },
      data: {
        targetMissionId: createdMission.missionId,
        status: autoLaunch ? MissionHandoffStatus.AUTO_ROUTED : MissionHandoffStatus.CONSUMED,
        approvalReason: parsedRequest.note ?? (autoLaunch ? 'Criacao aberta automaticamente por JARVIS.' : 'Criacao aberta manualmente a partir do handoff.'),
        consumedAt: new Date()
      }
    });

    await this.jobService.recordAudit({
      action: autoLaunch ? 'mission_handoff_auto_routed' : 'mission_handoff_consumed',
      entityType: 'handoff',
      entityId: handoffId,
      missionId: handoffRecord.sourceMissionId,
      ...(handoffRecord.sourceJobId ? { jobId: handoffRecord.sourceJobId } : {}),
      actorUserId: parsedRequest.requestedByUserId,
      metadata: {
        targetMissionId: createdMission.missionId,
        createdJobId: createdMission.jobId,
        queueJobId
      }
    });

    return {
      handoffId,
      handoffStatus: dbHandoffStatusToPublic(updatedHandoff.status),
      missionId: createdMission.missionId,
      missionStatus: createdMission.missionStatus,
      jobId: createdMission.jobId,
      jobStatus: 'queued'
    };
  }

  private async getHandoffByIdOrThrow(handoffId: string): Promise<MissionHandoffSummaryView> {
    const handoff = await this.getHandoffById(handoffId);

    if (!handoff) {
      throw new Error(`Handoff ${handoffId} nao encontrado.`);
    }

    return handoff;
  }

  private toHandoffView(
    handoff: MissionHandoff & {
      sourceMission?: { title: string } | null;
      targetMission?: { title: string } | null;
    },
  ): MissionHandoffSummaryView {
    return {
      id: handoff.id,
      status: dbHandoffStatusToPublic(handoff.status),
      handoffType: handoff.handoffType,
      sourceMissionId: handoff.sourceMissionId,
      sourceJobId: handoff.sourceJobId,
      targetMissionId: handoff.targetMissionId,
      sourceTeamCode: handoff.sourceTeamCode,
      targetTeamCode: handoff.targetTeamCode,
      createdByAgentCode: handoff.createdByAgentCode,
      targetManagerAgentCode: handoff.targetManagerAgentCode,
      confidenceScore: handoff.confidenceScore,
      qualityScore: handoff.qualityScore,
      opportunityScore: handoff.opportunityScore,
      escalationRequired: handoff.escalationRequired,
      humanReviewRequired: handoff.humanReviewRequired,
      summary: handoff.summary,
      approvalReason: handoff.approvalReason,
      rejectionReason: handoff.rejectionReason,
      payload: handoff.payload,
      sourceMissionTitle: handoff.sourceMission?.title ?? null,
      targetMissionTitle: handoff.targetMission?.title ?? null,
      createdAt: handoff.createdAt.toISOString(),
      updatedAt: handoff.updatedAt.toISOString(),
      consumedAt: handoff.consumedAt ? handoff.consumedAt.toISOString() : null
    };
  }
}
