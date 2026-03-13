import { teamRegistryList, type TeamProfile } from '@gsgroup/agents';
import {
  AgentTeam,
  Prisma,
  prisma as defaultPrisma,
  type PrismaClient
} from '@gsgroup/db';
import type { AgentCode, AgentDepartment, TeamCode } from '@gsgroup/schemas';

export interface TeamDefinitionView {
  code: TeamCode;
  displayName: string;
  department: AgentDepartment;
  description: string;
  managerAgentCode: AgentCode | null;
  parentTeamCode: TeamCode | null;
  capabilities: Prisma.JsonValue | null;
  supportedMissionTypes: Prisma.JsonValue | null;
  isOperational: boolean;
  isActive: boolean;
}

export const toDbDepartment = (department: AgentDepartment): AgentTeam => {
  switch (department) {
    case 'executive':
      return AgentTeam.EXECUTIVE;
    case 'creation':
      return AgentTeam.CREATION;
    case 'opportunities':
      return AgentTeam.OPPORTUNITIES;
    case 'paid_media':
      return AgentTeam.PAID_MEDIA;
    case 'finance':
      return AgentTeam.FINANCE;
    case 'post_sales':
      return AgentTeam.POST_SALES;
  }
};

export const toPublicDepartment = (department: AgentTeam): AgentDepartment => {
  switch (department) {
    case AgentTeam.EXECUTIVE:
      return 'executive';
    case AgentTeam.CREATION:
      return 'creation';
    case AgentTeam.OPPORTUNITIES:
      return 'opportunities';
    case AgentTeam.PAID_MEDIA:
      return 'paid_media';
    case AgentTeam.FINANCE:
      return 'finance';
    case AgentTeam.POST_SALES:
      return 'post_sales';
  }
};

const toView = (definition: {
  code: string;
  displayName: string;
  department: AgentTeam;
  description: string;
  managerAgentCode: string | null;
  parentTeamCode: string | null;
  capabilities: Prisma.JsonValue | null;
  supportedMissionTypes: Prisma.JsonValue | null;
  isOperational: boolean;
  isActive: boolean;
}): TeamDefinitionView => ({
  code: definition.code as TeamCode,
  displayName: definition.displayName,
  department: toPublicDepartment(definition.department),
  description: definition.description,
  managerAgentCode: definition.managerAgentCode as AgentCode | null,
  parentTeamCode: definition.parentTeamCode as TeamCode | null,
  capabilities: definition.capabilities,
  supportedMissionTypes: definition.supportedMissionTypes,
  isOperational: definition.isOperational,
  isActive: definition.isActive
});

const toDbCreateInput = (profile: TeamProfile): Prisma.TeamDefinitionUncheckedCreateInput => ({
  code: profile.code,
  displayName: profile.displayName,
  department: toDbDepartment(profile.department),
  description: profile.description,
  ...(profile.parentTeamCode ? { parentTeamCode: profile.parentTeamCode } : {}),
  capabilities: profile.capabilities as unknown as Prisma.InputJsonValue,
  supportedMissionTypes: profile.supportedMissionTypes as unknown as Prisma.InputJsonValue,
  metadata: Prisma.JsonNull,
  isOperational: profile.isOperational,
  isActive: true
});

export class TeamRegistryService {
  constructor(private readonly prismaClient: PrismaClient = defaultPrisma) {}

  async syncDefinitions(): Promise<void> {
    for (const profile of teamRegistryList) {
      await this.prismaClient.teamDefinition.upsert({
        where: {
          code: profile.code
        },
        update: {
          displayName: profile.displayName,
          department: toDbDepartment(profile.department),
          description: profile.description,
          managerAgentCode: null,
          parentTeamCode: profile.parentTeamCode ?? null,
          capabilities: profile.capabilities as unknown as Prisma.InputJsonValue,
          supportedMissionTypes: profile.supportedMissionTypes as unknown as Prisma.InputJsonValue,
          isOperational: profile.isOperational,
          isActive: true
        },
        create: toDbCreateInput(profile)
      });
    }
  }

  async assignManagers(): Promise<void> {
    for (const profile of teamRegistryList) {
      await this.prismaClient.teamDefinition.update({
        where: {
          code: profile.code
        },
        data: {
          managerAgentCode: profile.managerAgentCode ?? null
        }
      });
    }
  }

  async listDefinitions(): Promise<TeamDefinitionView[]> {
    await this.syncDefinitions();

    const definitions = await this.prismaClient.teamDefinition.findMany({
      orderBy: [
        { department: 'asc' },
        { displayName: 'asc' }
      ]
    });

    return definitions.map(toView);
  }
}
