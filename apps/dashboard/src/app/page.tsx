import Link from 'next/link';
import { JobStatusBadge } from '../components/job-status-badge';
import { PageIntro } from '../components/page-intro';
import { SurfaceCard } from '../components/surface-card';
import {
  DASHBOARD_API_BASE_URL,
  DashboardApiOfflineError,
  DashboardApiRequestError,
  dashboardApi,
  type DashboardMissionHandoff,
  type DashboardMissionSummary,
  type DashboardPipelineSummary,
} from '../lib/api';
import {
  buildJobHeadline,
  buildMissionHeadline,
  confidenceLabel,
  formatDateTime,
  humanizeStatus,
  humanizeTeamCode,
} from '../lib/presenter';

export const dynamic = 'force-dynamic';

const handoffTone: Record<DashboardMissionHandoff['status'], string> = {
  ready: 'bg-emerald-400/12 text-emerald-100',
  approval_required: 'bg-amber-400/12 text-amber-100',
  auto_routed: 'bg-sky-400/12 text-sky-100',
  consumed: 'bg-white/[0.06] text-slate-300',
  rejected: 'bg-rose-400/12 text-rose-100',
  blocked: 'bg-rose-400/12 text-rose-100',
};

const buildPrioritySummary = (
  pipeline: DashboardPipelineSummary | null,
  spotlightMission: DashboardMissionSummary | null,
  readyHandoffs: number,
  approvalHandoffs: number,
  blockedAgents: number,
) => {
  if (approvalHandoffs > 0) {
    return `${approvalHandoffs} handoff(s) ainda dependem de aprovacao humana.`;
  }

  if (readyHandoffs > 0) {
    return `${readyHandoffs} handoff(s) ja estao prontos para virar criacao.`;
  }

  if (blockedAgents > 0) {
    return `${blockedAgents} agente(s) estao bloqueados e puxam a prioridade agora.`;
  }

  if (spotlightMission) {
    return `"${buildMissionHeadline(spotlightMission)}" concentra a frente mais relevante do momento.`;
  }

  if (pipeline?.creation.waitingReview) {
    return `${pipeline.creation.waitingReview} criacao(oes) aguardam revisao humana.`;
  }

  return 'A operacao esta sem fila critica aberta neste instante.';
};

