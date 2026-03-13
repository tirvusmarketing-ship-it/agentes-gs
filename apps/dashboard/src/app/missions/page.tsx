import Link from 'next/link';
import { JobStatusBadge } from '../../components/job-status-badge';
import { PageIntro } from '../../components/page-intro';
import { StatusCard } from '../../components/status-card';
import { SurfaceCard } from '../../components/surface-card';
import { dashboardApi } from '../../lib/api';
import {
  buildMissionHeadline,
  confidenceLabel,
  formatDateTime,
  humanizeMissionType,
  humanizeTeamCode,
} from '../../lib/presenter';

export const dynamic = 'force-dynamic';

export default async function MissionsPage() {
  const response = await dashboardApi.getMissions();

  return (
    <div className="grid gap-6 pb-10">
      <PageIntro
        eyebrow="Missoes"
        title="Frentes ativas, resumidas como operacao."
        description="Esta tela troca a leitura crua de banco por uma carteira de missoes humanas: o que esta sendo liderado, quem comanda, qual a confianca, o que esta pronto e o que ainda pede revisao."
        aside={
          <SurfaceCard className="rounded-[28px] p-5" tone="accent">
            <p className="text-[11px] uppercase tracking-[0.28em] text-emerald-200/78">Carteira viva</p>
            <p className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-white">
              {response.items.length}
            </p>
            <p className="mt-2 text-sm text-slate-300">Missoes carregadas na visao executiva.</p>
          </SurfaceCard>
        }
      />

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatusCard title="Na fila" value={String(response.summary.queued)} description="Ainda sem execucao ativa." />
        <StatusCard title="Em andamento" value={String(response.summary.running)} description="Frentes em movimento." />
        <StatusCard title="Revisao" value={String(response.summary.waiting_review)} description="Esperando validacao humana." />
        <StatusCard title="Concluidas" value={String(response.summary.completed)} description="Entregas encerradas." />
      </section>

      <section className="grid gap-4">
        {response.items.map((mission) => (
          <Link key={mission.id} href={`/missions/${mission.id}`}>
            <SurfaceCard className="rounded-[28px] p-5 transition hover:border-emerald-300/20 hover:bg-emerald-400/10" tone="default">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-3xl">
                  <p className="text-base font-semibold text-white">{buildMissionHeadline(mission)}</p>
                  <p className="mt-2 text-sm text-slate-400">
                    {mission.summary ?? humanizeMissionType(mission.type)}
                  </p>
                </div>
                <JobStatusBadge status={mission.status} />
              </div>

              <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-400">
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  {humanizeTeamCode(mission.team.code)}
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  {humanizeMissionType(mission.type)}
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  Gerente: {mission.managerAgent.displayName}
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  Executor principal: {mission.assignedAgent.displayName}
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  {confidenceLabel(mission.confidenceScore)}
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  Atualizada em {formatDateTime(mission.updatedAt)}
                </span>
              </div>
            </SurfaceCard>
          </Link>
        ))}
      </section>
    </div>
  );
}
