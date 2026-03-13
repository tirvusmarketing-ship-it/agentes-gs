import type { TeamRegistryService } from '@gsgroup/workflows';
import type { FastifyInstance } from 'fastify';

interface RegisterTeamRoutesDependencies {
  teamRegistryService: TeamRegistryService;
}

export const registerTeamRoutes = async (
  app: FastifyInstance,
  dependencies: RegisterTeamRoutesDependencies,
): Promise<void> => {
  app.get('/teams', async () => {
    return {
      items: await dependencies.teamRegistryService.listDefinitions()
    };
  });
};
