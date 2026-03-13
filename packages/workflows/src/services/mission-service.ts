import type { AgentReasoningService } from '@gsgroup/ai';
import { JarvisAgent } from '@gsgroup/agents';
import { NoopLogger, generateId, type StructuredLogger } from '@gsgroup/core';
import {
  AgentRoleType,
  JobPriority,
  JobStatus,
  MissionStatus,
  MissionType,
  Prisma,
  UserRole,
  prisma as defaultPrisma,
  type AgentRun,
  type AuditLog,
  type MissionHandoff,
  type Mission,
  type PrismaClient,
  type Project,
  type Store
} from '@gsgroup/db';
import {
  createCaioJobRequestSchema,
  jarvisRoutingInputSchema,
  missionListFilterSchema,
  opportunityMiningRequestSchema,
  type CreateCaioJobRequest,
  type MissionListFilter,
  type OpportunityMiningRequest
} from '@gsgroup/schemas';
import { CAIO_QUEUE_NAME, RAFAEL_QUEUE_NAME } from '../queue';
import {
  dbAgentRunStatusToPublic,
  dbJobStatusToPublic,
  dbMissionStatusToPublic,
  publicMissionStatusToDb,
  type PublicAgentRunStatus,
  type PublicJobStatus,
  type PublicMissionStatus
} from '../status-mappers';
import { CAIO_WORKFLOW_KEY, RAFAEL_WORKFLOW_KEY } from '../constants';
import { AgentRegistryService } from './agent-registry-service';
import { TeamRegistryService } from './team-registry-service';

const toSafeEmailLocalPart = (value: string): string =>
  value.toLowerCase().replace(/[^a-z0-9._-]/g, '-');

const toDbMissionType = (
  value:
    | 'store_creation'
    | 'store_setup'
    | 'opportunity_mining'
    | 'ad_performance_analysis'
    | 'budget_optimization'
    | 'financial_review'
    | 'post_sales_review'
    | 'operation_support',
): MissionType => {
  switch (value) {
    case 'store_creation':
      return MissionType.STORE_CREATION;
    case 'store_setup':
      return MissionType.STORE_SETUP;
    case 'opportunity_mining':
      return MissionType.OPPORTUNITY_MINING;
    case 'ad_performance_analysis':
      return MissionType.AD_PERFORMANCE_ANALYSIS;
    case 'budget_optimization':
      return MissionType.BUDGET_OPTIMIZATION;
    case 'financial_review':
      return MissionType.FINANCIAL_REVIEW;
    case 'post_sales_review':
      return MissionType.POST_SALES_REVIEW;
    case 'operation_support':
      return MissionType.OPERATION_SUPPORT;
  }
};

const dbMissionTypeToPublic = (
  value: MissionType,
): 'store_creation' | 'store_setup' | 'opportunity_mining' | 'ad_performance_analysis' | 'budget_optimization' | 'financial_review' | 'post_sales_review' | 'operation_support' => {
  switch (value) {
    case MissionType.STORE_CREATION:
      return 'store_creation';
    case MissionType.STORE_SETUP:
      return 'store_setup';
    case MissionType.OPPORTUNITY_MINING:
      return 'opportunity_mining';
    case MissionType.AD_PERFORMANCE_ANALYSIS:
      return 'ad_performance_analysis';
    case MissionType.BUDGET_OPTIMIZATION:
      return 'budget_optimization';
    case MissionType.FINANCIAL_REVIEW:
      return 'financial_review';
    case MissionType.POST_SALES_REVIEW:
      return 'post_sales_review';
    case MissionType.OPERATION_SUPPORT:
      return 'operation_support';
  }
};

export interface MissionTeamReferenceView {
  code: string;
  displayName: string;
  department: 'executive' | 'creation' | 'opportunities' | 'paid_media' | 'finance' | 'post_sales';
  isOperational: boolean;
}

