import type { FastifyInstance } from 'fastify';
import { registerHealthRoutes } from './health';
import { registerJobRoutes } from './jobs';
import { registerMissionRoutes } from './missions';
import { registerAgentRoutes } from './agents';
import { registerTeamRoutes } from './teams';
import type { Queue } from 'bullmq';
import type { StructuredLogger } from '@gsgroup/core';
import type { CaioQueuePayload, WorkflowJobPayload } from '@gsgroup/schemas';
import type {
  AgentRegistryService,
  CaioJobService,
  MissionService,
  PipelineService,
  TeamRegistryService
} from '@gsgroup/workflows';
import type { InfrastructureHealthService } from '../services/infrastructure-health-service';
import type { ShopifyConnectionService } from '../services/shopify-connection-service';
import { registerShopifyRoutes } from './shopify';
import { registerHandoffRoutes } from './handoffs';
import { registerPipelineRoutes } from './pipeline';

interface RegisterRoutesDependencies {
  caioQueue: Queue<CaioQueuePayload>;
  rafaelQueue: Queue<WorkflowJobPayload>;
  logger: StructuredLogger;
  jobService: CaioJobService;
  missionService: MissionService;
  pipelineService: PipelineService;
  teamRegistryService: TeamRegistryService;
  agentRegistryService: AgentRegistryService;
  infrastructureHealthService: InfrastructureHealthService;
  shopifyConnectionService: ShopifyConnectionService;
  maxAttempts: number;
  retryBackoffMs: number;
}

export const registerRoutes = async (
  app: FastifyInstance,
  dependencies: RegisterRoutesDependencies,
): Promise<void> => {
  await registerHealthRoutes(app, {
    infrastructureHealthService: dependencies.infrastructureHealthService
  });
  await registerJobRoutes(app, {
    caioQueue: dependencies.caioQueue,
    rafaelQueue: dependencies.rafaelQueue,
    logger: dependencies.logger,
    jobService: dependencies.jobService,
    missionService: dependencies.missionService,
    infrastructureHealthService: dependencies.infrastructureHealthService,
    maxAttempts: dependencies.maxAttempts,
    retryBackoffMs: dependencies.retryBackoffMs
  });
  await registerMissionRoutes(app, {
    missionService: dependencies.missionService
  });
  await registerHandoffRoutes(app, {
    pipelineService: dependencies.pipelineService
  });
  await registerPipelineRoutes(app, {
    pipelineService: dependencies.pipelineService
  });
  await registerTeamRoutes(app, {
    teamRegistryService: dependencies.teamRegistryService
  });
  await registerAgentRoutes(app, {
    agentRegistryService: dependencies.agentRegistryService
  });
  await registerShopifyRoutes(app, {
    shopifyConnectionService: dependencies.shopifyConnectionService
  });
};
