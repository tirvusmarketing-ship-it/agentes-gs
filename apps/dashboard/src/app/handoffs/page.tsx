import Link from 'next/link';
import { PageIntro } from '../../components/page-intro';
import { StatusCard } from '../../components/status-card';
import { SurfaceCard } from '../../components/surface-card';
import { dashboardApi } from '../../lib/api';
import { confidenceLabel, formatDateTime, humanizeStatus } from '../../lib/presenter';

export const dynamic = 'force-dynamic';

export default async function HandoffsPage() {
  const response = await dashboardApi.getHandoffs();
  const items = response.items;
  const ready = items.filter((item) => item.status === 'ready').length;
  const approvalRequired = items.filter((item) => item.status === 'approval_required').length;
  const consumed = items.filter((item) => item.status === 'consumed').length;
  const blocked = items.filter((item) => item.status === 'blocked' || item.status === 'rejected').length;

  return (
    <div className="grid gap-6 pb-10">
      <PageIntro
        eyebrow="Handoffs"
        title="Passagens entre times com contexto claro."
        description="A tela de handoffs mostra quando uma oportunidade realmente esta pronta para virar criacao, quando ainda depende de gate humano e qual o nivel de confianca da passagem."
      />

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatusCard title="Prontos" value={String(ready)} description="Podem seguir para o proximo time." />
        <StatusCard title="Gate humano" value={String(approvalRequired)} description="Dependem de aprovacao." />
        <StatusCard title="Consumidos" value={String(consumed)} description="Ja viraram nova frente." />
        <StatusCard title="Bloqueados" value={String(blocked)} description="Exigem correcao ou descarte." />
      </section>

      <section className="grid gap-4">
        {items.map((handoff) => (
          <SurfaceCard key={handoff.id} className="rounded-[28px] p-5" tone="default">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl">
                <p className="text-base font-semibold text-white">
                  {handoff.sourceMissionTitle ?? 'Missao sem titulo'} para{' '}
                  {handoff.targetMissionTitle ?? 'proxima etapa'}
                </p>
                <p className="mt-2 text-sm text-slate-400">{handoff.summary ?? 'Sem resumo de handoff.'}</p>
              </div>
              <span className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-[11px] uppercase tracking-[0.22em] text-slate-200">
                {humanizeStatus(handoff.status)}
              </span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-400">
              <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                {handoff.sourceTeamCode} para {handoff.targetTeamCode}
              </span>
              <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                {confidenceLabel(handoff.confidenceScore)}
              </span>
              <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                Opportunity score {handoff.opportunityScore ?? '-'}
              </span>
              <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                Criado em {formatDateTime(handoff.createdAt)}
              </span>
            </div>
            {handoff.targetMissionId ? (
              <div className="mt-4">
                <Link href={`/missions/${handoff.targetMissionId}`} className="text-sm text-emerald-100 hover:text-white">
                  Abrir missao de destino
                </Link>
              </div>
            ) : null}
          </SurfaceCard>
        ))}
      </section>
    </div>
  );
}
