import { agentRegistryList, type AgentProfile } from '@gsgroup/agents';
import {
  AgentRunStatus,
  AgentRoleType,
  MissionStatus,
  MissionType,
  Prisma,
  prisma as defaultPrisma,
  type PrismaClient
} from '@gsgroup/db';
import type { AgentCode, AgentDepartment, AgentRole, TeamCode } from '@gsgroup/schemas';
import {
  dbAgentRunStatusToPublic,
  dbMissionStatusToPublic,
  type PublicAgentRunStatus,
  type PublicMissionStatus
} from '../status-mappers';
import {
  TeamRegistryService,
  toDbDepartment,
  toPublicDepartment,
  type TeamDefinitionView
} from './team-registry-service';

const resolveFallbackTeam = (profile: AgentProfile): AgentTeamReferenceView => ({
  code: profile.teamCode,
  displayName: profile.teamCode === 'executive_command'
    ? 'Camada executiva'
    : profile.teamCode === 'creation'
      ? 'Time de criacao'
      : profile.teamCode === 'opportunities'
        ? 'Time de oportunidades'
        : profile.teamCode === 'paid_media'
          ? 'Time de trafego pago'
          : profile.teamCode === 'finance'
            ? 'Time financeiro'
            : 'Time de pos-venda',
  department: profile.department,
  isOperational: profile.teamCode === 'paid_media' || profile.teamCode === 'finance' || profile.teamCode === 'post_sales'
    ? false
    : true
});

export interface AgentTeamReferenceView {
  code: TeamCode;
  displayName: string;
  department: AgentDepartment;
  isOperational: boolean;
}

export interface AgentDefinitionView {
  code: AgentCode;
  displayName: string;
  role: AgentRole;
  department: AgentDepartment;
  teamCode: TeamCode;
  team: AgentTeamReferenceView;
  description: string;
  reportsTo: AgentCode | null;
  capabilities: Prisma.JsonValue | null;
  supportedMissionTypes: Prisma.JsonValue | null;
  isActive: boolean;
}

export type OfficeAgentState = 'idle' | 'running' | 'waiting' | 'failed' | 'completed';

export interface AgentOfficeMissionView {
  id: string;
  title: string;
  type: 'store_creation' | 'store_setup' | 'opportunity_mining' | 'ad_performance_analysis' | 'budget_optimization' | 'financial_review' | 'post_sales_review' | 'operation_support';
  status: PublicMissionStatus;
  teamCode: TeamCode;
  projectName: string | null;
  storeName: string | null;
  visualStatus: 'applied' | 'partial_applied' | 'pending_manual_action' | null;
  visualPendingActions: number | null;
  pendingAssets: number | null;
  visualQualityScore: number | null;
  cloneMode: string | null;
  updatedAt: string;
}

export interface AgentOfficeLatestRunView {
  id: string;
  missionId: string | null;
  jobId: string | null;
  mode: string;
  status: PublicAgentRunStatus;
  aiUsed: boolean;
  aiStatus: 'used' | 'fallback' | 'not_registered';
  aiErrorMessage: string | null;
  confidenceScore: number | null;
  rationaleSummary: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface AgentOfficeView extends AgentDefinitionView {
  directReports: Array<{
    code: AgentCode;
    displayName: string;
    role: AgentRole;
  }>;
  state: OfficeAgentState;
  stateLabel: string;
  stateMessage: string;
  currentMission: AgentOfficeMissionView | null;
  latestRun: AgentOfficeLatestRunView | null;
}

export interface OfficeSnapshotView {
  checkedAt: string;
  teams: TeamDefinitionView[];
  items: AgentOfficeView[];
  summary: Record<OfficeAgentState, number>;
}

const toPublicRole = (role: AgentRoleType): AgentRole => {
  switch (role) {
    case AgentRoleType.EXECUTIVE:
      return 'executive';
    case AgentRoleType.MANAGER:
      return 'manager';
    case AgentRoleType.SPECIALIST:
      return 'specialist';
  }
};

const dbMissionTypeToPublic = (
  value: MissionType,
): AgentOfficeMissionView['type'] => {
  switch (value) {
    case MissionType.STORE_CREATION:
      return 'store_creation';
    case MissionType.STORE_SETUP:
      return 'store_setup';
    case MissionType.OPPORTUNITY_MINING:
      return 'opportunity_mining';
    case MissionType.AD_PERFORMANCE_ANALYSIS:
      return 'ad_performance_analysis';
    case MissionType.BUDGET_OPTIMIZATION:
      return 'budget_optimization';
    case MissionType.FINANCIAL_REVIEW:
      return 'financial_review';
    case MissionType.POST_SALES_REVIEW:
      return 'post_sales_review';
    case MissionType.OPERATION_SUPPORT:
      return 'operation_support';
  }
};

const officeStateLabel: Record<OfficeAgentState, string> = {
  idle: 'Ocioso',
  running: 'Em execucao',
  waiting: 'Aguardando',
  failed: 'Com falha',
  completed: 'Concluido'
};

const isRecord = (value: Prisma.JsonValue | null | undefined): value is Record<string, Prisma.JsonValue> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const getStringValue = (value: Prisma.JsonValue | null | undefined): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null;

const getNumberValue = (value: Prisma.JsonValue | null | undefined): number | null =>
  typeof value === 'number' ? value : null;

const getArrayLength = (value: Prisma.JsonValue | null | undefined): number | null =>
  Array.isArray(value) ? value.length : null;

const collectAiRecords = (
  value: Prisma.JsonValue | null | undefined,
  records: Array<Record<string, Prisma.JsonValue>> = [],
): Array<Record<string, Prisma.JsonValue>> => {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectAiRecords(item, records);
    }

