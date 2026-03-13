import type { StructuredLogger } from '@gsgroup/core';
import {
  createCaioJobRequestSchema,
  jobListFilterSchema,
  opportunityMiningRequestSchema,
  type CaioQueuePayload,
  type WorkflowJobPayload
} from '@gsgroup/schemas';
import {
  MissionService,
  CaioJobService,
  enqueueCaioJob,
  enqueueRafaelJob,
  type PublicJobStatus
} from '@gsgroup/workflows';
import type { Queue } from 'bullmq';
import type { FastifyInstance } from 'fastify';
import type { InfrastructureHealthService } from '../services/infrastructure-health-service';

interface RegisterJobRoutesDependencies {
  caioQueue: Queue<CaioQueuePayload>;
  rafaelQueue: Queue<WorkflowJobPayload>;
  logger: StructuredLogger;
  jobService: CaioJobService;
  missionService: MissionService;
  infrastructureHealthService: InfrastructureHealthService;
  maxAttempts: number;
  retryBackoffMs: number;
}

export const registerJobRoutes = async (
  app: FastifyInstance,
  dependencies: RegisterJobRoutesDependencies,
): Promise<void> => {
  app.post('/caio/jobs', async (request, reply) => {
    const readiness = await dependencies.infrastructureHealthService.getJobCreationReadiness();
    if (!readiness.ready) {
      dependencies.logger.warn('Job creation blocked by unavailable infrastructure', {
        status: readiness.report.status,
        blockingComponents: readiness.blockingComponents
      });

      return reply.status(503).send({
        message: 'Infraestrutura indisponivel para criar nova execucao.',
        status: readiness.report.status,
        blockingComponents: readiness.blockingComponents
      });
    }

    const input = createCaioJobRequestSchema.parse(request.body);
    const createdMission = await dependencies.missionService.createCaioMission(
      input,
      dependencies.maxAttempts,
    );

    try {
      const queueJobId = await enqueueCaioJob(
        dependencies.caioQueue,
        { jobId: createdMission.jobId },
        {
          attempts: dependencies.maxAttempts,
          removeOnComplete: 1000,
          removeOnFail: 2000,
          backoff: {
            type: 'exponential',
            delay: dependencies.retryBackoffMs
          }
        },
      );

      await dependencies.jobService.markJobQueued(createdMission.jobId, queueJobId);

      dependencies.logger.info('Caio job created and enqueued', {
        missionId: createdMission.missionId,
        jobId: createdMission.jobId,
        queueJobId,
        mode: input.mode
      });

      return reply.status(202).send({
        missionId: createdMission.missionId,
        missionStatus: createdMission.missionStatus,
        jobId: createdMission.jobId,
        status: 'queued' satisfies PublicJobStatus
      });
    } catch (error) {
      await dependencies.jobService.markJobFailed({
        jobId: createdMission.jobId,
        actorUserId: input.requestedByUserId,
        errorMessage: error instanceof Error ? error.message : 'Unable to enqueue job',
        willRetry: false
      });
      throw error;
    }
  });

  app.post('/rafael/jobs', async (request, reply) => {
    const readiness = await dependencies.infrastructureHealthService.getJobCreationReadiness();
    if (!readiness.ready) {
      dependencies.logger.warn('Opportunity job creation blocked by unavailable infrastructure', {
        status: readiness.report.status,
        blockingComponents: readiness.blockingComponents
      });

      return reply.status(503).send({
        message: 'Infraestrutura indisponivel para criar nova missao de oportunidades.',
        status: readiness.report.status,
        blockingComponents: readiness.blockingComponents
      });
    }

    const input = opportunityMiningRequestSchema.parse(request.body);
    const createdMission = await dependencies.missionService.createOpportunityMission(
      input,
      dependencies.maxAttempts,
    );

    try {
      const queueJobId = await enqueueRafaelJob(
        dependencies.rafaelQueue,
        { jobId: createdMission.jobId },
        {
          attempts: dependencies.maxAttempts,
          removeOnComplete: 1000,
          removeOnFail: 2000,
          backoff: {
            type: 'exponential',
            delay: dependencies.retryBackoffMs
          }
        },
      );

      await dependencies.jobService.markJobQueued(createdMission.jobId, queueJobId);

      dependencies.logger.info('Rafael opportunity job created and enqueued', {
        missionId: createdMission.missionId,
        jobId: createdMission.jobId,
        queueJobId,
        mode: 'opportunity_mining'
      });

      return reply.status(202).send({
        missionId: createdMission.missionId,
        missionStatus: createdMission.missionStatus,
        jobId: createdMission.jobId,
        status: 'queued' satisfies PublicJobStatus
      });
    } catch (error) {
      await dependencies.jobService.markJobFailed({
        jobId: createdMission.jobId,
        actorUserId: input.requestedByUserId,
        errorMessage: error instanceof Error ? error.message : 'Unable to enqueue job',
        willRetry: false
      });
      throw error;
    }
  });

  app.get('/jobs', async (request) => {
    const filters = jobListFilterSchema.parse(request.query);
    const [items, summary] = await Promise.all([
      dependencies.jobService.listJobs(filters),
      dependencies.jobService.getJobsStatusCount({
        ...(filters.teamCode ? { teamCode: filters.teamCode } : {})
      })
    ]);

    return {
      items,
      summary
    };
  });

  app.get('/jobs/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const details = await dependencies.jobService.getJobDetail(id);

    if (!details) {
      return reply.status(404).send({
        message: `Job ${id} nao encontrado.`
      });
    }

    return details;
  });

  app.get('/projects/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const project = await dependencies.jobService.getProjectById(id);

    if (!project) {
      return reply.status(404).send({
        message: `Projeto ${id} nao encontrado.`
      });
    }

    return project;
  });

  app.get('/stores/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const store = await dependencies.jobService.getStoreById(id);

    if (!store) {
      return reply.status(404).send({
        message: `Loja ${id} nao encontrada.`
      });
    }

    return store;
  });
};
