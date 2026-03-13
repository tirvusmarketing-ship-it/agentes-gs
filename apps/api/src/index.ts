import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMonorepoEnv } from '@gsgroup/core';
import { getApiEnvWarnings, loadApiEnv } from './env';
import { buildServer } from './server';

const apiAppRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspaceRoot = resolve(apiAppRoot, '../..');
const envLoadResult = loadMonorepoEnv({
  appRootDir: apiAppRoot,
  workspaceRootDir: workspaceRoot
});

if (envLoadResult.loadedFiles.length === 0) {
  // eslint-disable-next-line no-console
  console.warn(
    `[api] No .env file found. Searched: ${envLoadResult.searchedFiles.join(', ')}`
  );
}

const bootstrap = async (): Promise<void> => {
  const env = loadApiEnv();
  const envWarnings = getApiEnvWarnings(env);
  const { app, close, logger, infrastructureHealthService } = await buildServer(env);

  await app.listen({
    port: env.API_PORT,
    host: '0.0.0.0'
  });

  if (envWarnings.length > 0) {
    logger.warn('Configuracao de DATABASE_URL fora do padrao recomendado', {
      issues: envWarnings
    });
  }

  const startupHealth = await infrastructureHealthService.getDetailedHealth();
  logger.info('API iniciada', {
    port: env.API_PORT,
    environment: env.NODE_ENV,
    status: startupHealth.status,
    database: startupHealth.components.database.status,
    redis: startupHealth.components.redis.status,
    queue: startupHealth.components.queue.status,
    worker: startupHealth.components.worker.status
  });

  const shutdown = async (): Promise<void> => {
    await close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
};

bootstrap().catch((error) => {
  // eslint-disable-next-line no-console
  console.error(error);
  process.exit(1);
});
