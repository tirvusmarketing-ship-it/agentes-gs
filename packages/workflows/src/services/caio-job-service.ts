import {
  AgentRoleType,
  ContentSource,
  IntegrationProvider,
  IntegrationStatus,
  JobPriority,
  JobStatus,
  MissionStatus,
  PageStatus,
  PageType,
  Prisma,
  ProductSource,
  ProductStatus,
  StoreStatus,
  UserRole,
  type AgentRun,
  type AuditLog,
  type Job,
  type JobStep,
  type Mission,
  type PrismaClient,
  type Project,
  type Store
} from '@gsgroup/db';
import { prisma as defaultPrisma } from '@gsgroup/db';
import {
  createCaioJobRequestSchema,
  jobListFilterSchema,
  type CreateCaioJobRequest,
  type JobListFilter
} from '@gsgroup/schemas';
import {
  dbAgentRunStatusToPublic,
  dbJobStatusToPublic,
  dbStepStatusToPublic,
  publicJobStatusToDb,
  type PublicAgentRunStatus,
  type PublicJobStatus,
  type PublicStepStatus
} from '../status-mappers';
import { CAIO_QUEUE_NAME } from '../queue';
import { CAIO_WORKFLOW_KEY } from '../constants';

const toSlug = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');

const toSafeEmailLocalPart = (value: string): string =>
  value.toLowerCase().replace(/[^a-z0-9._-]/g, '-');

const toDbAgentRole = (
  role: 'executive' | 'manager' | 'specialist' | undefined,
): AgentRoleType | undefined => {
  if (!role) {
    return undefined;
  }

  switch (role) {
    case 'executive':
      return AgentRoleType.EXECUTIVE;
    case 'manager':
      return AgentRoleType.MANAGER;
    case 'specialist':
      return AgentRoleType.SPECIALIST;
  }
};

const dbAgentRoleToPublic = (
  role: AgentRoleType | null,
): 'executive' | 'manager' | 'specialist' | null => {
  if (!role) {
    return null;
  }

  switch (role) {
    case AgentRoleType.EXECUTIVE:
      return 'executive';
    case AgentRoleType.MANAGER:
      return 'manager';
    case AgentRoleType.SPECIALIST:
      return 'specialist';
  }
};

export interface JobStepView {
  id: string;
  stepKey: string;
  stepName: string;
  sequence: number;
  attempt: number;
  status: PublicStepStatus;
  input: Prisma.JsonValue | null;
  output: Prisma.JsonValue | null;
  errorMessage: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}

