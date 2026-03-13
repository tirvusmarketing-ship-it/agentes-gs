import pino, { type Logger as PinoLogger } from 'pino';
import type { LogMetadata, StructuredLogger } from '@gsgroup/core';

class PinoStructuredLogger implements StructuredLogger {
  constructor(private readonly logger: PinoLogger) {}

  debug(message: string, metadata?: LogMetadata): void {
    this.log('debug', message, metadata);
  }

  info(message: string, metadata?: LogMetadata): void {
    this.log('info', message, metadata);
  }

  warn(message: string, metadata?: LogMetadata): void {
    this.log('warn', message, metadata);
  }

  error(message: string, metadata?: LogMetadata): void {
    this.log('error', message, metadata);
  }

  child(bindings: LogMetadata): StructuredLogger {
    return new PinoStructuredLogger(this.logger.child(bindings));
  }

  private log(level: 'debug' | 'info' | 'warn' | 'error', message: string, metadata?: LogMetadata): void {
    if (metadata) {
      this.logger[level](metadata, message);
      return;
    }

    this.logger[level](message);
  }
}

export interface LoggerConfig {
  service: string;
  environment: string;
  level?: 'debug' | 'info' | 'warn' | 'error';
}

export const createLogger = (config: LoggerConfig): StructuredLogger => {
  const logger = pino({
    level: config.level ?? (config.environment === 'production' ? 'info' : 'debug'),
    base: {
      service: config.service,
      environment: config.environment
    }
  });

  return new PinoStructuredLogger(logger);
};
