import { handoffListFilterSchema, launchCreationFromHandoffSchema } from '@gsgroup/schemas';
import type { PipelineService } from '@gsgroup/workflows';
import type { FastifyInstance } from 'fastify';

interface RegisterHandoffRoutesDependencies {
  pipelineService: PipelineService;
}

export const registerHandoffRoutes = async (
  app: FastifyInstance,
  dependencies: RegisterHandoffRoutesDependencies,
): Promise<void> => {
  app.get('/handoffs', async (request) => {
    const filters = handoffListFilterSchema.parse(request.query);
    const items = await dependencies.pipelineService.listHandoffs(filters);

    return {
      items
    };
  });

  app.get('/handoffs/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const handoff = await dependencies.pipelineService.getHandoffById(id);

    if (!handoff) {
      return reply.status(404).send({
        message: `Handoff ${id} nao encontrado.`
      });
    }

    return handoff;
  });

  app.post('/handoffs/:id/launch-creation', async (request) => {
    const { id } = request.params as { id: string };
    const input = launchCreationFromHandoffSchema.parse(request.body);

    return dependencies.pipelineService.launchCreationFromHandoff(id, input);
  });
};