const inferMissionTeamCode = (mission: {
  teamCode: string | null;
  managerAgentCode: string;
  assignedAgentCode: string;
}): string => {
  if (mission.teamCode) {
    return mission.teamCode;
  }

  if (mission.managerAgentCode === 'caio' || mission.assignedAgentCode === 'enzo') {
    return 'creation';
  }

  if (mission.managerAgentCode === 'rafael') {
    return 'opportunities';
  }

  return 'executive_command';
};

const fallbackMissionTeamReference = (teamCode: string): MissionTeamReferenceView => {
  switch (teamCode) {
    case 'creation':
      return {
        code: 'creation',
        displayName: 'Time de criacao',
        department: 'creation',
        isOperational: true
      };
    case 'opportunities':
      return {
        code: 'opportunities',
        displayName: 'Time de oportunidades',
        department: 'opportunities',
        isOperational: true
      };
    case 'paid_media':
      return {
        code: 'paid_media',
        displayName: 'Time de trafego pago',
        department: 'paid_media',
        isOperational: false
      };
    case 'finance':
      return {
        code: 'finance',
        displayName: 'Time financeiro',
        department: 'finance',
        isOperational: false
      };
    case 'post_sales':
      return {
        code: 'post_sales',
        displayName: 'Time de pos-venda',
        department: 'post_sales',
        isOperational: false
      };
    default:
      return {
        code: 'executive_command',
        displayName: 'Camada executiva',
        department: 'executive',
        isOperational: true
      };
  }
};

export interface MissionAgentReferenceView {
  code: string;
  displayName: string;
  role: 'executive' | 'manager' | 'specialist';
}

export interface MissionJobReferenceView {
  id: string;
  status: PublicJobStatus;
  agent: string;
  mode: string;
  teamCode: string | null;
  assignedToAgentCode: string | null;
  delegatedByAgentCode: string | null;
  supervisedByAgentCode: string | null;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface MissionAgentRunView {
  id: string;
  parentRunId: string | null;
  agentName: string;
  agentRole: 'executive' | 'manager' | 'specialist' | null;
  teamCode: string | null;
  delegatedByAgentCode: string | null;
  assignedToAgentCode: string | null;
  supervisedByAgentCode: string | null;
  status: PublicAgentRunStatus;
  startedAt: string;
  finishedAt: string | null;
  errorMessage: string | null;
}

export interface MissionAuditLogView {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Prisma.JsonValue | null;
  createdAt: string;
}

export interface MissionHandoffView {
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

export interface MissionSummaryView {
  id: string;
  title: string;
  summary: string | null;
  type: ReturnType<typeof dbMissionTypeToPublic>;
  status: PublicMissionStatus;
  confidenceScore: number | null;
  qualityScore: number | null;
  escalationRequired: boolean;
  humanReviewRequired: boolean;
  team: MissionTeamReferenceView;
  executiveAgent: MissionAgentReferenceView;
  managerAgent: MissionAgentReferenceView;
  assignedAgent: MissionAgentReferenceView;
  project: {
    id: string;
    name: string;
    slug: string;
  } | null;
  store: {
    id: string;
    name: string;
    slug: string;
    status: string;
  } | null;
  jobsCount: number;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface MissionDetailView extends MissionSummaryView {
  context: Prisma.JsonValue;
  result: Prisma.JsonValue | null;
  errorMessage: string | null;
  evaluation: Prisma.JsonValue | null;
  jobs: MissionJobReferenceView[];
  agentRuns: MissionAgentRunView[];
  auditLogs: MissionAuditLogView[];
  outgoingHandoffs: MissionHandoffView[];
  incomingHandoffs: MissionHandoffView[];
}

export interface CreateMissionJobResult {
  missionId: string;
  missionStatus: PublicMissionStatus;
  jobId: string;
  jobStatus: PublicJobStatus;
}

interface MissionServiceDependencies {
  prismaClient?: PrismaClient;
  logger?: StructuredLogger;
  teamRegistryService?: TeamRegistryService;
  agentRegistryService?: AgentRegistryService;
  jarvisAgent?: JarvisAgent;
  reasoningService?: AgentReasoningService;
}

interface ManagedMissionJobInput {
  request: CreateCaioJobRequest | OpportunityMiningRequest;
  maxAttempts: number;
  routeInput: ReturnType<typeof jarvisRoutingInputSchema.parse>;
  title: string;
  summaryFallback: string;
  workflowKey: string;
  queueName: string;
  jobMode: string;
  jobAgentName: string;
  jobDelegation: {
    delegatedByAgentCode: string;
    assignedToAgentCode: string;
    supervisedByAgentCode: string;
  };
}

export class MissionService {
  private readonly prismaClient: PrismaClient;
  private readonly logger: StructuredLogger;
  private readonly teamRegistryService: TeamRegistryService;
  private readonly agentRegistryService: AgentRegistryService;
  private readonly jarvisAgent: JarvisAgent;
  private readonly reasoningService: AgentReasoningService | undefined;

