import type {
  DashboardJobSummary,
  DashboardMissionSummary,
  DashboardOfficeAgentSnapshot,
} from './api';

type JsonRecord = Record<string, unknown>;

const missionTypeLabel: Record<string, string> = {
  opportunity_mining: 'Mineracao de oportunidades',
  store_creation: 'Criacao de loja',
  store_setup: 'Setup de loja',
};

const jobModeLabel: Record<string, string> = {
  mission_execution: 'Execucao principal',
  opportunity_mining: 'Mineracao de oportunidades',
  store_creation: 'Criacao de loja',
  store_setup: 'Setup operacional',
  create_from_scratch: 'Criacao do zero',
  clone_internal_store: 'Clone interno',
  external_reference_blueprint: 'Blueprint externo',
  setup_and_clone: 'Setup + clone',
};

const statusLabel: Record<string, string> = {
  queued: 'Na fila',
  running: 'Em andamento',
  waiting_review: 'Aguardando revisao',
  completed: 'Concluido',
  failed: 'Falha',
  cancelled: 'Cancelado',
  started: 'Iniciado',
  waiting: 'Aguardando',
  idle: 'Disponivel',
  ready: 'Pronto',
  approval_required: 'Gate humano',
  auto_routed: 'Auto-roteado',
  consumed: 'Consumido',
  rejected: 'Rejeitado',
  blocked: 'Bloqueado',
  applied: 'Aplicado',
  partial_applied: 'Parcial',
  pending_manual_action: 'Pendente manual',
  used: 'IA ativa',
  fallback: 'Fallback',
  not_registered: 'Nao registrado',
};

const teamLabel: Record<string, string> = {
  executive: 'Executivo',
  opportunities: 'Oportunidades',
  creation: 'Criacao',
  paid_media: 'Trafego pago',
  finance: 'Financeiro',
  post_sales: 'Pos-venda',
};

export const asRecord = (value: unknown): JsonRecord | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;

export const asStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

export const formatDateTime = (value: string | null | undefined, withSeconds = false): string =>
  value
    ? new Intl.DateTimeFormat('pt-BR', {
        dateStyle: 'short',
        timeStyle: withSeconds ? 'medium' : 'short',
      }).format(new Date(value))
    : '-';

export const compactId = (value: string | null | undefined): string => {
  if (!value) {
    return '-';
  }

  return value.length > 14 ? `${value.slice(0, 4)}...${value.slice(-4)}` : value;
};

export const sentenceCase = (value: string | null | undefined): string => {
  if (!value) {
    return '-';
  }

  return value.charAt(0).toUpperCase() + value.slice(1);
};

export const humanizeMissionType = (value: string | null | undefined): string =>
  value ? missionTypeLabel[value] ?? sentenceCase(value.replaceAll('_', ' ')) : '-';

export const humanizeJobMode = (value: string | null | undefined): string =>
  value ? jobModeLabel[value] ?? sentenceCase(value.replaceAll('_', ' ')) : '-';

export const humanizeStatus = (value: string | null | undefined): string =>
  value ? statusLabel[value] ?? sentenceCase(value.replaceAll('_', ' ')) : '-';

export const humanizeTeamCode = (value: string | null | undefined): string =>
  value ? teamLabel[value] ?? sentenceCase(value.replaceAll('_', ' ')) : '-';

export const confidenceLabel = (score: number | null | undefined): string => {
  if (typeof score !== 'number') {
    return 'Sem leitura';
  }

  if (score >= 80) {
    return 'Alta confianca';
  }

  if (score >= 60) {
    return 'Confianca moderada';
  }

  return 'Confianca baixa';
};

export const shortTechnicalSummary = (value: unknown): string => {
  if (value === null || value === undefined) {
    return '-';
  }

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value.slice(0, 4).map(shortTechnicalSummary).join(', ');
  }

  if (typeof value === 'object') {
    return Object.entries(value as JsonRecord)
      .slice(0, 4)
      .map(([key, item]) => `${key}: ${shortTechnicalSummary(item)}`)
      .join(' | ');
  }

  return String(value);
};

export const aiStatusLabel = (
  value: DashboardOfficeAgentSnapshot['latestRun'] extends { aiStatus: infer T } ? T : string,
): string => humanizeStatus(String(value));

export const buildMissionHeadline = (
  mission: Pick<DashboardMissionSummary, 'title' | 'type' | 'project' | 'store'> | null,
): string => {
  if (!mission) {
    return 'Missao sem contexto';
  }

  const project = mission.project?.name ?? null;
  const store = mission.store?.name ?? null;

  if (project && store) {
    return `${project} para ${store}`;
  }

  if (project) {
    return project;
  }

  if (store) {
    return `${humanizeMissionType(mission.type)} para ${store}`;
  }

  return mission.title;
};

export const buildJobHeadline = (
  job: Pick<DashboardJobSummary, 'mode' | 'mission' | 'store' | 'project'>,
): string => {
  if (job.mission?.title) {
    return job.mission.title;
  }

  if (job.project?.name) {
    return `${humanizeJobMode(job.mode)} de ${job.project.name}`;
  }

  if (job.store?.name) {
    return `${humanizeJobMode(job.mode)} para ${job.store.name}`;
  }

  return humanizeJobMode(job.mode);
};
