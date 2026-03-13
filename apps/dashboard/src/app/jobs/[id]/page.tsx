import Link from 'next/link';
import {
  DASHBOARD_API_BASE_URL,
  DashboardApiOfflineError,
  DashboardApiRequestError,
  dashboardApi,
} from '../../../lib/api';
import { CreationOperationSummary } from '../../../components/creation-operation-summary';
import { JobStatusBadge } from '../../../components/job-status-badge';
import { PageIntro } from '../../../components/page-intro';
import { SurfaceCard } from '../../../components/surface-card';
import { TechnicalDetails } from '../../../components/technical-details';
import {
  buildJobHeadline,
  compactId,
  formatDateTime,
  humanizeJobMode,
  humanizeStatus,
  humanizeTeamCode,
  shortTechnicalSummary,
} from '../../../lib/presenter';

export const dynamic = 'force-dynamic';

interface JobDetailsPageProps {
  params: {
    id: string;
  };
}

const asJson = (value: unknown): string => JSON.stringify(value ?? null, null, 2);

const extractAiSummary = (value: unknown): string | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const record = value as Record<string, unknown>;
  if (typeof record.rationaleSummary === 'string') {
    return record.rationaleSummary;
  }

  for (const nested of Object.values(record)) {
    if (!nested || typeof nested !== 'object' || Array.isArray(nested)) {
      continue;
    }
    const nestedRecord = nested as Record<string, unknown>;
    if (typeof nestedRecord.rationaleSummary === 'string') {
      return nestedRecord.rationaleSummary;
    }
  }

  return null;
};