  constructor(dependencies: MissionServiceDependencies = {}) {
    this.prismaClient = dependencies.prismaClient ?? defaultPrisma;
    this.logger = dependencies.logger ?? new NoopLogger();
    this.teamRegistryService = dependencies.teamRegistryService ?? new TeamRegistryService(this.prismaClient);
    this.agentRegistryService =
      dependencies.agentRegistryService ?? new AgentRegistryService(this.prismaClient, this.teamRegistryService);
    this.jarvisAgent = dependencies.jarvisAgent ?? new JarvisAgent();
    this.reasoningService = dependencies.reasoningService;
  }

  async createCaioMission(input: CreateCaioJobRequest, maxAttempts = 3): Promise<CreateMissionJobResult> {
    const parsedInput = createCaioJobRequestSchema.parse(input);

    return this.createManagedMissionJob({
      request: parsedInput,
      maxAttempts,
      routeInput: jarvisRoutingInputSchema.parse({
        command: `Criar loja para ${parsedInput.brandName} no modo ${parsedInput.mode}.`,
        requestedByUserId: parsedInput.requestedByUserId,
        missionTypeHint: 'store_creation',
        teamCodeHint: 'creation',
        preferredManager: 'caio',
        requiredCapabilities: ['store_creation', 'store_creation_planning'],
        context: {
          brandName: parsedInput.brandName,
          mode: parsedInput.mode,
          market: parsedInput.market,
          projectName: parsedInput.projectName
        }
      }),
      title: `${parsedInput.brandName} | criacao de loja`,
      summaryFallback: 'Missao do time de criacao aberta para bootstrap e revisao humana.',
      workflowKey: CAIO_WORKFLOW_KEY,
      queueName: CAIO_QUEUE_NAME,
      jobMode: parsedInput.mode,
      jobAgentName: 'enzo',
      jobDelegation: {
        delegatedByAgentCode: 'caio',
        assignedToAgentCode: 'enzo',
        supervisedByAgentCode: 'caio'
      }
    });
  }

  async createOpportunityMission(
    input: OpportunityMiningRequest,
    maxAttempts = 3,
  ): Promise<CreateMissionJobResult> {
    const parsedInput = opportunityMiningRequestSchema.parse(input);

    return this.createManagedMissionJob({
      request: parsedInput,
      maxAttempts,
      routeInput: jarvisRoutingInputSchema.parse({
        command: `Minerar oportunidade para ${parsedInput.storeUrl} no nicho ${parsedInput.niche}.`,
        requestedByUserId: parsedInput.requestedByUserId,
        missionTypeHint: 'opportunity_mining',
        teamCodeHint: 'opportunities',
        preferredManager: 'rafael',
        requiredCapabilities: ['opportunity_mining', 'traffic_estimation', 'product_scoring'],
        context: {
          storeUrl: parsedInput.storeUrl,
          niche: parsedInput.niche,
          market: parsedInput.market
        }
      }),
      title: `${parsedInput.niche} | opportunity mining`,
      summaryFallback: 'Missao do time de oportunidades aberta para mineracao e relatorio executivo.',
      workflowKey: RAFAEL_WORKFLOW_KEY,
      queueName: RAFAEL_QUEUE_NAME,
      jobMode: 'opportunity_mining',
      jobAgentName: 'rafael',
      jobDelegation: {
        delegatedByAgentCode: 'jarvis',
        assignedToAgentCode: 'rafael',
        supervisedByAgentCode: 'jarvis'
      }
    });
  }

