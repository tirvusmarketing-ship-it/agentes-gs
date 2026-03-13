import type { StructuredLogger } from '@gsgroup/core';
import { prisma, type PrismaClient } from '@gsgroup/db';
import type { CaioQueuePayload, WorkflowJobPayload } from '@gsgroup/schemas';
import type { Queue } from 'bullmq';

export type InfraStatus = 'healthy' | 'degraded' | 'unavailable';

export interface InfraComponentHealth {
  status: InfraStatus;
  message: string;
  latencyMs: number;
  details?: Record<string, unknown>;
}

export interface DetailedHealthReport {
  service: 'api';
  status: InfraStatus;
  checkedAt: string;
  components: {
    api: InfraComponentHealth;
    database: InfraComponentHealth;
    redis: InfraComponentHealth;
    queue: InfraComponentHealth;
    worker: InfraComponentHealth;
  };
}

export interface JobCreationReadiness {
  ready: boolean;
  blockingComponents: Array<'database' | 'redis' | 'queue'>;
  report: DetailedHealthReport;
}

interface Dependencies {
  queues: Array<Queue<CaioQueuePayload> | Queue<WorkflowJobPayload>>;
  logger: StructuredLogger;
  prismaClient?: PrismaClient;
}

const HEALTH_PROBE_TIMEOUT_MS = 2000;
const HEALTH_QUEUE_STATS_TIMEOUT_MS = 3000;

const nowIso = (): string => new Date().toISOString();

const elapsedMs = (startMs: number): number => Date.now() - startMs;

const getErrorDetails = (error: unknown): Record<string, unknown> => {
  if (error instanceof Error) {
    const nodeError = error as NodeJS.ErrnoException;
    return {
      error: error.name,
      message: error.message,
      ...(nodeError.code ? { code: nodeError.code } : {})
    };
  }

  return {
    error: 'UnknownError',
    message: 'Erro desconhecido'
  };
};

export class InfrastructureHealthService {
  private readonly queues: Array<Queue<CaioQueuePayload> | Queue<WorkflowJobPayload>>;
  private readonly logger: StructuredLogger;
  private readonly prismaClient: PrismaClient;

  constructor(dependencies: Dependencies) {
    this.queues = dependencies.queues;
    this.logger = dependencies.logger.child({ component: 'infra_health' });
    this.prismaClient = dependencies.prismaClient ?? prisma;
  }

  async getDetailedHealth(): Promise<DetailedHealthReport> {
    const [database, redis] = await Promise.all([this.checkDatabase(), this.checkRedis()]);
    const [queue, worker] = await this.checkQueueAndWorker();

    const components = {
      api: {
        status: 'healthy',
        message: 'API online',
        latencyMs: 0
      } satisfies InfraComponentHealth,
      database,
      redis,
      queue,
      worker
    };

    const status = this.computeOverallStatus(components);

    return {
      service: 'api',
      status,
      checkedAt: nowIso(),
      components
    };
  }

  async getJobCreationReadiness(): Promise<JobCreationReadiness> {
    const report = await this.getDetailedHealth();
    const blockingComponents = (['database', 'redis', 'queue'] as const).filter(
      (component) => report.components[component].status !== 'healthy',
    );

    return {
      ready: blockingComponents.length === 0,
      blockingComponents,
      report
    };
  }

  private computeOverallStatus(report: DetailedHealthReport['components']): InfraStatus {
    const hardUnavailable = ['database', 'redis', 'queue'].some(
      (component) => report[component as 'database' | 'redis' | 'queue'].status === 'unavailable',
    );

    if (hardUnavailable) {
      return 'unavailable';
    }

    const hasDegraded = Object.values(report).some((component) => component.status !== 'healthy');
    if (hasDegraded) {
      return 'degraded';
    }

    return 'healthy';
  }

  private async withTimeout<T>(
    promise: Promise<T>,
    timeoutMs: number,
    timeoutMessage: string,
  ): Promise<T> {
    let timeoutHandle: NodeJS.Timeout | null = null;

    try {
      return await Promise.race([
        promise,
        new Promise<T>((_resolve, reject) => {
          timeoutHandle = setTimeout(() => {
            reject(new Error(timeoutMessage));
          }, timeoutMs);
        })
      ]);
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
    }
  }

