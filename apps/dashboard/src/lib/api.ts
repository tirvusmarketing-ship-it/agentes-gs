import type { CreateCaioJobRequest, OpportunityMiningRequest } from '@gsgroup/schemas';

type JobStatus = 'queued' | 'running' | 'waiting_review' | 'completed' | 'failed' | 'cancelled';
type StepStatus = 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
type AgentRunStatus = 'started' | 'completed' | 'failed';
type AgentHierarchyRole = 'executive' | 'manager' | 'specialist';
type AgentDepartment =
  | 'executive'
  | 'creation'
  | 'opportunities'
  | 'paid_media'
  | 'finance'
  | 'post_sales';
type InfraStatus = 'healthy' | 'degraded' | 'unavailable';
const API_REQUEST_TIMEOUT_MS = 6000;

const normalizeApiBaseUrl = (): string => {
  const rawValue =
    process.env.NEXT_PUBLIC_API_URL ??
    process.env.NEXT_PUBLIC_API_BASE_URL ??
    'http://localhost:4000';

  try {
    const parsed = new URL(rawValue);
    const baseUrl = `${parsed.origin}${parsed.pathname === '/' ? '' : parsed.pathname}`;
    return baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
  } catch {
    throw new Error(
      `NEXT_PUBLIC_API_URL invalida: "${rawValue}". Use uma URL absoluta (ex: http://localhost:4000).`,
    );
  }
};

export const DASHBOARD_API_BASE_URL = normalizeApiBaseUrl();

export class DashboardApiOfflineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DashboardApiOfflineError';
  }
}

export class DashboardApiRequestError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'DashboardApiRequestError';
  }
}