  async listMissions(filter: MissionListFilter = {}): Promise<MissionSummaryView[]> {
    await Promise.all([this.teamRegistryService.syncDefinitions(), this.agentRegistryService.syncDefinitions()]);
    const parsedFilter = missionListFilterSchema.parse(filter);
    const where: Prisma.MissionWhereInput = {};

    if (parsedFilter.status) {
      where.status = publicMissionStatusToDb(parsedFilter.status);
    }

    if (parsedFilter.type) {
      where.type = toDbMissionType(parsedFilter.type);
    }

    if (parsedFilter.teamCode) {
      where.teamCode = parsedFilter.teamCode;
    }

    if (parsedFilter.manager) {
      where.managerAgentCode = parsedFilter.manager;
    }

    if (parsedFilter.assignedAgent) {
      where.assignedAgentCode = parsedFilter.assignedAgent;
    }

    const missions = await this.prismaClient.mission.findMany({
      where,
      orderBy: {
        createdAt: 'desc'
      },
      take: 50,
      include: {
        team: true,
        executiveAgent: true,
        managerAgent: true,
        assignedAgent: true,
        project: true,
        store: true,
        _count: {
          select: {
            jobs: true
          }
        }
      }
    });

    return missions.map((mission) => this.toMissionSummary(mission));
  }

  async getMissionsStatusCount(
    filter: Pick<MissionListFilter, 'teamCode'> = {},
  ): Promise<Record<PublicMissionStatus, number>> {
    const grouped = await this.prismaClient.mission.groupBy({
      by: ['status'],
      ...(filter.teamCode
        ? {
            where: {
              teamCode: filter.teamCode
            }
          }
        : {}),
      _count: {
        _all: true
      }
    });

    const summary: Record<PublicMissionStatus, number> = {
      queued: 0,
      running: 0,
      waiting_review: 0,
      completed: 0,
      failed: 0,
      cancelled: 0
    };

    for (const item of grouped) {
      summary[dbMissionStatusToPublic(item.status)] = item._count._all;
    }

    return summary;
  }

  async getMissionDetail(missionId: string): Promise<MissionDetailView | null> {
    await Promise.all([this.teamRegistryService.syncDefinitions(), this.agentRegistryService.syncDefinitions()]);
    const mission = await this.prismaClient.mission.findUnique({
      where: {
        id: missionId
      },
      include: {
        team: true,
        executiveAgent: true,
        managerAgent: true,
        assignedAgent: true,
        project: true,
        store: true,
        jobs: {
          orderBy: {
            createdAt: 'asc'
          }
        },
        agentRuns: {
          orderBy: {
            startedAt: 'asc'
          }
        },
        auditLogs: {
          orderBy: {
            createdAt: 'asc'
          }
        },
        outgoingHandoffs: {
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
          }
        },
        incomingHandoffs: {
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
          }
        },
        _count: {
          select: {
            jobs: true
          }
        }
      }
    });

    if (!mission) {
      return null;
    }

    return this.toMissionDetail(mission);
  }