  private async checkDatabase(): Promise<InfraComponentHealth> {
    const startedAt = Date.now();

    try {
      const probeQuery = this.prismaClient.$queryRaw`SELECT 1` as Promise<unknown>;
      await this.withTimeout(
        probeQuery,
        HEALTH_PROBE_TIMEOUT_MS,
        'Timeout ao verificar conexao com banco de dados.',
      );

      return {
        status: 'healthy',
        message: 'Banco de dados conectado',
        latencyMs: elapsedMs(startedAt)
      };
    } catch (error) {
      const details = getErrorDetails(error);
      this.logger.error('Database health probe failed', details);
      return {
        status: 'unavailable',
        message: 'Banco de dados indisponivel',
        latencyMs: elapsedMs(startedAt),
        details
      };
    }
  }

  private async checkRedis(): Promise<InfraComponentHealth> {
    const startedAt = Date.now();
    const primaryQueue = this.queues[0];

    if (!primaryQueue) {
      return {
        status: 'unavailable',
        message: 'Nenhuma fila configurada para validar Redis',
        latencyMs: elapsedMs(startedAt)
      };
    }

    try {
      const client = await this.withTimeout(
        primaryQueue.client,
        HEALTH_PROBE_TIMEOUT_MS,
        'Timeout ao conectar no Redis.',
      );

      const response = await this.withTimeout(
        client.ping(),
        HEALTH_PROBE_TIMEOUT_MS,
        'Timeout ao executar ping no Redis.',
      );

      if (response !== 'PONG') {
        throw new Error(`Unexpected Redis ping response: ${response}`);
      }

      return {
        status: 'healthy',
        message: 'Redis conectado',
        latencyMs: elapsedMs(startedAt)
      };
    } catch (error) {
      const details = getErrorDetails(error);
      this.logger.error('Redis health probe failed', details);
      return {
        status: 'unavailable',
        message: 'Redis indisponivel',
        latencyMs: elapsedMs(startedAt),
        details
      };
    }
  }

  private async checkQueueAndWorker(): Promise<[InfraComponentHealth, InfraComponentHealth]> {
    const startedAt = Date.now();

    try {
      await this.withTimeout(
        Promise.all(this.queues.map((queue) => queue.waitUntilReady())),
        HEALTH_PROBE_TIMEOUT_MS,
        'Timeout ao inicializar filas BullMQ.',
      );

      const queueMetrics = await this.withTimeout(
        Promise.all(
          this.queues.map(async (queue) => {
            const [counts, workersCount] = await Promise.all([
              queue.getJobCounts('waiting', 'active', 'delayed', 'failed', 'completed'),
              queue.getWorkersCount()
            ]);

            return {
              queueName: queue.name,
              counts,
              workersCount
            };
          }),
        ),
        HEALTH_QUEUE_STATS_TIMEOUT_MS,
        'Timeout ao consultar estado das filas BullMQ.',
      );

      const totals = queueMetrics.reduce(
        (accumulator, item) => ({
          waiting: accumulator.waiting + (item.counts.waiting ?? 0),
          active: accumulator.active + (item.counts.active ?? 0),
          delayed: accumulator.delayed + (item.counts.delayed ?? 0),
          failed: accumulator.failed + (item.counts.failed ?? 0),
          completed: accumulator.completed + (item.counts.completed ?? 0),
          workers: accumulator.workers + item.workersCount
        }),
        {
          waiting: 0,
          active: 0,
          delayed: 0,
          failed: 0,
          completed: 0,
          workers: 0
        },
      );

      const queueHealth: InfraComponentHealth = {
        status: 'healthy',
        message: 'Filas BullMQ conectadas',
        latencyMs: elapsedMs(startedAt),
        details: {
          waiting: totals.waiting,
          active: totals.active,
          delayed: totals.delayed,
          failed: totals.failed,
          completed: totals.completed,
          queues: queueMetrics.map((item) => ({
            name: item.queueName,
            workers: item.workersCount,
            counts: item.counts
          }))
        }
      };

      const workerHealth: InfraComponentHealth =
        totals.workers > 0
          ? {
              status: 'healthy',
              message: 'Worker ativo nas filas',
              latencyMs: elapsedMs(startedAt),
              details: {
                workers: totals.workers
              }
            }
          : {
              status: 'degraded',
              message: 'Nenhum worker ativo nas filas',
              latencyMs: elapsedMs(startedAt),
              details: {
                workers: totals.workers
              }
            };

      return [queueHealth, workerHealth];
    } catch (error) {
      const details = getErrorDetails(error);
      this.logger.error('Queue health probe failed', details);
      return [
        {
          status: 'unavailable',
          message: 'Filas BullMQ indisponiveis',
          latencyMs: elapsedMs(startedAt),
          details
        },
        {
          status: 'unavailable',
          message: 'Nao foi possivel verificar worker',
          latencyMs: elapsedMs(startedAt),
          details
        }
      ];
    }
  }
}