    return records;
  }

  if (!isRecord(value)) {
    return records;
  }

  if (
    typeof value.used === 'boolean' ||
    isRecord(value.trace) ||
    typeof value.promptKey === 'string' ||
    typeof value.modelProfileUsed === 'string'
  ) {
    records.push(value);
  }

  for (const nested of Object.values(value)) {
    collectAiRecords(nested, records);
  }

  return records;
};

const extractAiStatus = (
  value: Prisma.JsonValue | null | undefined,
): AgentOfficeLatestRunView['aiStatus'] | null => {
  const records = collectAiRecords(value);

  if (records.length === 0) {
    return null;
  }

  if (records.some((record) => record.used === true)) {
    return 'used';
  }

  return 'fallback';
};

const extractAiErrorMessage = (value: Prisma.JsonValue | null | undefined): string | null => {
  for (const record of collectAiRecords(value)) {
    const direct = getStringValue(record.errorMessage);
    if (direct) {
      return direct;
    }

    const trace = isRecord(record.trace) ? record.trace : null;
    const traceMessage = getStringValue(trace?.errorMessage);
    if (traceMessage) {
      return traceMessage;
    }
  }

  return null;
};

const extractAiRationaleSummary = (value: Prisma.JsonValue | null | undefined): string | null => {
  for (const record of collectAiRecords(value)) {
    const direct = getStringValue(record.rationaleSummary);
    if (direct) {
      return direct;
    }

    const trace = isRecord(record.trace) ? record.trace : null;
    const traceSummary = getStringValue(trace?.rationaleSummary);
    if (traceSummary) {
      return traceSummary;
    }
  }

  return null;
};

const hasAiUsage = (value: Prisma.JsonValue | null | undefined): boolean => extractAiStatus(value) === 'used';

const extractStoreVisualSnapshot = (
  store:
    | {
        visualBlueprint: Prisma.JsonValue | null;
        qualityAssessment: Prisma.JsonValue | null;
      }
    | null
    | undefined,
): Pick<
  AgentOfficeMissionView,
  'visualStatus' | 'visualPendingActions' | 'pendingAssets' | 'visualQualityScore' | 'cloneMode'
> => {
  const visualBlueprint = isRecord(store?.visualBlueprint) ? store.visualBlueprint : null;
  const visualApplication =
    visualBlueprint && isRecord(visualBlueprint.visualApplication)
      ? visualBlueprint.visualApplication
      : null;
  const visualSummary =
    visualApplication && isRecord(visualApplication.visualApplicationSummary)
      ? visualApplication.visualApplicationSummary
      : null;
  const qualityAssessment = isRecord(store?.qualityAssessment) ? store.qualityAssessment : null;
  const reviewVisualSummary =
    qualityAssessment && isRecord(qualityAssessment.visualSummary)
      ? qualityAssessment.visualSummary
      : null;

  return {
    visualStatus:
      (getStringValue(visualSummary?.status) as AgentOfficeMissionView['visualStatus']) ??
      (getStringValue(reviewVisualSummary?.status) as AgentOfficeMissionView['visualStatus']) ??
      null,
    visualPendingActions:
      getArrayLength(visualApplication?.pendingManualActions) ??
      getNumberValue(reviewVisualSummary?.pending) ??
      null,
    pendingAssets:
      getArrayLength(visualApplication?.pendingAssets) ??
      getNumberValue(reviewVisualSummary?.pendingAssets) ??
      null,
    visualQualityScore:
      getNumberValue(visualSummary?.visualQualityScore) ??
      getNumberValue(reviewVisualSummary?.visualQualityScore) ??
      null,
    cloneMode: getStringValue(visualBlueprint?.cloneMode),
  };
};

