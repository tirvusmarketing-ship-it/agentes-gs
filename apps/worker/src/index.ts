import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AgentReasoningService,
  AIModelProfileRegistry,
  OpenAIResponsesProvider
} from '@gsgroup/ai';
import { loadMonorepoEnv, resolveRedisConnectionConfig } from '@gsgroup/core';
import { prisma } from '@gsgroup/db';
import { Queue, Worker } from 'bullmq';
import { CaioAgent, JarvisAgent, RafaelAgent } from '@gsgroup/agents';
import { EnvShopifyCredentialProvider, ShopifyAdminApiAdapter } from '@gsgroup/shopify';
import { createLogger, initializeSentry, captureException, flushSentry } from '@gsgroup/observability';
import { workflowJobPayloadSchema } from '@gsgroup/schemas';
import {
  CAIO_JOB_NAME,
  CAIO_QUEUE_NAME,
  RAFAEL_JOB_NAME,
  RAFAEL_QUEUE_NAME,
  AIBackedRafaelTools,
  CaioJobService,
  CaioStoreWorkflowRunner,
  PipelineService,
  RafaelOpportunityWorkflowRunner,
  ShopifyBackedCaioTools,
  buildDefaultAgentPromptRegistry,
  createCaioQueue
} from '@gsgroup/workflows';
import { loadWorkerEnv } from './env';

const workerAppRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspaceRoot = resolve(workerAppRoot, '../..');
const envLoadResult = loadMonorepoEnv({
  appRootDir: workerAppRoot,
  workspaceRootDir: workspaceRoot
});

if (envLoadResult.loadedFiles.length === 0) {
  // eslint-disable-next-line no-console
  console.warn(
    `[worker] No .env file found. Searched: ${envLoadResult.searchedFiles.join(', ')}`
  );
}

const verifyInfrastructure = async (
  logger: ReturnType<typeof createLogger>,
  redisConnection: ReturnType<typeof resolveRedisConnectionConfig>,
): Promise<void> => {
  await prisma.$queryRaw`SELECT 1`;
  logger.info('Banco de dados conectado com sucesso');

  const queueProbe = new Queue(CAIO_QUEUE_NAME, { connection: redisConnection });
  try {
    await queueProbe.waitUntilReady();
    const client = await queueProbe.client;
    const redisResponse = await client.ping();
    if (redisResponse !== 'PONG') {
      throw new Error(`Resposta invalida do Redis: ${redisResponse}`);
    }
    logger.info('Redis conectado com sucesso');
  } finally {
    await queueProbe.close();
  }
};

const attachWorkerEvents = (worker: Worker, logger: ReturnType<typeof createLogger>, queueName: string) => {
  worker.on('completed', (job) => {
    logger.info('Queue job completed', {
      queue: queueName,
      queueJobId: job.id,
      jobName: job.name
    });
  });

  worker.on('failed', (job, error) => {
    captureException(error, {
      service: 'worker',
      queue: queueName,
      queueJobId: job?.id
    });

    logger.error('Queue job failed', {
      queue: queueName,
      queueJobId: job?.id,
      error: error.message
    });
  });

  worker.on('error', (error) => {
    captureException(error, { service: 'worker', phase: 'runtime', queue: queueName });
    logger.error('Erro de conexao no worker', {
      queue: queueName,
      error: error.message
    });
  });
};

