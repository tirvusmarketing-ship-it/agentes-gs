import Link from 'next/link';
import { JobStatusBadge } from '../../components/job-status-badge';
import { PageIntro } from '../../components/page-intro';
import { SurfaceCard } from '../../components/surface-card';
import { dashboardApi } from '../../lib/api';
import {
  buildMissionHeadline,
  confidenceLabel,
  formatDateTime,
  humanizeMissionType,
} from '../../lib/presenter';

export const dynamic = 'force-dynamic';

export default async function CriacoesPage() {
  const response = await dashboardApi.getMissions({ teamCode: 'creation' });

  return (
    <div className="grid gap-6 pb-10">
      <PageIntro
        eyebrow="Criacoes"
        title="Pipeline real do Caio."
        description="Esta visao filtra as frentes de criacao para destacar quem esta aplicando estrutura, visual, QA e o que ainda depende de aprovacao ou ajuste humano."
      />

      <section className="grid gap-4">
        {response.items.map((mission) => (
          <Link key={mission.id} href={`/missions/${mission.id}`}>
            <SurfaceCard className="rounded-[28px] p-5 transition hover:border-emerald-300/20 hover:bg-emerald-400/10" tone="default">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-base font-semibold text-white">{buildMissionHeadline(mission)}</p>
                  <p className="mt-2 text-sm text-slate-400">
                    {mission.summary ?? humanizeMissionType(mission.type)}
                  </p>
                </div>
                <JobStatusBadge status={mission.status} />
              </div>
              <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-400">
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  Gerente: {mission.managerAgent.displayName}
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  Executor: {mission.assignedAgent.displayName}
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