const inferMissionTeamCode = (mission: {
  teamCode: string | null;
  managerAgentCode: string;
  assignedAgentCode: string;
}): TeamCode => {
  if (mission.teamCode) {
    return mission.teamCode as TeamCode;
  }

  if (mission.managerAgentCode === 'caio' || mission.assignedAgentCode === 'enzo') {
    return 'creation';
  }

  if (mission.managerAgentCode === 'rafael') {
    return 'opportunities';
  }

  return 'executive_command';
};

const toView = (definition: {
  code: string;
  displayName: string;
  role: AgentRoleType;
  team: {
    code: string;
    displayName: string;
    department: ReturnType<typeof toDbDepartment>;
    isOperational: boolean;
  } | null;
  description: string;
  reportsToCode: string | null;
  capabilities: Prisma.JsonValue | null;
  supportedMissionTypes: Prisma.JsonValue | null;
  isActive: boolean;
}): AgentDefinitionView => {
  const profile = agentRegistryList.find((candidate) => candidate.code === definition.code);
  const team =
    definition.team
      ? {
          code: definition.team.code as TeamCode,
          displayName: definition.team.displayName,
          department: toPublicDepartment(definition.team.department),
          isOperational: definition.team.isOperational
        }
      : profile
        ? resolveFallbackTeam(profile)
        : {
            code: 'executive_command' as TeamCode,
            displayName: 'Camada executiva',
            department: 'executive' as const,
            isOperational: true
          };

  return {
    code: definition.code as AgentCode,
    displayName: definition.displayName,
    role: toPublicRole(definition.role),
    department: team.department,
    teamCode: team.code,
    team,
  description: definition.description,
  reportsTo: definition.reportsToCode as AgentCode | null,
  capabilities: definition.capabilities,
  supportedMissionTypes: definition.supportedMissionTypes,
  isActive: definition.isActive
  };
};

const toDbCreateInput = (profile: AgentProfile): Prisma.AgentDefinitionUncheckedCreateInput => ({
  code: profile.code,
  displayName: profile.displayName,
  role:
    profile.role === 'executive'
      ? 'EXECUTIVE'
      : profile.role === 'manager'
        ? 'MANAGER'
        : 'SPECIALIST',
  team: toDbDepartment(profile.department),
  teamCode: profile.teamCode,
  description: profile.description,
  reportsToCode: profile.reportsTo ?? null,
  capabilities: profile.capabilities as unknown as Prisma.InputJsonValue,
  supportedMissionTypes: profile.supportedMissionTypes as unknown as Prisma.InputJsonValue,
  metadata: Prisma.JsonNull,
  isActive: true
});

export class AgentRegistryService {
  private readonly teamRegistryService: TeamRegistryService;

  constructor(
    private readonly prismaClient: PrismaClient = defaultPrisma,
    teamRegistryService?: TeamRegistryService,
  ) {
    this.teamRegistryService = teamRegistryService ?? new TeamRegistryService(prismaClient);
  }

  async syncDefinitions(): Promise<void> {
    await this.teamRegistryService.syncDefinitions();

    for (const profile of agentRegistryList) {
      await this.prismaClient.agentDefinition.upsert({
        where: {
          code: profile.code
        },
        update: {
          displayName: profile.displayName,
          role:
            profile.role === 'executive'
              ? 'EXECUTIVE'
              : profile.role === 'manager'
                ? 'MANAGER'
                : 'SPECIALIST',
          team: toDbDepartment(profile.department),
          teamCode: profile.teamCode,
          description: profile.description,
          reportsToCode: profile.reportsTo ?? null,
          capabilities: profile.capabilities as unknown as Prisma.InputJsonValue,
          supportedMissionTypes: profile.supportedMissionTypes as unknown as Prisma.InputJsonValue,
          isActive: true
        },
        create: toDbCreateInput(profile)
      });
    }

    await this.teamRegistryService.assignManagers();
  }