export default async function HomePage() {
  let apiError: string | null = null;
  let pipeline: DashboardPipelineSummary | null = null;
  let recentHandoffs: DashboardMissionHandoff[] = [];
  let recentMissions: DashboardMissionSummary[] = [];
  let recentJobs: Awaited<ReturnType<typeof dashboardApi.getJobs>>['items'] = [];
  let office = null as Awaited<ReturnType<typeof dashboardApi.getOfficeSnapshot>> | null;
  let healthStatus: string | null = null;

  const [healthResult, pipelineResult, handoffResult, missionsResult, jobsResult, officeResult] =
    await Promise.allSettled([
      dashboardApi.getHealthDetailed(),
      dashboardApi.getPipelineSummary(),
      dashboardApi.getHandoffs({
        sourceTeamCode: 'opportunities',
        targetTeamCode: 'creation',
      }),
      dashboardApi.getMissions(),
      dashboardApi.getJobs(),
      dashboardApi.getOfficeSnapshot(),
    ]);

  if (healthResult.status === 'fulfilled') {
    healthStatus = healthResult.value.status;
  } else {
    const error = healthResult.reason;
    if (error instanceof DashboardApiOfflineError) {
      apiError = `API indisponivel em ${DASHBOARD_API_BASE_URL}.`;
    } else if (error instanceof DashboardApiRequestError) {
      apiError = error.message;
    } else {
      apiError = error instanceof Error ? error.message : 'Falha ao carregar o healthcheck.';
    }
  }

  if (pipelineResult.status === 'fulfilled') {
    pipeline = pipelineResult.value;
  } else if (!apiError) {
    const error = pipelineResult.reason;
    apiError = error instanceof Error ? error.message : 'Falha ao carregar o pipeline.';
  }

  if (handoffResult.status === 'fulfilled') {
    recentHandoffs = handoffResult.value.items.slice(0, 4);
  }

  if (missionsResult.status === 'fulfilled') {
    recentMissions = missionsResult.value.items
      .filter((mission) => mission.team.code === 'opportunities' || mission.team.code === 'creation')
      .slice(0, 4);
  }

  if (jobsResult.status === 'fulfilled') {
    recentJobs = jobsResult.value.items
      .filter((job) => job.mission?.teamCode === 'opportunities' || job.mission?.teamCode === 'creation')
      .slice(0, 4);
  }

  if (officeResult.status === 'fulfilled') {
    office = officeResult.value;
  }

  const spotlightMission = recentMissions[0] ?? null;
  const blockedAgents = office?.items.filter((agent) => agent.state === 'failed').length ?? 0;
  const waitingAgents = office?.items.filter((agent) => agent.state === 'waiting').length ?? 0;
  const readyHandoffs = recentHandoffs.filter((handoff) => handoff.status === 'ready').length;
  const approvalHandoffs = recentHandoffs.filter((handoff) => handoff.status === 'approval_required').length;

  return (
    <div className="space-y-6 pb-10">
      <PageIntro
        eyebrow="Dashboard"
        title="Central limpa para entender a operacao."
        description="Leitura executiva do pipeline Rafael para Caio, com foco no que esta andando, no que exige acao e no que ja pode seguir sem abrir camadas tecnicas."
        actions={
          <>
            <Link
              href="/rafael/new"
              className="rounded-full border border-white/10 bg-white/[0.08] px-5 py-3 text-sm text-white transition hover:bg-white/[0.12]"
            >
              Nova oportunidade
            </Link>
            <Link
              href="/caio/new"
              className="rounded-full border border-white/10 px-5 py-3 text-sm text-slate-300 transition hover:bg-white/[0.05] hover:text-white"
            >
              Nova criacao
            </Link>
            <Link
              href="/jarvis"
              className="rounded-full border border-white/10 px-5 py-3 text-sm text-slate-300 transition hover:bg-white/[0.05] hover:text-white"
            >
              Abrir JARVIS
            </Link>
          </>
        }
        aside={
          <div className="rounded-[24px] border border-white/8 bg-white/[0.04] p-5">
            <p className="text-[11px] uppercase tracking-[0.24em] text-slate-500">Prioridade agora</p>
            <p className="mt-3 text-lg font-semibold text-white">
              {spotlightMission ? buildMissionHeadline(spotlightMission) : 'Sem missao critica aberta'}
            </p>
            <p className="mt-3 text-sm leading-7 text-slate-400">
              {buildPrioritySummary(
                pipeline,
                spotlightMission,
                readyHandoffs,
                approvalHandoffs,
                blockedAgents,
              )}
            </p>
          </div>
        }
      />

      {apiError ? (
        <SurfaceCard className="rounded-[24px] p-5">
          <p className="text-sm font-semibold text-amber-100">Leitura parcial da operacao</p>
          <p className="mt-2 text-sm text-slate-300">{apiError}</p>
        </SurfaceCard>
      ) : null}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Oportunidades concluidas',
            value: pipeline?.opportunities.completed ?? 0,
            helper: 'Radar finalizado pelo Rafael',
          },
          {
            label: 'Criacoes em execucao',
            value: pipeline?.creation.running ?? 0,
            helper: 'Lojas abertas no time do Caio',
          },
          {
            label: 'Aguardando revisao',
            value: pipeline?.creation.waitingReview ?? 0,
            helper: 'QA, visual ou gate humano',
          },
          {
            label: 'Saude do sistema',
            value: healthStatus ? humanizeStatus(healthStatus) : 'Sem leitura',
            helper: pipeline ? formatDateTime(pipeline.checkedAt) : 'Sem janela registrada',
          },
        ].map((item) => (
          <SurfaceCard key={item.label} className="rounded-[24px] p-5">
            <p className="text-[11px] uppercase tracking-[0.24em] text-slate-500">{item.label}</p>
            <p className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-white">{item.value}</p>
            <p className="mt-2 text-sm text-slate-400">{item.helper}</p>
          </SurfaceCard>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.08fr_0.92fr]">
        <SurfaceCard className="rounded-[28px] p-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.24em] text-slate-500">Handoffs recentes</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-0.05em] text-white">
                O que esta passando entre os times
              </h2>
            </div>
            <Link href="/handoffs" className="text-sm text-slate-400 transition hover:text-white">
              Ver handoffs
            </Link>
          </div>

          <div className="mt-5 space-y-3">
            {recentHandoffs.length === 0 ? (
              <p className="text-sm text-slate-400">
                Nenhum handoff recente entre oportunidades e criacao.
              </p>
            ) : (
              recentHandoffs.map((handoff) => (
                <article key={handoff.id} className="rounded-[22px] border border-white/8 bg-white/[0.04] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-base font-semibold text-white">
                        {handoff.sourceMissionTitle ?? 'Missao sem titulo'}
                      </p>
                      <p className="mt-1 text-sm text-slate-400">
                        {handoff.summary ?? 'Sem resumo operacional ainda.'}
                      </p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-[11px] ${handoffTone[handoff.status]}`}>
                      {humanizeStatus(handoff.status)}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500">
                    <span>{confidenceLabel(handoff.confidenceScore)}</span>
                    <span>/</span>
                    <span>{formatDateTime(handoff.createdAt)}</span>
                  </div>
                </article>
              ))
            )}
          </div>
        </SurfaceCard>

        <SurfaceCard className="rounded-[28px] p-6">
          <p className="text-[11px] uppercase tracking-[0.24em] text-slate-500">Atencao imediata</p>
          <div className="mt-5 grid gap-3">
            {[
              {
                label: 'Gates pendentes',
                value: pipeline?.approvals.pending ?? 0,
                helper: approvalHandoffs > 0 ? 'Existe decisao humana represada.' : 'Sem fila humana critica agora.',
              },
              {
                label: 'Bloqueios',
                value: blockedAgents,
                helper: blockedAgents > 0 ? 'Existe agente em falha ou pendencia critica.' : 'Nenhum agente travado agora.',
              },
              {
                label: 'Aguardando retorno',
                value: waitingAgents,
                helper: waitingAgents > 0 ? 'Existem tarefas em espera por revisao.' : 'Fluxo sem espera humana aberta.',
              },
            ].map((item) => (
              <div key={item.label} className="rounded-[22px] border border-white/8 bg-white/[0.04] p-4">
                <p className="text-[11px] uppercase tracking-[0.22em] text-slate-500">{item.label}</p>
                <p className="mt-2 text-2xl font-semibold text-white">{item.value}</p>
                <p className="mt-2 text-sm text-slate-400">{item.helper}</p>
              </div>
            ))}
          </div>
        </SurfaceCard>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <SurfaceCard className="rounded-[28px] p-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.24em] text-slate-500">Missoes recentes</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-0.05em] text-white">Frentes em andamento</h2>
            </div>
            <Link href="/missions" className="text-sm text-slate-400 transition hover:text-white">
              Ver missoes
            </Link>
          </div>

          <div className="mt-5 space-y-3">
            {recentMissions.length === 0 ? (
              <p className="text-sm text-slate-400">Nenhuma missao recente encontrada.</p>
            ) : (
              recentMissions.map((mission) => (
                <Link
                  key={mission.id}
                  href={`/missions/${mission.id}`}
                  className="block rounded-[22px] border border-white/8 bg-white/[0.04] p-4 transition hover:bg-white/[0.06]"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-base font-semibold text-white">{buildMissionHeadline(mission)}</p>
                      <p className="mt-1 text-sm text-slate-400">{mission.summary ?? 'Sem resumo operacional.'}</p>
                    </div>
                    <JobStatusBadge status={mission.status} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500">
                    <span>{humanizeTeamCode(mission.team.code)}</span>
                    <span>/</span>
                    <span>{confidenceLabel(mission.confidenceScore)}</span>
                    <span>/</span>
                    <span>{mission.managerAgent.displayName}</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </SurfaceCard>

        <SurfaceCard className="rounded-[28px] p-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.24em] text-slate-500">Jobs recentes</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-0.05em] text-white">Ultimas execucoes</h2>
            </div>
            <Link href="/jobs" className="text-sm text-slate-400 transition hover:text-white">
              Ver jobs
            </Link>
          </div>

          <div className="mt-5 space-y-3">
            {recentJobs.length === 0 ? (
              <p className="text-sm text-slate-400">Nenhum job recente encontrado.</p>
            ) : (
              recentJobs.map((job) => (
                <Link
                  key={job.id}
                  href={`/jobs/${job.id}`}
                  className="block rounded-[22px] border border-white/8 bg-white/[0.04] p-4 transition hover:bg-white/[0.06]"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-base font-semibold text-white">{buildJobHeadline(job)}</p>
                      <p className="mt-1 text-sm text-slate-400">
                        Executor principal: {job.delegation.assignedToAgentCode ?? job.agent}
                      </p>
                    </div>
                    <JobStatusBadge status={job.status} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500">
                    <span>{humanizeTeamCode(job.mission?.teamCode ?? '-')}</span>
                    <span>/</span>
                    <span>{formatDateTime(job.updatedAt)}</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </SurfaceCard>
      </section>
    </div>
  );
}