export interface DashboardJobSummary {
  id: string;
  status: JobStatus;
  agent: string;
  mode: string;
  attempts: {
    current: number;
    max: number;
  };
  project: {
    id: string;
    name: string;
    slug: string;
  } | null;
  store: {
    id: string;
    name: string;
    slug: string;
    status: string;
  } | null;
  mission: {
    id: string;
    title: string;
    type: string;
    status: string;
    teamCode: string;
    executiveAgentCode: string;
    managerAgentCode: string;
    assignedAgentCode: string;
  } | null;
  delegation: {
    delegatedByAgentCode: string | null;
    assignedToAgentCode: string | null;
    supervisedByAgentCode: string | null;
  };
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface DashboardJobListResponse {
  items: DashboardJobSummary[];
  summary: Record<JobStatus, number>;
}

export interface DashboardJobDetail extends DashboardJobSummary {
  payload: Record<string, unknown>;
  result: Record<string, unknown> | null;
  errorMessage: string | null;
  steps: Array<{
    id: string;
    stepKey: string;
    stepName: string;
    sequence: number;
    attempt: number;
    status: StepStatus;
    input: Record<string, unknown> | null;
    output: Record<string, unknown> | null;
    errorMessage: string | null;
    startedAt: string | null;
    finishedAt: string | null;
    createdAt: string;
  }>;
  agentRuns: Array<{
    id: string;
    parentRunId: string | null;
    missionId: string | null;
    attempt: number;
    agentName: string;
    agentRole: AgentHierarchyRole | null;
    delegatedByAgentCode: string | null;
    assignedToAgentCode: string | null;
    supervisedByAgentCode: string | null;
    agentVersion: string;
    mode: string;
    status: AgentRunStatus;
    confidenceScore: number | null;
    qualityScore: number | null;
    escalationRequired: boolean;
    humanReviewRequired: boolean;
    evaluation: Record<string, unknown> | null;
    inputSnapshot: Record<string, unknown>;
    outputSnapshot: Record<string, unknown> | null;
    errorMessage: string | null;
    startedAt: string;
    finishedAt: string | null;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    actorType: string;
    actorUserId: string | null;
    entityType: string;
    entityId: string;
    metadata: Record<string, unknown> | null;
    createdAt: string;
  }>;
}

export interface DashboardHealthSummary {
  service: 'api';
  status: InfraStatus;
  checkedAt: string;
}

export interface DashboardHealthDetailed extends DashboardHealthSummary {
  components: {
    api: HealthComponent;
    database: HealthComponent;
    redis: HealthComponent;
    queue: HealthComponent;
    worker: HealthComponent;
  };
}

export interface DashboardMissionSummary {
  id: string;
  title: string;
  summary: string | null;
  type: string;
  status: JobStatus;
  confidenceScore: number | null;
  qualityScore: number | null;
  escalationRequired: boolean;
  humanReviewRequired: boolean;
  team: {
    code: string;
    displayName: string;
    department: AgentDepartment;
    isOperational: boolean;
  };
  executiveAgent: {
    code: string;
    displayName: string;
    role: AgentHierarchyRole;
  };
  managerAgent: {
    code: string;
    displayName: string;
    role: AgentHierarchyRole;
  };
  assignedAgent: {
    code: string;
    displayName: string;
    role: AgentHierarchyRole;
  };
  project: {
    id: string;
    name: string;
    slug: string;
  } | null;
  store: {
    id: string;
    name: string;
    slug: string;
    status: string;
  } | null;
  jobsCount: number;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface DashboardMissionListResponse {
  items: DashboardMissionSummary[];
  summary: Record<JobStatus, number>;
}

export interface DashboardMissionDetail extends DashboardMissionSummary {
  context: Record<string, unknown>;
  result: Record<string, unknown> | null;
  errorMessage: string | null;
  evaluation: Record<string, unknown> | null;
  jobs: Array<{
    id: string;
    status: JobStatus;
    agent: string;
    mode: string;
    teamCode: string | null;
    assignedToAgentCode: string | null;
    delegatedByAgentCode: string | null;
    supervisedByAgentCode: string | null;
    createdAt: string;
    updatedAt: string;
    startedAt: string | null;
    finishedAt: string | null;
  }>;
  agentRuns: Array<{
    id: string;
    parentRunId: string | null;
    agentName: string;
    agentRole: AgentHierarchyRole | null;
    teamCode: string | null;
    delegatedByAgentCode: string | null;
    assignedToAgentCode: string | null;
    supervisedByAgentCode: string | null;
    status: AgentRunStatus;
    startedAt: string;
    finishedAt: string | null;
    errorMessage: string | null;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    metadata: Record<string, unknown> | null;
    createdAt: string;
  }>;
  outgoingHandoffs: DashboardMissionHandoff[];
  incomingHandoffs: DashboardMissionHandoff[];
}

export interface DashboardMissionHandoff {
  id: string;
  status: 'ready' | 'approval_required' | 'auto_routed' | 'consumed' | 'rejected' | 'blocked';
  handoffType: string;
  sourceMissionId: string;
  sourceJobId: string | null;
  targetMissionId: string | null;
  sourceTeamCode: string;
  targetTeamCode: string;
  createdByAgentCode: string;
  targetManagerAgentCode: string | null;
  confidenceScore: number | null;
  qualityScore: number | null;
  opportunityScore: number | null;
  escalationRequired: boolean;
  humanReviewRequired: boolean;
  summary: string | null;
  approvalReason: string | null;
  rejectionReason: string | null;
  payload: Record<string, unknown>;
  sourceMissionTitle: string | null;
  targetMissionTitle: string | null;
  createdAt: string;
  updatedAt: string;
  consumedAt: string | null;
}

export interface DashboardPipelineSummary {
  checkedAt: string;
  opportunities: {
    completed: number;
    running: number;
  };
  creation: {
    running: number;
    waitingReview: number;
  };
  handoffs: {
    total: number;
    autoRouted: number;
    manualConsumed: number;
    approvalRequired: number;
    blocked: number;
    convertedToCreation: number;
  };
  approvals: {
    pending: number;
  };
  bottlenecks: string[];
}

export interface DashboardAgentDefinition {
  code: string;
  displayName: string;
  role: AgentHierarchyRole;
  department: AgentDepartment;
  teamCode: string;
  team: {
    code: string;
    displayName: string;
    department: AgentDepartment;
    isOperational: boolean;
  };
  description: string;
  reportsTo: string | null;
  capabilities: unknown;
  supportedMissionTypes: unknown;
  isActive: boolean;
}

export type DashboardOfficeAgentState = 'idle' | 'running' | 'waiting' | 'failed' | 'completed';

export interface DashboardOfficeAgentSnapshot extends DashboardAgentDefinition {
  directReports: Array<{
    code: string;
    displayName: string;
    role: AgentHierarchyRole;
  }>;
  state: DashboardOfficeAgentState;
  stateLabel: string;
  stateMessage: string;
  currentMission: {
    id: string;
    title: string;
    type: string;
    status: JobStatus;
    teamCode: string;
    projectName: string | null;
    storeName: string | null;
    visualStatus: 'applied' | 'partial_applied' | 'pending_manual_action' | null;
    visualPendingActions: number | null;
    pendingAssets: number | null;
    visualQualityScore: number | null;
    cloneMode: string | null;
    updatedAt: string;
  } | null;
  latestRun: {
    id: string;
    missionId: string | null;
    jobId: string | null;
    mode: string;
    status: AgentRunStatus;
    aiUsed: boolean;
    aiStatus: 'used' | 'fallback' | 'not_registered';
    aiErrorMessage: string | null;
    confidenceScore: number | null;
    rationaleSummary: string | null;
    startedAt: string;
    finishedAt: string | null;
  } | null;
}

export interface DashboardOfficeSnapshot {
  checkedAt: string;
  teams: DashboardTeamDefinition[];
  items: DashboardOfficeAgentSnapshot[];
  summary: Record<DashboardOfficeAgentState, number>;
}

export interface DashboardTeamDefinition {
  code: string;
  displayName: string;
  department: AgentDepartment;
  description: string;
  managerAgentCode: string | null;
  parentTeamCode: string | null;
  capabilities: unknown;
  supportedMissionTypes: unknown;
  isOperational: boolean;
  isActive: boolean;
}

export type DashboardShopifyConnectionStatus =
  | 'connected'
  | 'not_configured'
  | 'authentication_failed'
  | 'request_failed';

export interface DashboardShopifyConnection {
  connected: boolean;
  status: DashboardShopifyConnectionStatus;
  errorCode: string | null;
  checkedAt: string;
  message: string;
  apiVersion: string | null;
  shop: {
    storeId: string | null;
    configuredShop: string | null;
    name: string | null;
    myshopifyDomain: string | null;
  };
}

interface HealthComponent {
  status: InfraStatus;
  message: string;
  latencyMs: number;
  details?: Record<string, unknown>;
}

export interface CreateCaioJobResponse {
  missionId: string;
  missionStatus: JobStatus;
  jobId: string;
  status: JobStatus;
}

export type CreateRafaelJobResponse = CreateCaioJobResponse;

export interface DashboardJobCreationInfraState {
  apiAvailable: boolean;
  creationAvailable: boolean;
  message: string;
  summary: DashboardHealthSummary | null;
  detailed: DashboardHealthDetailed | null;
}

export interface LaunchCreationFromHandoffPayload {
  requestedByUserId: string;
  approvedByUserId?: string;
  note?: string;
}

const parseErrorBody = (body: string): { message: string; details?: Record<string, unknown> } => {
  if (!body) {
    return { message: 'Erro sem resposta detalhada da API.' };
  }

  try {
    const parsed = JSON.parse(body) as unknown;
    if (typeof parsed === 'object' && parsed !== null) {
      const message =
        'message' in parsed && typeof parsed.message === 'string'
          ? parsed.message
          : 'Falha na requisicao.';
      const details: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(parsed)) {
        if (key === 'message') {
          continue;
        }
        details[key] = value;
      }
      return Object.keys(details).length > 0 ? { message, details } : { message };
    }
  } catch {
    return { message: body };
  }