export default async function JobDetailsPage({ params }: JobDetailsPageProps) {
  let job: Awaited<ReturnType<typeof dashboardApi.getJobById>> | null = null;
  let apiError: string | null = null;

  try {
    job = await dashboardApi.getJobById(params.id);
  } catch (error) {
    if (error instanceof DashboardApiOfflineError) {
      apiError = `API indisponivel em ${DASHBOARD_API_BASE_URL}.`;
    } else if (error instanceof DashboardApiRequestError && error.statusCode === 404) {
      apiError = `Execucao ${params.id} nao encontrada.`;
    } else if (error instanceof DashboardApiRequestError) {
      apiError = error.message;
    } else {
      apiError = error instanceof Error ? error.message : 'Falha ao carregar a execucao.';
    }
  }

  if (!job) {
    return (
      <div className="grid gap-6 pb-10">
        <PageIntro
          eyebrow="Job"
          title="Nao foi possivel abrir esta execucao."
          description={apiError ?? 'Erro desconhecido ao consultar a API.'}
          actions={
            <Link href="/jobs">
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-200">
                Voltar para jobs
              </span>
            </Link>
          }
        />
      </div>
    );
  }

  const latestStep = job.steps[0] ?? null;
  const runningStep = job.steps.find((step) => step.status === 'running') ?? latestStep;
  const aiRuns = job.agentRuns.filter(
    (run) => extractAiSummary(run.evaluation) || extractAiSummary(run.outputSnapshot),
  );

  return (
    <div className="grid gap-6 pb-10">
      <PageIntro
        eyebrow="Job"
        title={buildJobHeadline(job)}
        description={`Execucao em modo ${humanizeJobMode(job.mode)}. O objetivo aqui e mostrar o que ja foi aplicado, quem lidera e se existe algum risco operacional, sem obrigar voce a ler IDs ou payloads de cara.`}
        aside={
          <SurfaceCard className="rounded-[28px] p-5" tone="accent">
            <p className="text-[11px] uppercase tracking-[0.28em] text-emerald-200/78">Leitura rapida</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <JobStatusBadge status={job.status} />
            </div>
            <p className="mt-3 text-sm text-slate-300">
              Executor principal: {job.delegation.assignedToAgentCode ?? job.agent}
            </p>
            <p className="mt-2 text-sm text-slate-400">
              Atualizado em {formatDateTime(job.updatedAt)}.
            </p>
          </SurfaceCard>
        }
      />

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <SurfaceCard className="rounded-[24px] p-4" tone="default">
          <p className="text-[11px] uppercase tracking-[0.24em] text-slate-500">Dono da frente</p>
          <p className="mt-3 text-lg font-semibold text-white">{humanizeTeamCode(job.mission?.teamCode ?? '-')}</p>
          <p className="mt-2 text-sm text-slate-400">{job.mission?.title ?? 'Job sem missao vinculada'}</p>
        </SurfaceCard>
        <SurfaceCard className="rounded-[24px] p-4" tone="default">
          <p className="text-[11px] uppercase tracking-[0.24em] text-slate-500">Lideranca</p>
          <p className="mt-3 text-lg font-semibold text-white">{job.delegation.delegatedByAgentCode ?? job.mission?.managerAgentCode ?? '-'}</p>
          <p className="mt-2 text-sm text-slate-400">Supervisor: {job.delegation.supervisedByAgentCode ?? job.mission?.executiveAgentCode ?? '-'}</p>
        </SurfaceCard>
        <SurfaceCard className="rounded-[24px] p-4" tone="default">
          <p className="text-[11px] uppercase tracking-[0.24em] text-slate-500">Janela de execucao</p>
          <p className="mt-3 text-lg font-semibold text-white">{formatDateTime(job.startedAt)}</p>
          <p className="mt-2 text-sm text-slate-400">Fim: {formatDateTime(job.finishedAt)}</p>
        </SurfaceCard>
        <SurfaceCard className="rounded-[24px] p-4" tone="default">
          <p className="text-[11px] uppercase tracking-[0.24em] text-slate-500">IA observada</p>
          <p className="mt-3 text-lg font-semibold text-white">{aiRuns.length}</p>
          <p className="mt-2 text-sm text-slate-400">Run(s) com rationale resumido detectado.</p>
        </SurfaceCard>
      </section>

      {job.mission?.type === 'store_creation' ? (
        <CreationOperationSummary result={job.result} title="Aplicacao operacional da criacao" />
      ) : null}

      <section className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        <SurfaceCard className="rounded-[30px] p-6" tone="default">
          <p className="text-[11px] uppercase tracking-[0.28em] text-slate-500">Momento atual</p>
          <div className="mt-5 grid gap-4">
            <div className="rounded-[22px] border border-white/10 bg-white/[0.04] p-4">
              <p className="text-sm font-semibold text-white">Proxima leitura operacional</p>
              <p className="mt-2 text-sm text-slate-300">
                {runningStep
                  ? `${runningStep.stepName} • ${humanizeStatus(runningStep.status)}`
                  : 'Nenhuma etapa registrada.'}
              </p>
              <p className="mt-2 text-sm text-slate-400">
                {runningStep ? shortTechnicalSummary(runningStep.output ?? runningStep.input) : 'Sem dados.'}
              </p>
            </div>

            <div className="rounded-[22px] border border-white/10 bg-white/[0.04] p-4">
              <p className="text-sm font-semibold text-white">Projeto e loja</p>
              <p className="mt-2 text-sm text-slate-300">
                Projeto: {job.project?.name ?? 'Nao vinculado'}
              </p>
              <p className="mt-1 text-sm text-slate-400">Loja: {job.store?.name ?? 'Nao vinculada'}</p>
            </div>

            {job.errorMessage ? (
              <div className="rounded-[22px] border border-rose-300/20 bg-rose-400/10 p-4 text-sm text-rose-100">
                {job.errorMessage}
              </div>
            ) : null}
          </div>
        </SurfaceCard>

        <SurfaceCard className="rounded-[30px] p-6" tone="default">
          <p className="text-[11px] uppercase tracking-[0.28em] text-slate-500">Hierarquia em campo</p>
          <div className="mt-5 space-y-3">
            {job.agentRuns.length === 0 ? (
              <p className="text-sm text-slate-400">Nenhum agent run registrado.</p>
            ) : (
              job.agentRuns.map((run) => (
                <div key={run.id} className="rounded-[22px] border border-white/10 bg-white/[0.04] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-white">{run.agentName}</p>
                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] uppercase tracking-[0.22em] text-slate-300">
                      {humanizeStatus(run.status)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-300">
                    Executor: {run.assignedToAgentCode ?? '-'} • Confianca {run.confidenceScore ?? '-'}
                  </p>
                  <p className="mt-1 text-sm text-slate-400">
                    {extractAiSummary(run.evaluation) ?? extractAiSummary(run.outputSnapshot) ?? 'Sem rationale resumido persistido.'}
                  </p>
                </div>
              ))
            )}
          </div>
        </SurfaceCard>
      </section>

      <SurfaceCard className="rounded-[30px] p-6" tone="default">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.28em] text-slate-500">Timeline</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-white">
              Passos dessa execucao
            </h2>
          </div>
          <p className="text-sm text-slate-400">{job.steps.length} etapa(s) registradas</p>
        </div>
        <div className="mt-5 grid gap-3">
          {job.steps.length === 0 ? (
            <p className="text-sm text-slate-400">Nenhuma etapa registrada.</p>
          ) : (
            job.steps.map((step) => (
              <div key={step.id} className="rounded-[22px] border border-white/10 bg-white/[0.04] p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {step.sequence}. {step.stepName}
                    </p>
                    <p className="mt-1 text-xs uppercase tracking-[0.22em] text-slate-500">{step.stepKey}</p>
                  </div>
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] uppercase tracking-[0.22em] text-slate-300">
                    {humanizeStatus(step.status)}
                  </span>
                </div>
                <p className="mt-3 text-sm text-slate-300">
                  {step.errorMessage ?? shortTechnicalSummary(step.output ?? step.input)}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Inicio {formatDateTime(step.startedAt)} • Fim {formatDateTime(step.finishedAt)}
                </p>
              </div>
            ))
          )}
        </div>
      </SurfaceCard>

      <TechnicalDetails summary="Abrir IDs, payloads, logs e snapshots tecnicos">
        <div className="grid gap-4">
          <div className="rounded-[20px] border border-white/10 bg-black/20 p-4 mono text-xs text-slate-300">
            <p>jobId: {job.id}</p>
            <p>missionId: {job.mission?.id ?? '-'}</p>
            <p>storeId: {job.store?.id ?? '-'}</p>
            <p>projectId: {job.project?.id ?? '-'}</p>
            <p>delegatedBy: {job.delegation.delegatedByAgentCode ?? '-'}</p>
            <p>assignedTo: {job.delegation.assignedToAgentCode ?? '-'}</p>
            <p>supervisedBy: {job.delegation.supervisedByAgentCode ?? '-'}</p>
          </div>
          <pre className="overflow-x-auto rounded-[20px] border border-white/10 bg-black/20 p-4 mono text-xs text-slate-300">
            {asJson({ payload: job.payload, result: job.result })}
          </pre>
          <pre className="overflow-x-auto rounded-[20px] border border-white/10 bg-black/20 p-4 mono text-xs text-slate-300">
            {asJson({ steps: job.steps, agentRuns: job.agentRuns, auditLogs: job.auditLogs })}
          </pre>
          <div className="rounded-[20px] border border-white/10 bg-black/20 p-4 text-xs text-slate-400">
            Referencia curta: {compactId(job.id)}
          </div>
        </div>
      </TechnicalDetails>
    </div>
  );
}
