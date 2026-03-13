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
  asRecord,
  asStringArray,
  buildMissionHeadline,
  compactId,
  confidenceLabel,
  formatDateTime,
  humanizeMissionType,
  humanizeStatus,
  humanizeTeamCode,
  shortTechnicalSummary,
} from '../../../lib/presenter';

export const dynamic = 'force-dynamic';

interface MissionDetailsPageProps {
  params: {
    id: string;
  };
}

const asJson = (value: unknown): string => JSON.stringify(value ?? null, null, 2);

const getOpportunityReport = (
  mission: Awaited<ReturnType<typeof dashboardApi.getMissionById>>,
): Record<string, unknown> | null => {
  const result = asRecord(mission.result);
  if (!result) {
    return null;
  }

  const report = asRecord(result.report);
  if (report) {
    return report;
  }

  return 'opportunityScore' in result && 'recommendation' in result ? result : null;
};

export default async function MissionDetailsPage({ params }: MissionDetailsPageProps) {
  let mission: Awaited<ReturnType<typeof dashboardApi.getMissionById>> | null = null;
  let apiError: string | null = null;

  try {
    mission = await dashboardApi.getMissionById(params.id);
  } catch (error) {
    if (error instanceof DashboardApiOfflineError) {
      apiError = `API indisponivel em ${DASHBOARD_API_BASE_URL}.`;
    } else if (error instanceof DashboardApiRequestError && error.statusCode === 404) {
      apiError = `Missao ${params.id} nao encontrada.`;
    } else if (error instanceof DashboardApiRequestError) {
      apiError = error.message;
    } else {
      apiError = error instanceof Error ? error.message : 'Falha ao carregar a missao.';
    }
  }

  if (!mission) {
    return (
      <div className="grid gap-6 pb-10">
        <PageIntro
          eyebrow="Missao"
          title="Nao foi possivel abrir esta frente."
          description={apiError ?? 'Erro desconhecido ao consultar a API.'}
          actions={
            <Link href="/missions">
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-200">
                Voltar para missoes
              </span>
            </Link>
          }
        />
      </div>
    );
  }

  const opportunityReport = mission.type === 'opportunity_mining' ? getOpportunityReport(mission) : null;
  const helenaAi = opportunityReport ? asRecord(asRecord(opportunityReport.ai)?.helena) : null;
  const managerAi = asRecord(asRecord(asRecord(mission.result)?.manager)?.ai);

  return (
    <div className="grid gap-6 pb-10">
      <PageIntro
        eyebrow="Missao"
        title={buildMissionHeadline(mission)}
        description={mission.summary ?? humanizeMissionType(mission.type)}
        aside={
          <SurfaceCard className="rounded-[28px] p-5" tone="accent">
            <div className="flex flex-wrap gap-2">
              <JobStatusBadge status={mission.status} />
            </div>
            <p className="mt-3 text-sm text-slate-300">
              Time dono: {mission.team.displayName}
            </p>
            <p className="mt-2 text-sm text-slate-400">
              {confidenceLabel(mission.confidenceScore)} • quality {mission.qualityScore ?? '-'}
            </p>
          </SurfaceCard>
        }
      />

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <SurfaceCard className="rounded-[24px] p-4" tone="default">
          <p className="text-[11px] uppercase tracking-[0.24em] text-slate-500">Time e tipo</p>
          <p className="mt-3 text-lg font-semibold text-white">{mission.team.displayName}</p>
          <p className="mt-2 text-sm text-slate-400">
            {humanizeTeamCode(mission.team.department)} • {humanizeMissionType(mission.type)}
          </p>
        </SurfaceCard>
        <SurfaceCard className="rounded-[24px] p-4" tone="default">
          <p className="text-[11px] uppercase tracking-[0.24em] text-slate-500">Executivo</p>
          <p className="mt-3 text-lg font-semibold text-white">{mission.executiveAgent.displayName}</p>
          <p className="mt-2 text-sm text-slate-400">Lideranca executiva</p>
        </SurfaceCard>
        <SurfaceCard className="rounded-[24px] p-4" tone="default">
          <p className="text-[11px] uppercase tracking-[0.24em] text-slate-500">Gerente</p>
          <p className="mt-3 text-lg font-semibold text-white">{mission.managerAgent.displayName}</p>
          <p className="mt-2 text-sm text-slate-400">Conduz a frente</p>
        </SurfaceCard>
        <SurfaceCard className="rounded-[24px] p-4" tone="default">
          <p className="text-[11px] uppercase tracking-[0.24em] text-slate-500">Executor principal</p>
          <p className="mt-3 text-lg font-semibold text-white">{mission.assignedAgent.displayName}</p>
          <p className="mt-2 text-sm text-slate-400">Responsavel mais visivel da entrega</p>
        </SurfaceCard>
      </section>

      {opportunityReport ? (
        <section className="grid gap-6 xl:grid-cols-[1fr_1fr]">
          <SurfaceCard className="rounded-[30px] p-6" tone="default">
            <p className="text-[11px] uppercase tracking-[0.28em] text-slate-500">Leitura executiva</p>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <div className="rounded-[22px] border border-white/10 bg-white/[0.04] p-4">
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Opportunity score</p>
                <p className="mt-2 text-3xl font-semibold text-white">
                  {String(opportunityReport.opportunityScore ?? '-')}
                </p>
              </div>
              <div className="rounded-[22px] border border-white/10 bg-white/[0.04] p-4">
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Recomendacao</p>
                <p className="mt-2 text-lg font-semibold text-white">
                  {String(opportunityReport.recommendation ?? '-')}
                </p>
              </div>
              <div className="rounded-[22px] border border-white/10 bg-white/[0.04] p-4 md:col-span-2">
                <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Resumo executivo</p>
                <p className="mt-2 text-sm leading-7 text-slate-300">
                  {String(opportunityReport.executiveSummary ?? mission.summary ?? '-')}
                </p>
              </div>
            </div>
            <div className="mt-5 rounded-[22px] border border-white/10 bg-white/[0.04] p-4">
              <p className="text-xs uppercase tracking-[0.22em] text-slate-500">IA da Helena</p>
              <p className="mt-2 text-sm text-slate-300">
                {typeof helenaAi?.rationaleSummary === 'string'
                  ? helenaAi.rationaleSummary
                  : 'Sem rationale resumido persistido.'}
              </p>
            </div>
          </SurfaceCard>

          <SurfaceCard className="rounded-[30px] p-6" tone="default">
            <p className="text-[11px] uppercase tracking-[0.28em] text-slate-500">Forcas, riscos e proxima acao</p>
            <div className="mt-5 grid gap-4">
              <div className="rounded-[22px] border border-white/10 bg-white/[0.04] p-4">
                <p className="text-sm font-semibold text-white">Forcas</p>
                <ul className="mt-3 space-y-2 text-sm text-slate-300">
                  {asStringArray(opportunityReport.strengths).map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-[22px] border border-white/10 bg-white/[0.04] p-4">
                <p className="text-sm font-semibold text-white">Riscos</p>
                <ul className="mt-3 space-y-2 text-sm text-slate-300">
                  {asStringArray(opportunityReport.risks).map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-[22px] border border-white/10 bg-white/[0.04] p-4">
                <p className="text-sm font-semibold text-white">Sinais faltantes</p>
                <p className="mt-2 text-sm text-slate-300">
                  {asStringArray(opportunityReport.missingSignals).join(', ') || 'Nenhum sinal critico faltando.'}
                </p>
              </div>
              <div className="rounded-[22px] border border-white/10 bg-white/[0.04] p-4">
                <p className="text-sm font-semibold text-white">Gerencial do Rafael</p>
                <p className="mt-2 text-sm text-slate-300">
                  {typeof managerAi?.rationaleSummary === 'string'
                    ? managerAi.rationaleSummary
                    : 'Sem rationale resumido do gerente.'}
                </p>
              </div>
            </div>
          </SurfaceCard>
        </section>
      ) : null}

      {mission.type === 'store_creation' ? (
        <CreationOperationSummary result={mission.result} title="Aplicacao da criacao na Shopify" />
      ) : null}

      <section className="grid gap-6 xl:grid-cols-[1fr_1fr]">
        <SurfaceCard className="rounded-[30px] p-6" tone="default">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.28em] text-slate-500">Jobs ligados</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-white">
                Execucoes dessa missao
              </h2>
            </div>
            <p className="text-sm text-slate-400">{mission.jobs.length} job(s)</p>
          </div>
          <div className="mt-5 space-y-3">
            {mission.jobs.length === 0 ? (
              <p className="text-sm text-slate-400">Nenhum job vinculado.</p>
            ) : (
              mission.jobs.map((job) => (
                <Link
                  key={job.id}
                  href={`/jobs/${job.id}`}
                  className="block rounded-[22px] border border-white/10 bg-white/[0.04] p-4 transition hover:border-emerald-300/20"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-white">{humanizeStatus(job.status)}</p>
                      <p className="mt-1 text-sm text-slate-400">
                        Executor: {job.assignedToAgentCode ?? '-'} • modo {job.mode}
                      </p>
                    </div>
                    <JobStatusBadge status={job.status} />
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    Atualizado em {formatDateTime(job.updatedAt)}
                  </p>
                </Link>
              ))
            )}
          </div>
        </SurfaceCard>

        <SurfaceCard className="rounded-[30px] p-6" tone="default">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.28em] text-slate-500">Handoffs ligados</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-white">
                Passagens dessa frente
              </h2>
            </div>
            <p className="text-sm text-slate-400">
              {mission.outgoingHandoffs.length + mission.incomingHandoffs.length} registro(s)
            </p>
          </div>
          <div className="mt-5 space-y-3">
            {[...mission.outgoingHandoffs, ...mission.incomingHandoffs].length === 0 ? (
              <p className="text-sm text-slate-400">Nenhum handoff ligado a esta missao.</p>
            ) : (
              [...mission.outgoingHandoffs, ...mission.incomingHandoffs].map((handoff) => (
                <div key={handoff.id} className="rounded-[22px] border border-white/10 bg-white/[0.04] p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {handoff.sourceTeamCode} para {handoff.targetTeamCode}
                      </p>
                      <p className="mt-1 text-sm text-slate-400">
                        {handoff.summary ?? 'Sem resumo operacional.'}
                      </p>
                    </div>
                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] uppercase tracking-[0.22em] text-slate-300">
                      {humanizeStatus(handoff.status)}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    Opportunity score {handoff.opportunityScore ?? '-'} • {confidenceLabel(handoff.confidenceScore)}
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
            <p className="text-[11px] uppercase tracking-[0.28em] text-slate-500">Runs e auditoria</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-white">
              Rastro operacional da missao
            </h2>
          </div>
        </div>
        <div className="mt-5 grid gap-4 xl:grid-cols-2">
          <div className="space-y-3">
            {mission.agentRuns.length === 0 ? (
              <p className="text-sm text-slate-400">Nenhum run registrado.</p>
            ) : (
              mission.agentRuns.map((run) => (
                <div key={run.id} className="rounded-[22px] border border-white/10 bg-white/[0.04] p-4">
                  <p className="text-sm font-semibold text-white">{run.agentName}</p>
                  <p className="mt-1 text-sm text-slate-300">
                    {humanizeStatus(run.status)} • executor {run.assignedToAgentCode ?? '-'}
                  </p>
                  <p className="mt-2 text-sm text-slate-400">
                    {shortTechnicalSummary({ parentRunId: run.parentRunId, errorMessage: run.errorMessage })}
                  </p>
                </div>
              ))
            )}
          </div>
          <div className="space-y-3">
            {mission.auditLogs.length === 0 ? (
              <p className="text-sm text-slate-400">Nenhum evento de auditoria.</p>
            ) : (
              mission.auditLogs.map((log) => (
                <div key={log.id} className="rounded-[22px] border border-white/10 bg-white/[0.04] p-4">
                  <p className="text-sm font-semibold text-white">{log.action}</p>
                  <p className="mt-1 text-sm text-slate-300">{formatDateTime(log.createdAt)}</p>
                  <p className="mt-2 text-sm text-slate-400">{shortTechnicalSummary(log.metadata)}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </SurfaceCard>

      <TechnicalDetails summary="Abrir IDs, contexto bruto, resultado, evaluation e snapshots">
        <div className="grid gap-4">
          <div className="rounded-[20px] border border-white/10 bg-black/20 p-4 mono text-xs text-slate-300">
            <p>missionId: {mission.id}</p>
            <p>projectId: {mission.project?.id ?? '-'}</p>
            <p>storeId: {mission.store?.id ?? '-'}</p>
            <p>teamCode: {mission.team.code}</p>
            <p>executive: {mission.executiveAgent.code}</p>
            <p>manager: {mission.managerAgent.code}</p>
            <p>assigned: {mission.assignedAgent.code}</p>
            <p>shortRef: {compactId(mission.id)}</p>
          </div>
          <pre className="overflow-x-auto rounded-[20px] border border-white/10 bg-black/20 p-4 mono text-xs text-slate-300">
            {asJson({ context: mission.context, result: mission.result, evaluation: mission.evaluation })}
          </pre>
          <pre className="overflow-x-auto rounded-[20px] border border-white/10 bg-black/20 p-4 mono text-xs text-slate-300">
            {asJson({
              jobs: mission.jobs,
              agentRuns: mission.agentRuns,
              auditLogs: mission.auditLogs,
              outgoingHandoffs: mission.outgoingHandoffs,
              incomingHandoffs: mission.incomingHandoffs,
            })}
          </pre>
        </div>
      </TechnicalDetails>
    </div>
  );
}