const buildReasoningService = (
  env: ReturnType<typeof loadWorkerEnv>,
  logger: ReturnType<typeof createLogger>,
): AgentReasoningService | undefined => {
  if (env.AI_PROVIDER !== 'openai' || !env.OPENAI_API_KEY) {
    logger.info('AI provider disabled; deterministic execution remains active');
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

  logger.info('AI provider enabled for operational agents', {
    provider: env.AI_PROVIDER,
    profiles: modelRegistry.list().map((profile) => ({
      id: profile.id,
      model: profile.model,
      timeoutMs: profile.timeoutMs,
      maxRetries: profile.maxRetries
    }))
  });

  return new AgentReasoningService({
    provider,
    promptRegistry: buildDefaultAgentPromptRegistry(),
    modelRegistry,
    logger: logger.child({ component: 'ai_reasoning' })
  });
};

const bootstrap = async (): Promise<void> => {
  const env = loadWorkerEnv();
  const logger = createLogger({
    service: 'worker',
    environment: env.NODE_ENV
  });

  logger.info('Inicializando workers', {
    queues: [CAIO_QUEUE_NAME, RAFAEL_QUEUE_NAME],
    concurrency: env.WORKER_CONCURRENCY,
    environment: env.NODE_ENV
  });

  initializeSentry({
    environment: env.SENTRY_ENVIRONMENT,
    service: 'worker',
    ...(env.SENTRY_DSN ? { dsn: env.SENTRY_DSN } : {})
  });

  const redisConnection = resolveRedisConnectionConfig(env);

  try {
    await verifyInfrastructure(logger, redisConnection);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    logger.error('Falha ao validar infraestrutura antes de iniciar worker', {
      error: message
    });
    throw new Error(
      `Worker nao iniciou porque a infraestrutura esta indisponivel. Detalhe: ${message}`,
    );
  }

  const jobService = new CaioJobService();
  const caioQueue = createCaioQueue(redisConnection);
  const reasoningService = buildReasoningService(env, logger);
  const jarvisAgent = new JarvisAgent();
  const pipelineService = new PipelineService({
    logger,
    caioQueue,
    jobService,
    jarvisAgent,
    ...(reasoningService ? { reasoningService } : {})
  });
  const shopifyCredentialProvider = new EnvShopifyCredentialProvider({
    shop: env.SHOPIFY_SHOP,
    clientId: env.SHOPIFY_CLIENT_ID,
    clientSecret: env.SHOPIFY_CLIENT_SECRET,
    apiVersion: env.SHOPIFY_ADMIN_API_VERSION,
    logger
  });
  const shopifyAdapter = new ShopifyAdminApiAdapter({
    credentialProvider: shopifyCredentialProvider,
    logger
  });
  const caioWorkflowRunner = new CaioStoreWorkflowRunner({
    logger,
    jobService,
    agent: new CaioAgent(),
    tools: new ShopifyBackedCaioTools({
      shopify: shopifyAdapter,
      logger,
      ...(reasoningService ? { reasoningService } : {})
    }),
    ...(reasoningService ? { reasoningService } : {})
  });
  const rafaelWorkflowDependencies = {
    logger,
    pipelineService,
    jobService,
    agent: new RafaelAgent(),
    ...(reasoningService ? { tools: new AIBackedRafaelTools({ reasoningService }) } : {}),
    ...(reasoningService ? { reasoningService } : {})
  };
  const rafaelWorkflowRunner = new RafaelOpportunityWorkflowRunner(rafaelWorkflowDependencies);

  const caioWorker = new Worker(
    CAIO_QUEUE_NAME,
    async (job) => {
      if (job.name !== CAIO_JOB_NAME) {
        logger.warn('Received unsupported job name', {
          queue: CAIO_QUEUE_NAME,
          jobName: job.name
        });
        return;
      }

      const payload = workflowJobPayloadSchema.parse(job.data);
      const executionLogger = logger.child({
        queue: CAIO_QUEUE_NAME,
        queueJobId: job.id,
        jobId: payload.jobId
      });

      executionLogger.info('Worker picked Caio job');
      const result = await caioWorkflowRunner.run(payload.jobId);

      if (result.status === 'failed') {
        throw new Error(result.errorMessage ?? 'Caio workflow failed');
      }

      executionLogger.info('Caio workflow finished', {
        status: result.status,
        attempt: result.attempt,
        finalStatus: result.finalStatus
      });

      return result;
    },
    {
      connection: redisConnection,
      concurrency: env.WORKER_CONCURRENCY
    },
  );

  const rafaelWorker = new Worker(
    RAFAEL_QUEUE_NAME,
    async (job) => {
      if (job.name !== RAFAEL_JOB_NAME) {
        logger.warn('Received unsupported job name', {
          queue: RAFAEL_QUEUE_NAME,
          jobName: job.name
        });
        return;
      }

      const payload = workflowJobPayloadSchema.parse(job.data);
      const executionLogger = logger.child({
        queue: RAFAEL_QUEUE_NAME,
        queueJobId: job.id,
        jobId: payload.jobId
      });

      executionLogger.info('Worker picked Rafael job');
      const result = await rafaelWorkflowRunner.run(payload.jobId);

      if (result.status === 'failed') {
        throw new Error(result.errorMessage ?? 'Rafael workflow failed');
      }

      executionLogger.info('Rafael workflow finished', {
        status: result.status,
        attempt: result.attempt,
        finalStatus: result.finalStatus
      });

      return result;
    },
    {
      connection: redisConnection,
      concurrency: env.WORKER_CONCURRENCY
    },
  );

  attachWorkerEvents(caioWorker, logger, CAIO_QUEUE_NAME);
  attachWorkerEvents(rafaelWorker, logger, RAFAEL_QUEUE_NAME);

  const shutdown = async (): Promise<void> => {
    await Promise.all([caioWorker.close(), rafaelWorker.close(), caioQueue.close()]);
    await flushSentry();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  logger.info('Workers started', {
    queues: [CAIO_QUEUE_NAME, RAFAEL_QUEUE_NAME],
    concurrency: env.WORKER_CONCURRENCY
  });
};

bootstrap().catch((error) => {
  captureException(error, { service: 'worker', phase: 'bootstrap' });
  const message = error instanceof Error ? error.message : 'Erro desconhecido';
  // eslint-disable-next-line no-console
  console.error(`[worker] Falha no bootstrap: ${message}`);
  process.exit(1);
});
