export type LogMetadata = Record<string, unknown>;

export interface StructuredLogger {
  debug(message: string, metadata?: LogMetadata): void;
  info(message: string, metadata?: LogMetadata): void;
  warn(message: string, metadata?: LogMetadata): void;
  error(message: string, metadata?: LogMetadata): void;
  child(bindings: LogMetadata): StructuredLogger;
}

export class NoopLogger implements StructuredLogger {
  debug(_message: string, _metadata?: LogMetadata): void {}
  info(_message: string, _metadata?: LogMetadata): void {}
  warn(_message: string, _metadata?: LogMetadata): void {}
  error(_message: string, _metadata?: LogMetadata): void {}
  child(_bindings: LogMetadata): StructuredLogger {
    return this;
  }
}
