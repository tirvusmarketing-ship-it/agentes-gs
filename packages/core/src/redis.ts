const DEFAULT_REDIS_PORT = 6379;

export interface RedisConnectionConfig {
  host: string;
  port: number;
  password?: string;
  db?: number;
  tls?: Record<string, never>;
}

export interface RedisEnvLike {
  REDIS_URL?: string | undefined;
  REDIS_HOST?: string | undefined;
  REDIS_PORT?: number | undefined;
  REDIS_PASSWORD?: string | undefined;
}

const parseDbFromPathname = (pathname: string): number | undefined => {
  if (!pathname || pathname === '/') {
    return undefined;
  }

  const parsed = Number(pathname.replace(/^\//, ''));
  if (!Number.isInteger(parsed) || parsed < 0) {
    return undefined;
  }

  return parsed;
};

export const resolveRedisConnectionConfig = (env: RedisEnvLike): RedisConnectionConfig => {
  if (env.REDIS_URL) {
    let url: URL;
    try {
      url = new URL(env.REDIS_URL);
    } catch {
      throw new Error('REDIS_URL invalida. Use um valor como redis://localhost:6379.');
    }

    if (url.protocol !== 'redis:' && url.protocol !== 'rediss:') {
      throw new Error('REDIS_URL deve usar protocolo redis:// ou rediss://.');
    }

    const port = url.port ? Number(url.port) : DEFAULT_REDIS_PORT;
    if (!Number.isInteger(port) || port <= 0) {
      throw new Error('REDIS_URL contem porta invalida.');
    }

    const config: RedisConnectionConfig = {
      host: url.hostname,
      port
    };

    const passwordFromUrl = url.password ? decodeURIComponent(url.password) : undefined;
    const password = passwordFromUrl ?? env.REDIS_PASSWORD;
    if (password) {
      config.password = password;
    }

    const db = parseDbFromPathname(url.pathname);
    if (db !== undefined) {
      config.db = db;
    }

    if (url.protocol === 'rediss:') {
      config.tls = {};
    }

    return config;
  }

  if (!env.REDIS_HOST) {
    throw new Error('Informe REDIS_URL ou REDIS_HOST para conectar ao Redis.');
  }

  const config: RedisConnectionConfig = {
    host: env.REDIS_HOST,
    port: env.REDIS_PORT ?? DEFAULT_REDIS_PORT
  };

  if (env.REDIS_PASSWORD) {
    config.password = env.REDIS_PASSWORD;
  }

  return config;
};
