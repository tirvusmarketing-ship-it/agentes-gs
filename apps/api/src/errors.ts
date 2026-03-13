type InfraComponent = 'database' | 'redis' | 'queue' | 'unknown';

export interface ClassifiedInfraError {
  component: InfraComponent;
  message: string;
}

const normalizeMessage = (message: string): string => message.toLowerCase();

export const classifyInfrastructureError = (error: unknown): ClassifiedInfraError | null => {
  if (!(error instanceof Error)) {
    return null;
  }

  const nodeError = error as NodeJS.ErrnoException;
  const message = normalizeMessage(error.message);

  if (
    nodeError.code === 'ECONNREFUSED' ||
    message.includes('redis') ||
    message.includes('queue') ||
    message.includes('max retries per request')
  ) {
    return {
      component: message.includes('queue') ? 'queue' : 'redis',
      message: 'Fila/Redis indisponivel'
    };
  }

  if (
    message.includes("can't reach database server") ||
    message.includes('p1001') ||
    message.includes('database') ||
    message.includes('connection pool')
  ) {
    return {
      component: 'database',
      message: 'Banco de dados indisponivel'
    };
  }

  return null;
};
