import { missionListFilterSchema } from '@gsgroup/schemas';
import type { MissionService } from '@gsgroup/workflows';
import type { FastifyInstance } from 'fastify';

interface RegisterMissionRoutesDependencies {
  missionService: MissionService;
}

export const registerMissionRoutes = async (
  app: FastifyInstance,
  dependencies: RegisterMissionRoutesDependencies,
): Promise<void> => {
  app.get('/missions', async (request) => {
    const filters = missionListFilterSchema.parse(request.query);
    const [items, summary] = await Promise.all([
      dependencies.missionService.listMissions(filters),
      dependencies.missionService.getMissionsStatusCount({
        ...(filters.teamCode ? { teamCode: filters.teamCode } : {})
      })
    ]);

    return {
      items,
      summary
    };
  });

  app.get('/missions/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const mission = await dependencies.missionService.getMissionDetail(id);

    if (!mission) {
      return reply.status(404).send({
        message: `Missao ${id} nao encontrada.`
      });
    }

    return mission;
  });
};