  async listDefinitions(): Promise<AgentDefinitionView[]> {
    await this.syncDefinitions();

    const definitions = await this.prismaClient.agentDefinition.findMany({
      include: {
        teamDefinition: {
          select: {
            code: true,
            displayName: true,
            department: true,
            isOperational: true
          }
        }
      },
      orderBy: [
        { teamCode: 'asc' },
        { role: 'asc' },
        { displayName: 'asc' }
      ]
    });

    return definitions.map((definition) =>
      toView({
        ...definition,
        team: definition.teamDefinition
      }),
    );
  }

  async getOfficeSnapshot(): Promise<OfficeSnapshotView> {
    await this.syncDefinitions();

    const [teams, definitions] = await Promise.all([
      this.teamRegistryService.listDefinitions(),
      this.prismaClient.agentDefinition.findMany({
        include: {
          teamDefinition: {
            select: {
              code: true,
              displayName: true,
              department: true,
              isOperational: true
            }
          }
        },
        orderBy: [
          { teamCode: 'asc' },
          { role: 'asc' },
          { displayName: 'asc' }
        ]
      })
    ]);

    const definitionViews = definitions.map((definition) =>
      toView({
        ...definition,
        team: definition.teamDefinition
      }),
    );
    const agentCodes = definitionViews.map((definition) => definition.code);

    const activeMissions = await this.prismaClient.mission.findMany({
      where: {
        status: {
          in: [MissionStatus.QUEUED, MissionStatus.RUNNING, MissionStatus.WAITING_REVIEW]
        }
      },
      orderBy: {
        updatedAt: 'desc'
      },
      include: {
        project: {
          select: {
            name: true
          }
        },
        store: {
          select: {
            name: true,
            visualBlueprint: true,
            qualityAssessment: true
          }
        },
        agentRuns: {
          where: {
            assignedToAgentCode: {
              in: agentCodes
            }
          },
          orderBy: {
            startedAt: 'desc'
          },
          select: {
            assignedToAgentCode: true,
            status: true
          }
        }
      }
    });

    const latestRuns = await this.prismaClient.agentRun.findMany({
      where: {
        assignedToAgentCode: {
          in: agentCodes
        }
      },
      orderBy: {
        startedAt: 'desc'
      },
      select: {
        id: true,
        missionId: true,
        jobId: true,
        mode: true,
        status: true,
        confidenceScore: true,
        evaluation: true,
        outputSnapshot: true,
        startedAt: true,
        finishedAt: true,
        assignedToAgentCode: true
      },
      take: 400
    });

    const latestRunByAgent = new Map<AgentCode, (typeof latestRuns)[number]>();
    for (const run of latestRuns) {
      if (!run.assignedToAgentCode) {
        continue;
      }

      const code = run.assignedToAgentCode as AgentCode;
      if (!latestRunByAgent.has(code)) {
        latestRunByAgent.set(code, run);
      }
    }

    const items = definitionViews.map((definition) => {
      const currentMission = this.resolveCurrentMission(definition.code, activeMissions) ?? null;
      const latestRun = latestRunByAgent.get(definition.code) ?? null;
      const state = this.resolveOfficeAgentState(currentMission, latestRun);
      const currentMissionView = currentMission
        ? (() => {
            const visualSnapshot = extractStoreVisualSnapshot(currentMission.store);

            return {
              id: currentMission.id,
              title: currentMission.title,
              type: dbMissionTypeToPublic(currentMission.type),
              status: dbMissionStatusToPublic(currentMission.status),
              teamCode: inferMissionTeamCode(currentMission),
              projectName: currentMission.project?.name ?? null,
              storeName: currentMission.store?.name ?? null,
              ...visualSnapshot,
              updatedAt: currentMission.updatedAt.toISOString()
            };
          })()
        : null;
      const latestRunAiStatus = latestRun
        ? extractAiStatus(latestRun.evaluation) ??
          extractAiStatus(latestRun.outputSnapshot) ??
          'not_registered'
        : 'not_registered';

      return {
        ...definition,
        directReports: definitionViews
          .filter((candidate) => candidate.reportsTo === definition.code)
          .map((candidate) => ({
            code: candidate.code,
            displayName: candidate.displayName,
            role: candidate.role
          })),
        state,
        stateLabel: officeStateLabel[state],
        stateMessage: this.buildStateMessage(definition, state, currentMissionView),
        currentMission: currentMissionView,
        latestRun: latestRun
          ? {
              id: latestRun.id,
              missionId: latestRun.missionId,
              jobId: latestRun.jobId,
              mode: latestRun.mode,
              status: dbAgentRunStatusToPublic(latestRun.status),
              aiUsed: hasAiUsage(latestRun.evaluation) || hasAiUsage(latestRun.outputSnapshot),
              aiStatus: latestRunAiStatus,
              aiErrorMessage:
                extractAiErrorMessage(latestRun.evaluation) ??
                extractAiErrorMessage(latestRun.outputSnapshot),
              confidenceScore: latestRun.confidenceScore,
              rationaleSummary:
                extractAiRationaleSummary(latestRun.evaluation) ??
                extractAiRationaleSummary(latestRun.outputSnapshot),
              startedAt: latestRun.startedAt.toISOString(),
              finishedAt: latestRun.finishedAt ? latestRun.finishedAt.toISOString() : null
            }
          : null
      } satisfies AgentOfficeView;
    });

    const summary: Record<OfficeAgentState, number> = {
      idle: 0,
      running: 0,
      waiting: 0,
      failed: 0,
      completed: 0
    };

    for (const item of items) {
      summary[item.state] += 1;
    }

    return {
      checkedAt: new Date().toISOString(),
      teams,
      items,
      summary
    };
  }