  private async createManagedMissionJob(input: ManagedMissionJobInput): Promise<CreateMissionJobResult> {
    await Promise.all([this.teamRegistryService.syncDefinitions(), this.agentRegistryService.syncDefinitions()]);
    await this.ensureUser(input.request.requestedByUserId);

    const jarvisResult = await this.jarvisAgent.execute(input.routeInput, {
      runId: generateId(),
      logger: this.logger.child({ component: 'jarvis_routing' }),
      now: new Date(),
      ...(this.reasoningService ? { reasoningService: this.reasoningService } : {})
    });

    if (jarvisResult.status !== 'completed' || !jarvisResult.output) {
      throw new Error(jarvisResult.reason ?? 'Jarvis could not route the mission.');
    }

    const routingOutput = jarvisResult.output;

    const created = await this.prismaClient.$transaction(async (tx) => {
      const mission = await tx.mission.create({
        data: {
          type: toDbMissionType(routingOutput.missionType),
          teamCode: routingOutput.teamCode,
          status: MissionStatus.QUEUED,
          title: input.title,
          summary: routingOutput.summary || input.summaryFallback,
          requestedById: input.request.requestedByUserId,
          executiveAgentCode: routingOutput.executiveAgentCode,
          managerAgentCode: routingOutput.managerAgentCode,
          assignedAgentCode: routingOutput.assignedAgentCode,
          context: input.request as unknown as Prisma.InputJsonValue
        }
      });

      const job = await tx.job.create({
        data: {
          missionId: mission.id,
          teamCode: routingOutput.teamCode,
          mode: input.jobMode,
          workflowKey: input.workflowKey,
          queueName: input.queueName,
          status: JobStatus.QUEUED,
          priority: JobPriority.NORMAL,
          payload: input.request as unknown as Prisma.InputJsonValue,
          maxAttempts: input.maxAttempts,
          agentName: input.jobAgentName,
          requestedByUserId: input.request.requestedByUserId,
          delegatedByAgentCode: input.jobDelegation.delegatedByAgentCode,
          assignedToAgentCode: input.jobDelegation.assignedToAgentCode,
          supervisedByAgentCode: input.jobDelegation.supervisedByAgentCode
        }
      });

      await tx.agentRun.create({
        data: {
          missionId: mission.id,
          teamCode: routingOutput.teamCode,
          attempt: 1,
          agentName: this.jarvisAgent.name,
          agentRole: AgentRoleType.EXECUTIVE,
          delegatedByAgentCode: null,
          assignedToAgentCode: 'jarvis',
          supervisedByAgentCode: null,
          agentVersion: this.jarvisAgent.version,
          mode: routingOutput.missionType,
          status: 'COMPLETED',
          inputSnapshot: input.routeInput as unknown as Prisma.InputJsonValue,
          outputSnapshot: {
            routing: routingOutput,
            metadata: jarvisResult.metadata ?? null
          } as unknown as Prisma.InputJsonValue,
          ...(jarvisResult.metadata ? { evaluation: jarvisResult.metadata as Prisma.InputJsonValue } : {}),
          finishedAt: new Date()
        }
      });

      await tx.auditLog.createMany({
        data: [
          {
            action: 'mission_created',
            actorType: 'user',
            actorUserId: input.request.requestedByUserId,
            entityType: 'mission',
            entityId: mission.id,
            missionId: mission.id,
            metadata: {
              missionType: routingOutput.missionType,
              teamCode: routingOutput.teamCode,
              managerAgentCode: routingOutput.managerAgentCode
            }
          },
          {
            action: 'mission_routed',
            actorType: 'agent',
            entityType: 'mission',
            entityId: mission.id,
            missionId: mission.id,
            metadata: {
              teamCode: routingOutput.teamCode,
              executiveAgentCode: routingOutput.executiveAgentCode,
              managerAgentCode: routingOutput.managerAgentCode,
              assignedAgentCode: routingOutput.assignedAgentCode
            }
          },
          {
            action: 'job_created',
            actorType: 'user',
            actorUserId: input.request.requestedByUserId,
            entityType: 'job',
            entityId: job.id,
            missionId: mission.id,
            jobId: job.id,
            metadata: {
              mode: input.jobMode,
              teamCode: routingOutput.teamCode,
              queueName: input.queueName,
              delegatedByAgentCode: input.jobDelegation.delegatedByAgentCode,
              assignedToAgentCode: input.jobDelegation.assignedToAgentCode
            }
          }
        ]
      });

      return { mission, job };
    });

    this.logger.info('Mission and job created', {
      missionId: created.mission.id,
      jobId: created.job.id,
      teamCode: routingOutput.teamCode,
      managerAgentCode: routingOutput.managerAgentCode,
      workflowKey: input.workflowKey
    });

    return {
      missionId: created.mission.id,
      missionStatus: dbMissionStatusToPublic(created.mission.status),
      jobId: created.job.id,
      jobStatus: dbJobStatusToPublic(created.job.status)
    };
  }

