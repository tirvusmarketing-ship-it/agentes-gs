import type { PipelineService } from '@gsgroup/workflows';
import type { FastifyInstance } from 'fastify';

interface RegisterPipelineRoutesDependencies {
  pipelineService: PipelineService;
}

export const registerPipelineRoutes = async (
  app: FastifyInstance,
  dependencies: RegisterPipelineRoutesDependencies,
): Promise<void> => {
  app.get('/pipeline/summary', async () => {
    return dependencies.pipelineService.getPipelineSummary();
  });
};
