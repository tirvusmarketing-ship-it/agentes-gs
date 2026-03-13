import Link from 'next/link';
import { JobStatusBadge } from '../../components/job-status-badge';
import { PageIntro } from '../../components/page-intro';
import { StatusCard } from '../../components/status-card';
import { SurfaceCard } from '../../components/surface-card';
import { dashboardApi } from '../../lib/api';
import {
  buildJobHeadline,
  formatDateTime,
  humanizeJobMode,
  humanizeTeamCode,
} from '../../lib/presenter';

export const dynamic = 'force-dynamic';

export default async function JobsPage() {
  const response = await dashboardApi.getJobs();

  return (
    <div className="grid gap-6 pb-10">
      <PageIntro
        eyebrow="Jobs"
        title="Execucao real dos agentes, sem ruído tecnico."
        description="Cada job agora aparece como movimento operacional: quem puxou, quem executa, em que frente e qual a situacao atual. IDs continuam acessiveis dentro dos detalhes tecnicos."
        aside={
          <SurfaceCard className="rounded-[28px] p-5" tone="accent">
            <p className="text-[11px] uppercase tracking-[0.28em] text-emerald-200/78">Execucoes vivas</p>
            <p className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-white">
              {response.items.length}
            </p>
            <p className="mt-2 text-sm text-slate-300">Jobs observados na janela atual.</p>
          </SurfaceCard>
        }
      />

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatusCard title="Na fila" value={String(response.summary.queued)} description="Aguardando worker." />
        <StatusCard title="Em andamento" value={String(response.summary.running)} description="Sendo executados agora." />
        <StatusCard title="Revisao" value={String(response.summary.waiting_review)} description="Prontos para olhar humano." />
        <StatusCard title="Falharam" value={String(response.summary.failed)} description="Precisam de diagnostico." />
      </section>

      <section className="grid gap-4">
        {response.items.map((job) => (
          <Link key={job.id} href={`/jobs/${job.id}`}>
            <SurfaceCard className="rounded-[28px] p-5 transition hover:border-emerald-300/20 hover:bg-emerald-400/10" tone="default">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-3xl">
                  <p className="text-base font-semibold text-white">{buildJobHeadline(job)}</p>
                  <p className="mt-2 text-sm text-slate-400">
                    Executor principal: {job.delegation.assignedToAgentCode ?? job.agent}
                  </p>
                </div>
                <JobStatusBadge status={job.status} />
              </div>

              <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-400">
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  {humanizeTeamCode(job.mission?.teamCode ?? '-')}
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  {humanizeJobMode(job.mode)}
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  Gerente: {job.mission?.managerAgentCode ?? '-'}
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  Atualizado em {formatDateTime(job.updatedAt)}
                </span>
              </div>
            </SurfaceCard>
          </Link>
        ))}
      </section>
    </div>
  );
}