  private async ensureUser(userId: string): Promise<void> {
    await this.prismaClient.user.upsert({
      where: {
        id: userId
      },
      update: {},
      create: {
        id: userId,
        email: `${toSafeEmailLocalPart(userId)}@internal.local`,
        name: userId,
        role: UserRole.OPERATOR
      }
    });
  }

  private toMissionAgentReference(agent: {
    code: string;
    displayName: string;
    role: AgentRoleType;
  }): MissionAgentReferenceView {
    return {
      code: agent.code,
      displayName: agent.displayName,
      role:
        agent.role === AgentRoleType.EXECUTIVE
          ? 'executive'
          : agent.role === AgentRoleType.MANAGER
            ? 'manager'
            : 'specialist'
    };
  }

  private toMissionTeamReference(team: {
    code: string;
    displayName: string;
    department: 'EXECUTIVE' | 'CREATION' | 'OPPORTUNITIES' | 'PAID_MEDIA' | 'FINANCE' | 'POST_SALES';
    isOperational: boolean;
  }): MissionTeamReferenceView {
    return {
      code: team.code,
      displayName: team.displayName,
      department:
        team.department === 'EXECUTIVE'
          ? 'executive'
          : team.department === 'CREATION'
            ? 'creation'
            : team.department === 'OPPORTUNITIES'
              ? 'opportunities'
              : team.department === 'PAID_MEDIA'
                ? 'paid_media'
                : team.department === 'FINANCE'
                  ? 'finance'
                  : 'post_sales',
      isOperational: team.isOperational
    };
  }

  private toMissionSummary(
    mission: Mission & {
      team: { code: string; displayName: string; department: 'EXECUTIVE' | 'CREATION' | 'OPPORTUNITIES' | 'PAID_MEDIA' | 'FINANCE' | 'POST_SALES'; isOperational: boolean } | null;
      executiveAgent: { code: string; displayName: string; role: AgentRoleType };
      managerAgent: { code: string; displayName: string; role: AgentRoleType };
      assignedAgent: { code: string; displayName: string; role: AgentRoleType };
      project: Project | null;
      store: Store | null;
      _count: { jobs: number };
    },
  ): MissionSummaryView {
    return {
      id: mission.id,
      title: mission.title,
      summary: mission.summary,
      type: dbMissionTypeToPublic(mission.type),
      status: dbMissionStatusToPublic(mission.status),
      confidenceScore: mission.confidenceScore,
      qualityScore: mission.qualityScore,
      escalationRequired: mission.escalationRequired,
      humanReviewRequired: mission.humanReviewRequired,
      team: mission.team
        ? this.toMissionTeamReference(mission.team)
        : fallbackMissionTeamReference(inferMissionTeamCode(mission)),
      executiveAgent: this.toMissionAgentReference(mission.executiveAgent),
      managerAgent: this.toMissionAgentReference(mission.managerAgent),
      assignedAgent: this.toMissionAgentReference(mission.assignedAgent),
      project: mission.project
        ? {
            id: mission.project.id,
            name: mission.project.name,
            slug: mission.project.slug
          }
        : null,
      store: mission.store
        ? {
            id: mission.store.id,
            name: mission.store.name,
            slug: mission.store.slug,
            status: mission.store.status
          }
        : null,
      jobsCount: mission._count.jobs,
      createdAt: mission.createdAt.toISOString(),
      updatedAt: mission.updatedAt.toISOString(),
      startedAt: mission.startedAt ? mission.startedAt.toISOString() : null,
      finishedAt: mission.finishedAt ? mission.finishedAt.toISOString() : null
    };
  }

