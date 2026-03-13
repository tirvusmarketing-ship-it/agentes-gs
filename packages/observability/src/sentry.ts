import * as Sentry from '@sentry/node';

export interface SentryConfig {
  dsn?: string;
  environment: string;
  service: string;
  enabled?: boolean;
}

export const initializeSentry = (config: SentryConfig): boolean => {
  if (!config.enabled && !config.dsn) {
    return false;
  }

  if (!config.dsn) {
    return false;
  }

  Sentry.init({
    dsn: config.dsn,
    environment: config.environment,
    release: `${config.service}@0.1.0`
  });

  return true;
};

export const captureException = (error: unknown, context?: Record<string, unknown>): void => {
  Sentry.withScope((scope) => {
    if (context) {
      scope.setExtras(context);
    }

    Sentry.captureException(error);
  });
};

export const flushSentry = async (timeoutMs = 2000): Promise<void> => {
  await Sentry.flush(timeoutMs);
};