  private resolveCurrentMission(
    agentCode: AgentCode,
    missions: Array<{
      id: string;
      title: string;
      type: MissionType;
      status: MissionStatus;
      teamCode: string | null;
      updatedAt: Date;
      project: { name: string } | null;
      store:
        | {
            name: string;
            visualBlueprint: Prisma.JsonValue | null;
            qualityAssessment: Prisma.JsonValue | null;
          }
        | null;
      executiveAgentCode: string;
      managerAgentCode: string;
      assignedAgentCode: string;
      agentRuns: Array<{
        assignedToAgentCode: string | null;
        status: AgentRunStatus;
      }>;
    }>,
  ) {
    const relevant = missions.filter(
      (mission) =>
        mission.executiveAgentCode === agentCode ||
        mission.managerAgentCode === agentCode ||
        mission.assignedAgentCode === agentCode ||
        mission.agentRuns.some((run) => run.assignedToAgentCode === agentCode),
    );

    return relevant.sort((left, right) => {
      const weight = (status: MissionStatus): number => {
        switch (status) {
          case MissionStatus.RUNNING:
            return 0;
          case MissionStatus.WAITING_REVIEW:
            return 1;
          case MissionStatus.QUEUED:
            return 2;
          default:
            return 3;
        }
      };

      return weight(left.status) - weight(right.status) || right.updatedAt.getTime() - left.updatedAt.getTime();
    })[0];
  }

  private resolveOfficeAgentState(
    currentMission:
      | {
          status: MissionStatus;
        }
      | null,
    latestRun:
      | {
          status: AgentRunStatus;
        }
      | null,
  ): OfficeAgentState {
    if (currentMission) {
      if (currentMission.status === MissionStatus.RUNNING) {
        return 'running';
      }

      if (
        currentMission.status === MissionStatus.QUEUED ||
        currentMission.status === MissionStatus.WAITING_REVIEW
      ) {
        return 'waiting';
      }
    }

    if (latestRun?.status === AgentRunStatus.FAILED) {
      return 'failed';
    }

    if (latestRun?.status === AgentRunStatus.COMPLETED) {
      return 'completed';
    }

    if (latestRun?.status === AgentRunStatus.STARTED) {
      return 'running';
    }

    return 'idle';
  }

  private buildStateMessage(
    definition: AgentDefinitionView,
    state: OfficeAgentState,
    currentMission: AgentOfficeMissionView | null,
  ): string {
    if (!currentMission) {
      if (state === 'completed') {
        return 'Sem missao ativa. Ultima atuacao concluida.';
      }

      if (state === 'failed') {
        return 'Sem missao ativa. Ultima atuacao terminou com falha.';
      }

      return 'Sem missao ativa no momento.';
    }

    if (state === 'running') {
      if (definition.role === 'executive') {
        return `Supervisionando ${currentMission.title}.`;
      }

      if (definition.role === 'manager') {
        return `Gerenciando ${currentMission.title}.`;
      }

      return `Atuando em ${currentMission.title}.`;
    }

    if (state === 'waiting') {
      return `${currentMission.title} aguardando proxima transicao ou revisao.`;
    }

    if (state === 'failed') {
      return `Ultima execucao ligada a ${currentMission.title} terminou com falha.`;
    }

    return `Atuacao recente vinculada a ${currentMission.title} foi concluida.`;
  }
}