  private toMissionDetail(
    mission: Mission & {
      team: { code: string; displayName: string; department: 'EXECUTIVE' | 'CREATION' | 'OPPORTUNITIES' | 'PAID_MEDIA' | 'FINANCE' | 'POST_SALES'; isOperational: boolean } | null;
      executiveAgent: { code: string; displayName: string; role: AgentRoleType };
      managerAgent: { code: string; displayName: string; role: AgentRoleType };
      assignedAgent: { code: string; displayName: string; role: AgentRoleType };
      project: Project | null;
      store: Store | null;
      jobs: Array<{
        id: string;
        status: JobStatus;
        agentName: string;
        mode: string;
        teamCode: string | null;
        assignedToAgentCode: string | null;
        delegatedByAgentCode: string | null;
        supervisedByAgentCode: string | null;
        createdAt: Date;
        updatedAt: Date;
        startedAt: Date | null;
        finishedAt: Date | null;
      }>;
      agentRuns: AgentRun[];
      auditLogs: AuditLog[];
      outgoingHandoffs: Array<
        MissionHandoff & {
          sourceMission: { title: string } | null;
          targetMission: { title: string } | null;
        }
      >;
      incomingHandoffs: Array<
        MissionHandoff & {
          sourceMission: { title: string } | null;
          targetMission: { title: string } | null;
        }
      >;
      _count: { jobs: number };
    },
  ): MissionDetailView {
    return {
      ...this.toMissionSummary(mission),
      context: mission.context,
      result: mission.result,
      errorMessage: mission.errorMessage,
      evaluation: mission.evaluation,
      jobs: mission.jobs.map((job) => ({
        id: job.id,
        status: dbJobStatusToPublic(job.status),
        agent: job.agentName,
        mode: job.mode,
        teamCode: job.teamCode,
        assignedToAgentCode: job.assignedToAgentCode,
        delegatedByAgentCode: job.delegatedByAgentCode,
        supervisedByAgentCode: job.supervisedByAgentCode,
        createdAt: job.createdAt.toISOString(),
        updatedAt: job.updatedAt.toISOString(),
        startedAt: job.startedAt ? job.startedAt.toISOString() : null,
        finishedAt: job.finishedAt ? job.finishedAt.toISOString() : null
      })),
      agentRuns: mission.agentRuns.map((run) => ({
        id: run.id,
        parentRunId: run.parentRunId,
        agentName: run.agentName,
        agentRole:
          run.agentRole === AgentRoleType.EXECUTIVE
            ? 'executive'
            : run.agentRole === AgentRoleType.MANAGER
              ? 'manager'
              : run.agentRole === AgentRoleType.SPECIALIST
                ? 'specialist'
                : null,
        teamCode: run.teamCode,
        delegatedByAgentCode: run.delegatedByAgentCode,
        assignedToAgentCode: run.assignedToAgentCode,
        supervisedByAgentCode: run.supervisedByAgentCode,
        status: dbAgentRunStatusToPublic(run.status),
        startedAt: run.startedAt.toISOString(),
        finishedAt: run.finishedAt ? run.finishedAt.toISOString() : null,
        errorMessage: run.errorMessage
      })),
      auditLogs: mission.auditLogs.map((log) => ({
        id: log.id,
        action: log.action,
        entityType: log.entityType,
        entityId: log.entityId,
        metadata: log.metadata,
        createdAt: log.createdAt.toISOString()
      })),
      outgoingHandoffs: mission.outgoingHandoffs.map((handoff) => this.toMissionHandoff(handoff)),
      incomingHandoffs: mission.incomingHandoffs.map((handoff) => this.toMissionHandoff(handoff))
    };
  }

  private toMissionHandoff(
    handoff: MissionHandoff & {
      sourceMission: { title: string } | null;
      targetMission: { title: string } | null;
    },
  ): MissionHandoffView {
    return {
      id: handoff.id,
      status:
        handoff.status === 'READY'
          ? 'ready'
          : handoff.status === 'APPROVAL_REQUIRED'
            ? 'approval_required'
            : handoff.status === 'AUTO_ROUTED'
              ? 'auto_routed'
              : handoff.status === 'CONSUMED'
                ? 'consumed'
                : handoff.status === 'REJECTED'
                  ? 'rejected'
                  : 'blocked',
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