export interface AgentRunView {
  id: string;
  parentRunId: string | null;
  missionId: string | null;
  attempt: number;
  agentName: string;
  agentRole: 'executive' | 'manager' | 'specialist' | null;
  delegatedByAgentCode: string | null;
  assignedToAgentCode: string | null;
  supervisedByAgentCode: string | null;
  agentVersion: string;
  mode: string;
  status: PublicAgentRunStatus;
  confidenceScore: number | null;
  qualityScore: number | null;
  escalationRequired: boolean;
  humanReviewRequired: boolean;
  evaluation: Prisma.JsonValue | null;
  inputSnapshot: Prisma.JsonValue;
  outputSnapshot: Prisma.JsonValue | null;
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface AuditLogView {
  id: string;
  action: string;
  actorType: string;
  actorUserId: string | null;
  entityType: string;
  entityId: string;
  metadata: Prisma.JsonValue | null;
  createdAt: string;
}

export interface MissionReferenceView {
  id: string;
  title: string;
  type: string;
  status: string;
  teamCode: string;
  executiveAgentCode: string;
  managerAgentCode: string;
  assignedAgentCode: string;
}

const inferMissionReferenceTeamCode = (mission: {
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

export interface JobSummaryView {
  id: string;
  status: PublicJobStatus;
  agent: string;
  mode: string;
  attempts: {
    current: number;
    max: number;
  };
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
  mission: MissionReferenceView | null;
  delegation: {
    delegatedByAgentCode: string | null;
    assignedToAgentCode: string | null;
    supervisedByAgentCode: string | null;
  };
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface JobDetailView extends JobSummaryView {
  payload: Prisma.JsonValue;
  result: Prisma.JsonValue | null;
  errorMessage: string | null;
  steps: JobStepView[];
  agentRuns: AgentRunView[];
  auditLogs: AuditLogView[];
}

export interface StartWorkflowResult {
  shouldRun: boolean;
  attempt: number;
  job: Job;
  input: Prisma.JsonValue;
}

export interface StartStepInput {
  jobId: string;
  stepKey: string;
  stepName: string;
  sequence: number;
  attempt: number;
  input: Prisma.JsonValue | null;
  actorUserId?: string;
}

export interface CompleteStepInput {
  stepId: string;
  jobId: string;
  stepKey: string;
  output: Prisma.JsonValue | null;
  actorUserId?: string;
}

export interface FailStepInput {
  stepId: string;
  jobId: string;
  stepKey: string;
  errorMessage: string;
  actorUserId?: string;
}

export interface StartAgentRunInput {
  parentRunId?: string;
  missionId?: string;
  teamCode?: string;
  jobId: string;
  projectId?: string;
  storeId?: string;
  attempt: number;
  mode: string;
  inputSnapshot: Prisma.InputJsonValue;
  agentName: string;
  agentRole?: 'executive' | 'manager' | 'specialist';
  delegatedByAgentCode?: string;
  assignedToAgentCode?: string;
  supervisedByAgentCode?: string;
  agentVersion: string;
  confidenceScore?: number;
  qualityScore?: number;
  escalationRequired?: boolean;
  humanReviewRequired?: boolean;
  evaluation?: Prisma.InputJsonValue;
  actorUserId?: string;
}

export interface CompleteAgentRunInput {
  agentRunId: string;
  outputSnapshot: Prisma.InputJsonValue;
  confidenceScore?: number;
  qualityScore?: number;
  escalationRequired?: boolean;
  humanReviewRequired?: boolean;
  evaluation?: Prisma.InputJsonValue;
  actorUserId?: string;
}

export interface FailAgentRunInput {
  agentRunId: string;
  errorMessage: string;
}

interface CreateAuditInput {
  action: string;
  entityType: string;
  entityId: string;
  actorUserId?: string;
  missionId?: string;
  jobId?: string;
  projectId?: string;
  storeId?: string;
  metadata?: Prisma.InputJsonValue;
}

export interface CreateJobInput {
  input: CreateCaioJobRequest;
  maxAttempts?: number;
  missionContext?: {
    missionId: string;
    teamCode?: string;
    delegatedByAgentCode?: string;
    assignedToAgentCode?: string;
    supervisedByAgentCode?: string;
  };
}

export class CaioJobService {
  constructor(private readonly prismaClient: PrismaClient = defaultPrisma) {}

  async createJob(command: CreateJobInput): Promise<JobSummaryView> {
    const input = createCaioJobRequestSchema.parse(command.input);
    await this.ensureUser(input.requestedByUserId);

    const createdJob = await this.prismaClient.job.create({
      data: {
        ...(command.missionContext ? { missionId: command.missionContext.missionId } : {}),
        ...(command.missionContext?.teamCode ? { teamCode: command.missionContext.teamCode } : {}),
        mode: input.mode,
        workflowKey: CAIO_WORKFLOW_KEY,
        queueName: CAIO_QUEUE_NAME,
        status: JobStatus.QUEUED,
        priority: JobPriority.NORMAL,
        payload: input as Prisma.InputJsonValue,
        maxAttempts: command.maxAttempts ?? 3,
        agentName: 'caio',
        ...(command.missionContext?.delegatedByAgentCode
          ? { delegatedByAgentCode: command.missionContext.delegatedByAgentCode }
          : {}),
        ...(command.missionContext?.assignedToAgentCode
          ? { assignedToAgentCode: command.missionContext.assignedToAgentCode }
          : {}),
        ...(command.missionContext?.supervisedByAgentCode
          ? { supervisedByAgentCode: command.missionContext.supervisedByAgentCode }
          : {}),
        requestedByUserId: input.requestedByUserId
      },
      include: {
        mission: true,
        project: true,
        store: true
      }
    });

    await this.createAudit({
      action: 'job_created',
      entityType: 'job',
      entityId: createdJob.id,
      ...(createdJob.missionId ? { missionId: createdJob.missionId } : {}),
      jobId: createdJob.id,
      actorUserId: input.requestedByUserId,
      metadata: {
        mode: input.mode,
        queueName: CAIO_QUEUE_NAME
      }
    });

    return this.toJobSummary(createdJob);
  }

  async markJobQueued(jobId: string, queueJobId: string): Promise<void> {
    const job = await this.prismaClient.job.update({
      where: { id: jobId },
      data: {
        status: JobStatus.QUEUED,
        queueJobId,
        queuedAt: new Date()
      }
    });

    if (job.missionId) {
      await this.prismaClient.mission.update({
        where: {
          id: job.missionId
        },
        data: {
          status: MissionStatus.QUEUED
        }
      });
    }

    await this.createAudit({
      action: 'job_queued',
      entityType: 'job',
      entityId: job.id,
      ...(job.missionId ? { missionId: job.missionId } : {}),
      jobId: job.id,
      ...(job.requestedByUserId ? { actorUserId: job.requestedByUserId } : {}),
      metadata: {
        queueJobId
      }
    });
  }

  async listJobs(filter: JobListFilter = {}): Promise<JobSummaryView[]> {
    const parsedFilter = jobListFilterSchema.parse(filter);
    const where: Prisma.JobWhereInput = {};

    if (parsedFilter.status) {
      where.status = publicJobStatusToDb(parsedFilter.status);
    }

    if (parsedFilter.agent) {
      where.agentName = parsedFilter.agent;
    }

    if (parsedFilter.mode) {
      where.mode = parsedFilter.mode;
    }

    if (parsedFilter.teamCode) {
      where.teamCode = parsedFilter.teamCode;
    }

    const jobs = await this.prismaClient.job.findMany({
      where,
      orderBy: {
        createdAt: 'desc'
      },
      take: 50,
      include: {
        mission: true,
        project: true,
        store: true
      }
    });

    return jobs.map((job) => this.toJobSummary(job));
  }

  async getJobsStatusCount(filter: Pick<JobListFilter, 'teamCode'> = {}): Promise<Record<PublicJobStatus, number>> {
    const grouped = await this.prismaClient.job.groupBy({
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

    const summary: Record<PublicJobStatus, number> = {
      queued: 0,
      running: 0,
      waiting_review: 0,
      completed: 0,
      failed: 0,
      cancelled: 0
    };

    for (const item of grouped) {
      summary[dbJobStatusToPublic(item.status)] = item._count._all;
    }

    return summary;
  }

  async getJobDetail(jobId: string): Promise<JobDetailView | null> {
    const job = await this.prismaClient.job.findUnique({
      where: { id: jobId },
      include: {
        mission: true,
        project: true,
        store: true,
        steps: {
          orderBy: [{ attempt: 'asc' }, { sequence: 'asc' }]
        },
        agentRuns: {
          orderBy: [{ attempt: 'asc' }, { startedAt: 'asc' }]
        },
        auditLogs: {
          orderBy: {
            createdAt: 'asc'
          }
        }
      }
    });

    if (!job) {
      return null;
    }

    return this.toJobDetail(job);
  }

  async getProjectById(projectId: string): Promise<Project | null> {
    return this.prismaClient.project.findUnique({
      where: { id: projectId }
    });
  }

  async getStoreById(storeId: string): Promise<Store | null> {
    return this.prismaClient.store.findUnique({
      where: { id: storeId }
    });
  }

  async startWorkflow<TPayload extends Prisma.JsonValue = Prisma.JsonValue>(
    jobId: string,
    parsePayload?: (payload: Prisma.JsonValue) => TPayload,
  ): Promise<StartWorkflowResult & { input: TPayload }> {
    const now = new Date();

    return this.prismaClient.$transaction(async (tx) => {
      const currentJob = await tx.job.findUnique({
        where: { id: jobId }
      });

      if (!currentJob) {
        throw new Error(`Job ${jobId} not found`);
      }

      const payload = parsePayload
        ? parsePayload(currentJob.payload as Prisma.JsonValue)
        : (currentJob.payload as TPayload);
      const actorUserId = this.resolveRequestedByUserId(payload);

      if (
        currentJob.status === JobStatus.WAITING_REVIEW ||
        currentJob.status === JobStatus.COMPLETED ||
        currentJob.status === JobStatus.CANCELLED
      ) {
        return {
          shouldRun: false,
          attempt: currentJob.attemptCount,
          job: currentJob,
          input: payload
        };
      }

      const updatedJob = await tx.job.update({
        where: { id: currentJob.id },
        data: {
          status: JobStatus.RUNNING,
          attemptCount: {
            increment: 1
          },
          startedAt: currentJob.startedAt ?? now,
          errorMessage: null
        }
      });

      await tx.auditLog.create({
        data: {
          action: 'workflow_started',
          actorType: 'agent',
          ...(actorUserId ? { actorUserId } : {}),
          entityType: 'job',
          entityId: updatedJob.id,
          ...(updatedJob.missionId ? { missionId: updatedJob.missionId } : {}),
          jobId: updatedJob.id,
          projectId: updatedJob.projectId,
          storeId: updatedJob.storeId,
          metadata: {
            attempt: updatedJob.attemptCount
          }
        }
      });

      if (updatedJob.missionId) {
        await tx.mission.update({
          where: {
            id: updatedJob.missionId
          },
          data: {
            status: MissionStatus.RUNNING,
            startedAt: now,
            errorMessage: null
          }
        });
      }

      return {
        shouldRun: true,
        attempt: updatedJob.attemptCount,
        job: updatedJob,
        input: payload
      };
    });
  }

  async startStep(input: StartStepInput): Promise<JobStep> {
    const step = await this.prismaClient.jobStep.upsert({
      where: {
        jobId_stepKey_attempt: {
          jobId: input.jobId,
          stepKey: input.stepKey,
          attempt: input.attempt
        }
      },
      update: {
        status: 'RUNNING',
        sequence: input.sequence,
        input: input.input ?? Prisma.JsonNull,
        output: Prisma.JsonNull,
        errorMessage: null,
        startedAt: new Date(),
        finishedAt: null
      },
      create: {
        jobId: input.jobId,
        stepKey: input.stepKey,
        stepName: input.stepName,
        sequence: input.sequence,
        attempt: input.attempt,
        status: 'RUNNING',
        input: input.input ?? Prisma.JsonNull,
        startedAt: new Date()
      }
    });

    await this.createAudit({
      action: 'step_started',
      entityType: 'job_step',
      entityId: step.id,
      jobId: input.jobId,
      ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
      metadata: {
        stepKey: input.stepKey,
        attempt: input.attempt
      }
    });

    return step;
  }

  async completeStep(input: CompleteStepInput): Promise<JobStep> {
    const step = await this.prismaClient.jobStep.update({
      where: { id: input.stepId },
      data: {
        status: 'COMPLETED',
        output: input.output ?? Prisma.JsonNull,
        finishedAt: new Date()
      }
    });

    await this.createAudit({
      action: 'step_completed',
      entityType: 'job_step',
      entityId: step.id,
      jobId: input.jobId,
      ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
      metadata: {
        stepKey: input.stepKey,
        attempt: step.attempt
      }
    });

    return step;
  }

  async failStep(input: FailStepInput): Promise<JobStep> {
    const step = await this.prismaClient.jobStep.update({
      where: { id: input.stepId },
      data: {
        status: 'FAILED',
        errorMessage: input.errorMessage,
        finishedAt: new Date()
      }
    });

    await this.createAudit({
      action: 'step_failed',
      entityType: 'job_step',
      entityId: step.id,
      jobId: input.jobId,
      ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
      metadata: {
        stepKey: input.stepKey,
        attempt: step.attempt,
        errorMessage: input.errorMessage
      }
    });

    return step;
  }

  async startAgentRun(input: StartAgentRunInput): Promise<AgentRun> {
    const agentRole = toDbAgentRole(input.agentRole) ?? null;
    const run = await this.prismaClient.agentRun.create({
      data: {
        ...(input.parentRunId ? { parentRunId: input.parentRunId } : {}),
        ...(input.missionId ? { missionId: input.missionId } : {}),
        ...(input.teamCode ? { teamCode: input.teamCode } : {}),
        jobId: input.jobId,
        ...(input.projectId ? { projectId: input.projectId } : {}),
        ...(input.storeId ? { storeId: input.storeId } : {}),
        attempt: input.attempt,
        agentName: input.agentName,
        agentRole,
        ...(input.delegatedByAgentCode ? { delegatedByAgentCode: input.delegatedByAgentCode } : {}),
        ...(input.assignedToAgentCode ? { assignedToAgentCode: input.assignedToAgentCode } : {}),
        ...(input.supervisedByAgentCode
          ? { supervisedByAgentCode: input.supervisedByAgentCode }
          : {}),
        agentVersion: input.agentVersion,
        mode: input.mode,
        status: 'STARTED',
        ...(typeof input.confidenceScore === 'number' ? { confidenceScore: input.confidenceScore } : {}),
        ...(typeof input.qualityScore === 'number' ? { qualityScore: input.qualityScore } : {}),
        ...(typeof input.escalationRequired === 'boolean'
          ? { escalationRequired: input.escalationRequired }
          : {}),
        ...(typeof input.humanReviewRequired === 'boolean'
          ? { humanReviewRequired: input.humanReviewRequired }
          : {}),
        ...(input.evaluation ? { evaluation: input.evaluation } : {}),
        inputSnapshot: input.inputSnapshot
      }
    });

    await this.createAudit({
      action: 'agent_run_started',
      entityType: 'agent_run',
      entityId: run.id,
      ...(input.missionId ? { missionId: input.missionId } : {}),
      jobId: input.jobId,
      ...(input.projectId ? { projectId: input.projectId } : {}),
      ...(input.storeId ? { storeId: input.storeId } : {}),
      ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
      metadata: {
        attempt: input.attempt,
        agentName: input.agentName,
        assignedToAgentCode: input.assignedToAgentCode ?? null,
        delegatedByAgentCode: input.delegatedByAgentCode ?? null
      }
    });

    return run;
  }

  async completeAgentRun(input: CompleteAgentRunInput): Promise<AgentRun> {
    const run = await this.prismaClient.agentRun.update({
      where: {
        id: input.agentRunId
      },
      data: {
        status: 'COMPLETED',
        outputSnapshot: input.outputSnapshot,
        ...(typeof input.confidenceScore === 'number' ? { confidenceScore: input.confidenceScore } : {}),
        ...(typeof input.qualityScore === 'number' ? { qualityScore: input.qualityScore } : {}),
        ...(typeof input.escalationRequired === 'boolean'
          ? { escalationRequired: input.escalationRequired }
          : {}),
        ...(typeof input.humanReviewRequired === 'boolean'
          ? { humanReviewRequired: input.humanReviewRequired }
          : {}),
        ...(input.evaluation ? { evaluation: input.evaluation } : {}),
        finishedAt: new Date()
      }
    });

    await this.createAudit({
      action: 'agent_run_completed',
      entityType: 'agent_run',
      entityId: run.id,
      ...(run.missionId ? { missionId: run.missionId } : {}),
      ...(run.jobId ? { jobId: run.jobId } : {}),
      ...(run.projectId ? { projectId: run.projectId } : {}),
      ...(run.storeId ? { storeId: run.storeId } : {}),
      ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
      metadata: {
        attempt: run.attempt
      }
    });

    return run;
  }

  async failAgentRun(input: FailAgentRunInput): Promise<AgentRun> {
    const run = await this.prismaClient.agentRun.update({
      where: {
        id: input.agentRunId
      },
      data: {
        status: 'FAILED',
        errorMessage: input.errorMessage,
        finishedAt: new Date()
      }
    });

    await this.createAudit({
      action: 'agent_run_failed',
      entityType: 'agent_run',
      entityId: run.id,
      ...(run.missionId ? { missionId: run.missionId } : {}),
      ...(run.jobId ? { jobId: run.jobId } : {}),
      ...(run.projectId ? { projectId: run.projectId } : {}),
      ...(run.storeId ? { storeId: run.storeId } : {}),
      metadata: {
        attempt: run.attempt,
        errorMessage: input.errorMessage
      }
    });

    return run;
  }

  async createOrPrepareProject(options: {
    jobId: string;
    requestedByUserId: string;
    projectName: string;
    projectDescription: string;
    market: string;
    language: string;
  }): Promise<Project> {
    await this.ensureUser(options.requestedByUserId);
    const slug = toSlug(options.projectName);

    const project = await this.prismaClient.project.upsert({
      where: { slug },
      update: {
        market: options.market,
        language: options.language
      },
      create: {
        name: options.projectName,
        slug,
        description: options.projectDescription,
        ownerId: options.requestedByUserId,
        market: options.market,
        language: options.language
      }
    });

    const updatedJob = await this.prismaClient.job.update({
      where: { id: options.jobId },
      data: {
        projectId: project.id
      },
      select: {
        missionId: true
      }
    });

    if (updatedJob.missionId) {
      await this.prismaClient.mission.update({
        where: {
          id: updatedJob.missionId
        },
        data: {
          projectId: project.id
        }
      });
    }

    return project;
  }

  async createStoreDraft(options: {
    jobId: string;
    projectId: string;
    requestedByUserId: string;
    storeName: string;
    brandName: string;
    market: string;
    language: string;
    currency: string;
    domain: string;
  }): Promise<Store> {
    const slug = toSlug(options.storeName);
    const store = await this.prismaClient.store.upsert({
      where: {
        projectId_slug: {
          projectId: options.projectId,
          slug
        }
      },
      update: {
        name: options.storeName,
        brandName: options.brandName,
        market: options.market,
        language: options.language,
        currency: options.currency,
        domain: options.domain
      },
      create: {
        projectId: options.projectId,
        createdById: options.requestedByUserId,
        name: options.storeName,
        brandName: options.brandName,
        market: options.market,
        language: options.language,
        currency: options.currency,
        slug,
        domain: options.domain,
        status: StoreStatus.DRAFT
      }
    });

    const updatedJob = await this.prismaClient.job.update({
      where: { id: options.jobId },
      data: {
        storeId: store.id
      },
      select: {
        missionId: true
      }
    });

    if (updatedJob.missionId) {
      await this.prismaClient.mission.update({
        where: {
          id: updatedJob.missionId
        },
        data: {
          projectId: options.projectId,
          storeId: store.id
        }
      });
    }

    return store;
  }

  async attachShopifyStoreContext(input: {
    storeId: string;
    actorUserId?: string;
    bootstrap: {
      domain: string;
      shopifyContext?: {
        storeId: string;
        configuredShop: string;
        shopName: string;
        myshopifyDomain: string;
        apiVersion: string;
      };
      pendingManualActions?: Array<{
        area: string;
        key: string;
        reason: string;
        blocking: boolean;
      }>;
    };
  }): Promise<void> {
    const store = await this.prismaClient.store.update({
      where: { id: input.storeId },
      data: {
        domain: input.bootstrap.shopifyContext?.myshopifyDomain ?? input.bootstrap.domain,
        externalStoreId: input.bootstrap.shopifyContext?.storeId ?? null,
        status: StoreStatus.CONFIGURING
      },
      select: {
        id: true,
        projectId: true
      }
    });

    if (input.bootstrap.shopifyContext) {
      const existingIntegration = await this.prismaClient.integration.findFirst({
        where: {
          storeId: input.storeId,
          provider: IntegrationProvider.SHOPIFY
        },
        select: {
          id: true
        }
      });

      if (existingIntegration) {
        await this.prismaClient.integration.update({
          where: {
            id: existingIntegration.id
          },
          data: {
            status: IntegrationStatus.CONNECTED,
            config: {
              credentialStoreId: input.bootstrap.shopifyContext.storeId,
              configuredShop: input.bootstrap.shopifyContext.configuredShop,
              shopName: input.bootstrap.shopifyContext.shopName,
              myshopifyDomain: input.bootstrap.shopifyContext.myshopifyDomain,
              apiVersion: input.bootstrap.shopifyContext.apiVersion
            } as Prisma.InputJsonValue,
            lastSyncAt: new Date()
          }
        });
      } else {
        await this.prismaClient.integration.create({
          data: {
            ...(store.projectId ? { projectId: store.projectId } : {}),
            storeId: input.storeId,
            provider: IntegrationProvider.SHOPIFY,
            status: IntegrationStatus.CONNECTED,
            config: {
              credentialStoreId: input.bootstrap.shopifyContext.storeId,
              configuredShop: input.bootstrap.shopifyContext.configuredShop,
              shopName: input.bootstrap.shopifyContext.shopName,
              myshopifyDomain: input.bootstrap.shopifyContext.myshopifyDomain,
              apiVersion: input.bootstrap.shopifyContext.apiVersion
            } as Prisma.InputJsonValue,
            lastSyncAt: new Date()
          }
        });
      }
    }

    await this.createAudit({
      action: 'store_shopify_bootstrap_prepared',
      entityType: 'store',
      entityId: store.id,
      storeId: store.id,
      ...(store.projectId ? { projectId: store.projectId } : {}),
      ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
      metadata: {
        externalStoreId: input.bootstrap.shopifyContext?.storeId ?? null,
        configuredShop: input.bootstrap.shopifyContext?.configuredShop ?? input.bootstrap.domain,
        pendingManualActions: input.bootstrap.pendingManualActions ?? []
      } as Prisma.InputJsonValue
    });
  }

  async markStoreReadyForReview(storeId: string): Promise<Store> {
    return this.prismaClient.store.update({
      where: { id: storeId },
      data: {
        status: StoreStatus.READY_FOR_REVIEW
      }
    });
  }

  async applyOperationalPresetToStore(input: {
    storeId: string;
    actorUserId?: string;
    preset: {
      presetKey: string;
      locale: {
        market: string;
        language: string;
        currency: string;
      };
      pages: Array<{
        slug: string;
        title: string;
        pageType: 'content' | 'legal' | 'home';
        content: Record<string, unknown>;
        handle?: string;
        action?: 'created' | 'updated' | 'reused' | 'failed' | 'pending_manual_action';
        externalPageId?: string | null;
        isPublished?: boolean;
        errorMessage?: string | null;
      }>;
      menus: Array<{
        name: string;
        location: string;
        handle?: string;
        items: Array<{
          label: string;
          slug: string;
          type?: 'HTTP' | 'PAGE';
          url?: string | null;
          resourceId?: string | null;
        }>;
        action?: 'created' | 'updated' | 'reused' | 'failed' | 'pending_manual_action';
        externalMenuId?: string | null;
        errorMessage?: string | null;
      }>;
      warnings: string[];
      pendingManualActions?: Array<{
        area: string;
        key: string;
        reason: string;
        blocking: boolean;
      }>;
    };
  }): Promise<{
    pages: Record<'created' | 'updated' | 'reused' | 'failed' | 'pending_manual_action', number>;
    menus: Record<'created' | 'updated' | 'reused' | 'failed' | 'pending_manual_action', number>;
  }> {
    const store = await this.prismaClient.store.update({
      where: { id: input.storeId },
      data: {
        market: input.preset.locale.market,
        language: input.preset.locale.language,
        currency: input.preset.locale.currency,
        status: StoreStatus.CONFIGURING,
        operationalPreset: input.preset as unknown as Prisma.InputJsonValue
      }
    });

    const pageSummary = {
      created: 0,
      updated: 0,
      reused: 0,
      failed: 0,
      pending_manual_action: 0
    };
    const menuSummary = {
      created: 0,
      updated: 0,
      reused: 0,
      failed: 0,
      pending_manual_action: 0
    };

    for (const page of input.preset.pages) {
      const pageAction = page.action ?? 'reused';
      pageSummary[pageAction] += 1;
      await this.prismaClient.page.upsert({
        where: {
          storeId_slug: {
            storeId: input.storeId,
            slug: page.handle ?? page.slug
          }
        },
        update: {
          title: page.title,
          externalPageId: page.externalPageId ?? null,
          pageType:
            page.pageType === 'legal'
              ? PageType.LEGAL
              : page.pageType === 'home'
                ? PageType.HOME
                : PageType.CONTENT,
          source: ContentSource.PRESET,
          status: page.isPublished ? PageStatus.PUBLISHED : PageStatus.DRAFT,
          isPublished: Boolean(page.isPublished),
          content: {
            ...page.content,
            sync: {
              action: pageAction,
              externalPageId: page.externalPageId ?? null,
              errorMessage: page.errorMessage ?? null
            }
          } as unknown as Prisma.InputJsonValue
        },
        create: {
          storeId: input.storeId,
          slug: page.handle ?? page.slug,
          title: page.title,
          externalPageId: page.externalPageId ?? null,
          pageType:
            page.pageType === 'legal'
              ? PageType.LEGAL
              : page.pageType === 'home'
                ? PageType.HOME
                : PageType.CONTENT,
          source: ContentSource.PRESET,
          status: page.isPublished ? PageStatus.PUBLISHED : PageStatus.DRAFT,
          isPublished: Boolean(page.isPublished),
          content: {
            ...page.content,
            sync: {
              action: pageAction,
              externalPageId: page.externalPageId ?? null,
              errorMessage: page.errorMessage ?? null
            }
          } as unknown as Prisma.InputJsonValue
        }
      });
    }

    for (const menu of input.preset.menus) {
      const menuAction = menu.action ?? 'reused';
      menuSummary[menuAction] += 1;
      await this.prismaClient.menu.upsert({
        where: {
          storeId_location: {
            storeId: input.storeId,
            location: menu.location
          }
        },
        update: {
          name: menu.name,
          externalMenuId: menu.externalMenuId ?? null,
          source: ContentSource.PRESET,
          structure: {
            items: menu.items,
            sync: {
              action: menuAction,
              handle: menu.handle ?? menu.location,
              externalMenuId: menu.externalMenuId ?? null,
              errorMessage: menu.errorMessage ?? null
            }
          } as unknown as Prisma.InputJsonValue
        },
        create: {
          storeId: input.storeId,
          name: menu.name,
          location: menu.location,
          externalMenuId: menu.externalMenuId ?? null,
          source: ContentSource.PRESET,
          structure: {
            items: menu.items,
            sync: {
              action: menuAction,
              handle: menu.handle ?? menu.location,
              externalMenuId: menu.externalMenuId ?? null,
              errorMessage: menu.errorMessage ?? null
            }
          } as unknown as Prisma.InputJsonValue
        }
      });
    }

    await this.createAudit({
      action: 'store_operational_preset_applied',
      entityType: 'store',
      entityId: store.id,
      storeId: store.id,
      ...(store.projectId ? { projectId: store.projectId } : {}),
      ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
      metadata: {
        presetKey: input.preset.presetKey,
        pages: pageSummary,
        menus: menuSummary,
        warnings: input.preset.warnings,
        pendingManualActions: input.preset.pendingManualActions ?? []
      }
    });

    return {
      pages: pageSummary,
      menus: menuSummary
    };
  }

  async seedStoreProducts(input: {
    storeId: string;
    actorUserId?: string;
    products: Array<{
      title: string;
      handle: string;
      price: number;
      currency: string;
      variants: Array<{
        title: string;
        sku: string;
        price: number;
      }>;
      source: 'reference' | 'handoff' | 'internal_catalog';
      descriptionHtml?: string;
      action?: 'created' | 'updated' | 'reused' | 'failed' | 'pending_manual_action';
      externalProductId?: string | null;
      errorMessage?: string | null;
      pendingManualAction?: {
        area: string;
        key: string;
        reason: string;
        blocking: boolean;
      } | null;
    }>;
  }): Promise<{
    created: number;
    updated: number;
    reused: number;
    failed: number;
    pendingManualActions: number;
  }> {
    const store = await this.prismaClient.store.findUnique({
      where: { id: input.storeId },
      select: {
        id: true,
        projectId: true
      }
    });

    if (!store) {
      throw new Error(`Store ${input.storeId} not found`);
    }

    const summary = {
      created: 0,
      updated: 0,
      reused: 0,
      failed: 0,
      pendingManualActions: 0
    };

    for (const product of input.products) {
      if (product.action === 'created') {
        summary.created += 1;
      } else if (product.action === 'updated') {
        summary.updated += 1;
      } else if (product.action === 'failed') {
        summary.failed += 1;
      } else if (product.action === 'pending_manual_action') {
        summary.pendingManualActions += 1;
      } else {
        summary.reused += 1;
      }

      await this.prismaClient.product.upsert({
        where: {
          storeId_handle: {
            storeId: input.storeId,
            handle: product.handle
          }
        },
        update: {
          title: product.title,
          externalProductId: product.externalProductId ?? null,
          price: new Prisma.Decimal(product.price),
          currency: product.currency,
          source:
            product.source === 'reference'
              ? ProductSource.REFERENCE
              : product.source === 'handoff'
                ? ProductSource.MANUAL
                : ProductSource.INTERNAL_CATALOG,
          status: ProductStatus.DRAFT,
          sku: product.variants[0]?.sku ?? null,
          payload: {
            variants: product.variants,
            descriptionHtml: product.descriptionHtml ?? null,
            sync: {
              action: product.action ?? 'reused',
              externalProductId: product.externalProductId ?? null,
              errorMessage: product.errorMessage ?? null,
              pendingManualAction: product.pendingManualAction ?? null
            }
          } as unknown as Prisma.InputJsonValue
        },
        create: {
          storeId: input.storeId,
          externalProductId: product.externalProductId ?? null,
          source:
            product.source === 'reference'
              ? ProductSource.REFERENCE
              : product.source === 'handoff'
                ? ProductSource.MANUAL
                : ProductSource.INTERNAL_CATALOG,
          title: product.title,
          handle: product.handle,
          status: ProductStatus.DRAFT,
          sku: product.variants[0]?.sku ?? null,
          price: new Prisma.Decimal(product.price),
          currency: product.currency,
          payload: {
            variants: product.variants,
            descriptionHtml: product.descriptionHtml ?? null,
            sync: {
              action: product.action ?? 'reused',
              externalProductId: product.externalProductId ?? null,
              errorMessage: product.errorMessage ?? null,
              pendingManualAction: product.pendingManualAction ?? null
            }
          } as unknown as Prisma.InputJsonValue
        }
      });
    }

    await this.createAudit({
      action: 'store_products_seeded',
      entityType: 'store',
      entityId: input.storeId,
      storeId: input.storeId,
      ...(store.projectId ? { projectId: store.projectId } : {}),
      ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
      metadata: {
        summary
      }
    });

    return summary;
  }

  async saveStoreVisualBlueprint(input: {
    storeId: string;
    actorUserId?: string;
    blueprint: Prisma.InputJsonValue;
  }): Promise<void> {
    const store = await this.prismaClient.store.update({
      where: { id: input.storeId },
      data: {
        visualBlueprint: input.blueprint
      },
      select: {
        id: true,
        projectId: true
      }
    });

    await this.createAudit({
      action: 'store_visual_blueprint_saved',
      entityType: 'store',
      entityId: store.id,
      storeId: store.id,
      ...(store.projectId ? { projectId: store.projectId } : {}),
      ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
      metadata: {
        hasBlueprint: true
      }
    });
  }

  async storeQualityAssessment(input: {
    storeId: string;
    actorUserId?: string;
    qualityAssessment: Prisma.InputJsonValue;
  }): Promise<void> {
    const store = await this.prismaClient.store.update({
      where: { id: input.storeId },
      data: {
        qualityAssessment: input.qualityAssessment
      },
      select: {
        id: true,
        projectId: true
      }
    });

    await this.createAudit({
      action: 'store_quality_assessed',
      entityType: 'store',
      entityId: store.id,
      storeId: store.id,
      ...(store.projectId ? { projectId: store.projectId } : {}),
      ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
      metadata: {
        qualityAssessment: input.qualityAssessment
      }
    });
  }

  async updateMissionAssessment(input: {
    missionId: string;
    confidenceScore?: number;
    qualityScore?: number;
    escalationRequired?: boolean;
    humanReviewRequired?: boolean;
    evaluation?: Prisma.InputJsonValue;
  }): Promise<void> {
    await this.prismaClient.mission.update({
      where: { id: input.missionId },
      data: {
        ...(typeof input.confidenceScore === 'number' ? { confidenceScore: input.confidenceScore } : {}),
        ...(typeof input.qualityScore === 'number' ? { qualityScore: input.qualityScore } : {}),
        ...(typeof input.escalationRequired === 'boolean'
          ? { escalationRequired: input.escalationRequired }
          : {}),
        ...(typeof input.humanReviewRequired === 'boolean'
          ? { humanReviewRequired: input.humanReviewRequired }
          : {}),
        ...(input.evaluation ? { evaluation: input.evaluation } : {})
      }
    });
  }

  async createPendingApproval(input: {
    missionId?: string;
    handoffId?: string;
    jobId: string;
    projectId?: string;
    storeId?: string;
    requestedByUserId: string;
    gateKey?: string;
    reason: string;
    metadata?: Prisma.InputJsonValue;
  }): Promise<void> {
    const existing = await this.prismaClient.approval.findFirst({
      where: {
        ...(input.handoffId ? { handoffId: input.handoffId } : { jobId: input.jobId }),
        status: 'PENDING'
      }
    });

    if (existing) {
      return;
    }

    await this.prismaClient.approval.create({
      data: {
        ...(input.missionId ? { missionId: input.missionId } : {}),
        ...(input.handoffId ? { handoffId: input.handoffId } : {}),
        jobId: input.jobId,
        ...(input.projectId ? { projectId: input.projectId } : {}),
        ...(input.storeId ? { storeId: input.storeId } : {}),
        requestedById: input.requestedByUserId,
        ...(input.gateKey ? { gateKey: input.gateKey } : {}),
        reason: input.reason,
        ...(input.metadata ? { metadata: input.metadata } : {}),
        status: 'PENDING'
      }
    });
  }

  async markJobReadyForReview(input: {
    jobId: string;
    actorUserId: string;
    result: Prisma.InputJsonValue;
  }): Promise<void> {
    const now = new Date();
    const updated = await this.prismaClient.job.update({
      where: { id: input.jobId },
      data: {
        status: JobStatus.WAITING_REVIEW,
        waitingReviewAt: now,
        finishedAt: now,
        result: input.result
      }
    });

    if (updated.missionId) {
      await this.prismaClient.mission.update({
        where: {
          id: updated.missionId
        },
        data: {
          status: MissionStatus.WAITING_REVIEW,
          waitingReviewAt: now,
          finishedAt: now,
          result: input.result as Prisma.InputJsonValue
        }
      });
    }

    await this.createAudit({
      action: 'job_ready_for_review',
      entityType: 'job',
      entityId: updated.id,
      ...(updated.missionId ? { missionId: updated.missionId } : {}),
      jobId: updated.id,
      ...(updated.projectId ? { projectId: updated.projectId } : {}),
      ...(updated.storeId ? { storeId: updated.storeId } : {}),
      actorUserId: input.actorUserId,
      metadata: {
        finalStatus: dbJobStatusToPublic(updated.status)
      }
    });
  }

  async markJobCompleted(input: {
    jobId: string;
    actorUserId?: string;
    result: Prisma.InputJsonValue;
  }): Promise<void> {
    const now = new Date();
    const updated = await this.prismaClient.job.update({
      where: { id: input.jobId },
      data: {
        status: JobStatus.COMPLETED,
        finishedAt: now,
        result: input.result
      }
    });

    if (updated.missionId) {
      await this.prismaClient.mission.update({
        where: {
          id: updated.missionId
        },
        data: {
          status: MissionStatus.COMPLETED,
          finishedAt: now,
          result: input.result
        }
      });
    }

    await this.createAudit({
      action: 'job_completed',
      entityType: 'job',
      entityId: updated.id,
      ...(updated.missionId ? { missionId: updated.missionId } : {}),
      jobId: updated.id,
      ...(updated.projectId ? { projectId: updated.projectId } : {}),
      ...(updated.storeId ? { storeId: updated.storeId } : {}),
      ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
      metadata: {
        finalStatus: dbJobStatusToPublic(updated.status)
      }
    });
  }

  async markJobFailed(input: {
    jobId: string;
    actorUserId?: string;
    errorMessage: string;
    willRetry: boolean;
  }): Promise<void> {
    const now = new Date();
    const updated = await this.prismaClient.job.update({
      where: { id: input.jobId },
      data: {
        status: input.willRetry ? JobStatus.QUEUED : JobStatus.FAILED,
        errorMessage: input.errorMessage,
        ...(input.willRetry ? {} : { finishedAt: now })
      }
    });

    if (updated.missionId) {
      await this.prismaClient.mission.update({
        where: {
          id: updated.missionId
        },
        data: {
          status: input.willRetry ? MissionStatus.QUEUED : MissionStatus.FAILED,
          errorMessage: input.errorMessage,
          ...(input.willRetry ? {} : { finishedAt: now })
        }
      });
    }

    await this.createAudit({
      action: 'job_failed',
      entityType: 'job',
      entityId: updated.id,
      ...(updated.missionId ? { missionId: updated.missionId } : {}),
      jobId: updated.id,
      ...(updated.projectId ? { projectId: updated.projectId } : {}),
      ...(updated.storeId ? { storeId: updated.storeId } : {}),
      ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
      metadata: {
        willRetry: input.willRetry,
        errorMessage: input.errorMessage
      }
    });
  }

  async getLatestMissionAgentRun(
    missionId: string,
    agentName?: string,
  ): Promise<AgentRun | null> {
    return this.prismaClient.agentRun.findFirst({
      where: {
        missionId,
        ...(agentName ? { agentName } : {})
      },
      orderBy: {
        startedAt: 'desc'
      }
    });
  }

  async recordAudit(input: {
    action: string;
    entityType: string;
    entityId: string;
    actorUserId?: string;
    missionId?: string;
    jobId?: string;
    projectId?: string;
    storeId?: string;
    metadata?: Prisma.InputJsonValue;
  }): Promise<void> {
    await this.createAudit(input);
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

  private async createAudit(input: CreateAuditInput): Promise<void> {
    let missionId = input.missionId ?? null;

    if (!missionId && input.jobId) {
      const job = await this.prismaClient.job.findUnique({
        where: {
          id: input.jobId
        },
        select: {
          missionId: true
        }
      });
      missionId = job?.missionId ?? null;
    }

    await this.prismaClient.auditLog.create({
      data: {
        action: input.action,
        actorType: input.actorUserId ? 'user' : 'system',
        ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
        entityType: input.entityType,
        entityId: input.entityId,
        ...(missionId ? { missionId } : {}),
        ...(input.jobId ? { jobId: input.jobId } : {}),
        ...(input.projectId ? { projectId: input.projectId } : {}),
        ...(input.storeId ? { storeId: input.storeId } : {}),
        ...(input.metadata ? { metadata: input.metadata } : {})
      }
    });
  }

  private toJobSummary(
    job: Job & {
      mission?: Mission | null;
      project?: Project | null;
      store?: Store | null;
    },
  ): JobSummaryView {
    return {
      id: job.id,
      status: dbJobStatusToPublic(job.status),
      agent: job.agentName,
      mode: job.mode,
      attempts: {
        current: job.attemptCount,
        max: job.maxAttempts
      },
      project: job.project
        ? {
            id: job.project.id,
            name: job.project.name,
            slug: job.project.slug
          }
        : null,
      store: job.store
        ? {
            id: job.store.id,
            name: job.store.name,
            slug: job.store.slug,
            status: job.store.status
          }
        : null,
      mission: job.mission
        ? {
            id: job.mission.id,
            title: job.mission.title,
            type: String(job.mission.type).toLowerCase(),
            status: String(job.mission.status).toLowerCase(),
            teamCode: inferMissionReferenceTeamCode(job.mission),
            executiveAgentCode: job.mission.executiveAgentCode,
            managerAgentCode: job.mission.managerAgentCode,
            assignedAgentCode: job.mission.assignedAgentCode
          }
        : null,
      delegation: {
        delegatedByAgentCode: job.delegatedByAgentCode,
        assignedToAgentCode: job.assignedToAgentCode,
        supervisedByAgentCode: job.supervisedByAgentCode
      },
      createdAt: job.createdAt.toISOString(),
      updatedAt: job.updatedAt.toISOString(),
      startedAt: job.startedAt ? job.startedAt.toISOString() : null,
      finishedAt: job.finishedAt ? job.finishedAt.toISOString() : null
    };
  }

  private toJobDetail(
    job: Job & {
      mission: Mission | null;
      project: Project | null;
      store: Store | null;
      steps: JobStep[];
      agentRuns: AgentRun[];
      auditLogs: AuditLog[];
    },
  ): JobDetailView {
    return {
      ...this.toJobSummary(job),
      payload: job.payload,
      result: job.result,
      errorMessage: job.errorMessage,
      steps: job.steps.map((step) => ({
        id: step.id,
        stepKey: step.stepKey,
        stepName: step.stepName,
        sequence: step.sequence,
        attempt: step.attempt,
        status: dbStepStatusToPublic(step.status),
        input: step.input,
        output: step.output,
        errorMessage: step.errorMessage,
        startedAt: step.startedAt ? step.startedAt.toISOString() : null,
        finishedAt: step.finishedAt ? step.finishedAt.toISOString() : null,
        createdAt: step.createdAt.toISOString()
      })),
      agentRuns: job.agentRuns.map((run) => ({
        id: run.id,
        parentRunId: run.parentRunId,
        missionId: run.missionId,
        attempt: run.attempt,
        agentName: run.agentName,
        agentRole: dbAgentRoleToPublic(run.agentRole),
        delegatedByAgentCode: run.delegatedByAgentCode,
        assignedToAgentCode: run.assignedToAgentCode,
        supervisedByAgentCode: run.supervisedByAgentCode,
        agentVersion: run.agentVersion,
        mode: run.mode,
        status: dbAgentRunStatusToPublic(run.status),
        confidenceScore: run.confidenceScore,
        qualityScore: run.qualityScore,
        escalationRequired: run.escalationRequired,
        humanReviewRequired: run.humanReviewRequired,
        evaluation: run.evaluation,
        inputSnapshot: run.inputSnapshot,
        outputSnapshot: run.outputSnapshot,
        errorMessage: run.errorMessage,
        startedAt: run.startedAt.toISOString(),
        finishedAt: run.finishedAt ? run.finishedAt.toISOString() : null
      })),
      auditLogs: job.auditLogs.map((log) => ({
        id: log.id,
        action: log.action,
        actorType: log.actorType,
        actorUserId: log.actorUserId,
        entityType: log.entityType,
        entityId: log.entityId,
        metadata: log.metadata,
        createdAt: log.createdAt.toISOString()
      }))
    };
  }

  private resolveRequestedByUserId(payload: Prisma.JsonValue): string | undefined {
    if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
      return undefined;
    }

    const value = payload['requestedByUserId'];
    return typeof value === 'string' && value.length > 0 ? value : undefined;
  }
}