  return { message: 'Falha na requisicao.' };
};

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_REQUEST_TIMEOUT_MS);

  try {
    response = await fetch(`${DASHBOARD_API_BASE_URL}${path}`, {
      cache: 'no-store',
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {})
      }
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new DashboardApiOfflineError(
        `Timeout ao conectar na API em ${DASHBOARD_API_BASE_URL}.`,
      );
    }

    throw new DashboardApiOfflineError(
      `API indisponivel em ${DASHBOARD_API_BASE_URL}. ${error instanceof Error ? error.message : ''}`.trim(),
    );
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    const errorBody = await response.text();
    const parsed = parseErrorBody(errorBody);
    throw new DashboardApiRequestError(parsed.message, response.status, parsed.details);
  }

  return response.json() as Promise<T>;
}

const buildQueryString = (params: Record<string, string | undefined>): string => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) {
      search.set(key, value);
    }
  }
  const query = search.toString();
  return query ? `?${query}` : '';
};

export const dashboardApi = {
  getHealthSummary: async (): Promise<DashboardHealthSummary> => requestJson('/health'),
  getHealthDetailed: async (): Promise<DashboardHealthDetailed> => requestJson('/health/detailed'),
  getShopifyConnection: async (): Promise<DashboardShopifyConnection> =>
    requestJson('/shopify/test-connection'),
  getPipelineSummary: async (): Promise<DashboardPipelineSummary> =>
    requestJson('/pipeline/summary'),
  getHandoffs: async (filters?: {
    status?: string;
    sourceTeamCode?: string;
    targetTeamCode?: string;
  }): Promise<{ items: DashboardMissionHandoff[] }> =>
    requestJson(`/handoffs${buildQueryString(filters ?? {})}`),
  getHandoffById: async (handoffId: string): Promise<DashboardMissionHandoff> =>
    requestJson(`/handoffs/${handoffId}`),
  launchCreationFromHandoff: async (
    handoffId: string,
    payload: LaunchCreationFromHandoffPayload,
  ): Promise<{
    handoffId: string;
    handoffStatus: string;
    missionId: string;
    missionStatus: string;
    jobId: string;
    jobStatus: string;
  }> =>
    requestJson(`/handoffs/${handoffId}/launch-creation`, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  getMissions: async (filters?: {
    teamCode?: string;
    type?: string;
    status?: string;
  }): Promise<DashboardMissionListResponse> =>
    requestJson(`/missions${buildQueryString(filters ?? {})}`),
  getMissionById: async (missionId: string): Promise<DashboardMissionDetail> =>
    requestJson(`/missions/${missionId}`),
  getTeams: async (): Promise<{ items: DashboardTeamDefinition[] }> => requestJson('/teams'),
  getAgents: async (): Promise<{ items: DashboardAgentDefinition[] }> => requestJson('/agents'),
  getOfficeSnapshot: async (): Promise<DashboardOfficeSnapshot> => requestJson('/agents/office'),
  getJobs: async (filters?: {
    teamCode?: string;
    status?: string;
    agent?: string;
    mode?: string;
  }): Promise<DashboardJobListResponse> => requestJson(`/jobs${buildQueryString(filters ?? {})}`),
  getJobById: async (jobId: string): Promise<DashboardJobDetail> => requestJson(`/jobs/${jobId}`),
  createCaioJob: async (payload: CreateCaioJobRequest): Promise<CreateCaioJobResponse> =>
    requestJson('/caio/jobs', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  createRafaelJob: async (payload: OpportunityMiningRequest): Promise<CreateRafaelJobResponse> =>
    requestJson('/rafael/jobs', {
      method: 'POST',
      body: JSON.stringify(payload)
    })
};

export const getCaioJobCreationInfraState = async (): Promise<DashboardJobCreationInfraState> => {
  const summary = await dashboardApi.getHealthSummary();

  try {
    const detailed = await dashboardApi.getHealthDetailed();
    if (detailed.status === 'healthy') {
      return {
        apiAvailable: true,
        creationAvailable: true,
        message: 'Infraestrutura pronta para novas execucoes.',
        summary,
        detailed
      };
    }

    if (detailed.status === 'degraded') {
      return {
        apiAvailable: true,
        creationAvailable: true,
        message: 'API online com infraestrutura degradada. Monitore a execucao.',
        summary,
        detailed
      };
    }

    return {
      apiAvailable: true,
      creationAvailable: false,
      message: 'Infraestrutura indisponivel. Verifique banco, Redis e fila.',
      summary,
      detailed
    };
  } catch (error) {
    if (error instanceof DashboardApiOfflineError) {
      return {
        apiAvailable: true,
        creationAvailable: false,
        message: 'API online, mas nao foi possivel validar banco, Redis e fila neste momento.',
        summary,
        detailed: null
      };
    }

    if (error instanceof DashboardApiRequestError) {
      return {
        apiAvailable: true,
        creationAvailable: false,
        message:
          error.message ||
          'API online, mas nao foi possivel validar todos os componentes da infraestrutura.',
        summary,
        detailed: null
      };
    }

    return {
      apiAvailable: true,
      creationAvailable: false,
      message: 'API online, mas nao foi possivel validar a infraestrutura neste momento.',
      summary,
      detailed: null
    };
  }
};

export const getWorkflowCreationInfraState = async (): Promise<DashboardJobCreationInfraState> =>
  getCaioJobCreationInfraState();
