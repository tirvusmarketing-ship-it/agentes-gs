import {
  AgentReasoningService,
  AIModelProfileRegistry,
  OpenAIResponsesProvider
} from '@gsgroup/ai';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { resolveRedisConnectionConfig, type StructuredLogger } from '@gsgroup/core';
import { createLogger, initializeSentry, captureException } from '@gsgroup/observability';
import {
  AgentRegistryService,
  CaioJobService,
  MissionService,
  PipelineService,
  TeamRegistryService,
  buildDefaultAgentPromptRegistry,
  createCaioQueue,
  createRafaelQueue
} from '@gsgroup/workflows';
import type { ApiEnv } from './env';
import { classifyInfrastructureError } from './errors';
import { registerRoutes } from './routes';
import { InfrastructureHealthService } from './services/infrastructure-health-service';
import { ShopifyConnectionService } from './services/shopify-connection-service';
import { ZodError } from 'zod';

export interface ApiServer {
  app: FastifyInstance;
  logger: StructuredLogger;
  infrastructureHealthService: InfrastructureHealthService;
  close: () => Promise<void>;
}

const buildReasoningService = (
  env: ApiEnv,
  logger: StructuredLogger,
): AgentReasoningService | undefined => {
  if (env.AI_PROVIDER !== 'openai' || !env.OPENAI_API_KEY) {
    logger.info('AI provider disabled for API; JARVIS routing remains deterministic');
    return undefined;
  }

  const provider = new OpenAIResponsesProvider({
    apiKey: env.OPENAI_API_KEY,
    baseUrl: env.OPENAI_BASE_URL,
    logger: logger.child({ component: 'openai_provider' })
  });
  const modelRegistry = new AIModelProfileRegistry()
    .register({
      id: 'jarvis_operational',
      provider: 'openai',
      model: env.AI_MODEL_JARVIS,
      timeoutMs: env.AI_DEFAULT_TIMEOUT_MS,
      maxRetries: env.AI_DEFAULT_MAX_RETRIES
    })
    .register({
      id: 'rafael_manager',
      provider: 'openai',
      model: env.AI_MODEL_RAFAEL,
      timeoutMs: env.AI_DEFAULT_TIMEOUT_MS,
      maxRetries: env.AI_DEFAULT_MAX_RETRIES
    })
    .register({
      id: 'helena_executive',
      provider: 'openai',
      model: env.AI_MODEL_HELENA,
      timeoutMs: env.AI_DEFAULT_TIMEOUT_MS,
      maxRetries: env.AI_DEFAULT_MAX_RETRIES
    })
    .register({
      id: 'nina_visual',
      provider: 'openai',
      model: env.AI_MODEL_NINA,
      timeoutMs: env.AI_DEFAULT_TIMEOUT_MS,
      maxRetries: env.AI_DEFAULT_MAX_RETRIES
    });

  logger.info('AI provider enabled for API routing', {
    provider: env.AI_PROVIDER,
    profiles: modelRegistry.list().map((profile) => ({
      id: profile.id,
      model: profile.model
    }))
  });

  return new AgentReasoningService({
    provider,
    promptRegistry: buildDefaultAgentPromptRegistry(),
    modelRegistry,
    logger: logger.child({ component: 'ai_reasoning' })
  });
};

export const buildServer = async (env: ApiEnv): Promise<ApiServer> => {
  const logger = createLogger({
    service: 'api',
    environment: env.NODE_ENV
  });

  initializeSentry({
    environment: env.SENTRY_ENVIRONMENT,
    service: 'api',
    ...(env.SENTRY_DSN ? { dsn: env.SENTRY_DSN } : {})
  });

  const app = Fastify({
    logger: false
  });

  await app.register(cors, {
    origin: env.DASHBOARD_ORIGIN
  });

  const redisConnection = resolveRedisConnectionConfig(env);
  const caioQueue = createCaioQueue(redisConnection);
  const rafaelQueue = createRafaelQueue(redisConnection);

  const jobService = new CaioJobService();
  const teamRegistryService = new TeamRegistryService();
  const agentRegistryService = new AgentRegistryService(undefined, teamRegistryService);
  const reasoningService = buildReasoningService(env, logger);
  const missionService = new MissionService({
    logger,
    teamRegistryService,
    agentRegistryService,
    ...(reasoningService ? { reasoningService } : {})
  });
  const pipelineService = new PipelineService({
    logger,
    caioQueue,
    missionService,
    jobService,
    maxAttempts: env.CAIO_JOB_MAX_ATTEMPTS,
    retryBackoffMs: env.CAIO_JOB_RETRY_BACKOFF_MS,
    ...(reasoningService ? { reasoningService } : {})
  });
  const infrastructureHealthService = new InfrastructureHealthService({
    queues: [caioQueue, rafaelQueue],
    logger
  });
  const shopifyConnectionService = new ShopifyConnectionService({
    env,
    logger
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) {
      return reply.status(400).send({
        message: 'Payload da requisicao invalido.',
        issues: error.issues
      });
    }

    const infraError = classifyInfrastructureError(error);
    if (infraError) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown infrastructure error';

      logger.warn('Infrastructure request failure', {
        component: infraError.component,
        error: errorMessage
      });

      return reply.status(503).send({
        message: infraError.message,
        component: infraError.component,
        technicalMessage: errorMessage
      });
    }

    captureException(error, { service: 'api' });
    logger.error('Unhandled API error', {
      error: error instanceof Error ? error.message : 'Unknown error'
    });
    reply.status(500).send({ message: 'Erro interno na API.' });
  });

  await registerRoutes(app, {
    caioQueue,
    rafaelQueue,
    logger,
    jobService,
    missionService,
    pipelineService,
    teamRegistryService,
    agentRegistryService,
    infrastructureHealthService,
    shopifyConnectionService,
    maxAttempts: env.CAIO_JOB_MAX_ATTEMPTS,
    retryBackoffMs: env.CAIO_JOB_RETRY_BACKOFF_MS
  });

  return {
    app,
    logger,
    infrastructureHealthService,
    close: async () => {
      await Promise.all([caioQueue.close(), rafaelQueue.close()]);
      await app.close();
    }
  };
};
