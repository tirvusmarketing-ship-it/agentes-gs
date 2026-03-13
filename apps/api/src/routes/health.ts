import type { FastifyInstance } from 'fastify';
import type { InfrastructureHealthService } from '../services/infrastructure-health-service';

interface RegisterHealthRoutesDependencies {
  infrastructureHealthService: InfrastructureHealthService;
}

export const registerHealthRoutes = async (
  app: FastifyInstance,
  dependencies: RegisterHealthRoutesDependencies,
): Promise<void> => {
  app.get('/health', async () => {
    const report = await dependencies.infrastructureHealthService.getDetailedHealth();
    return {
      service: report.service,
      status: report.status,
      checkedAt: report.checkedAt
    };
  });

  app.get('/health/detailed', async () => {
    return dependencies.infrastructureHealthService.getDetailedHealth();
  });
};
