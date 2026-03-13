import type { AgentRegistryService } from '@gsgroup/workflows';
import type { FastifyInstance } from 'fastify';

interface RegisterAgentRoutesDependencies {
  agentRegistryService: AgentRegistryService;
}

export const registerAgentRoutes = async (
  app: FastifyInstance,
  dependencies: RegisterAgentRoutesDependencies,
): Promise<void> => {
  app.get('/agents', async () => {
    return {
      items: await dependencies.agentRegistryService.listDefinitions()
    };
  });

  app.get('/agents/office', async () => {
    return dependencies.agentRegistryService.getOfficeSnapshot();
  });
};
