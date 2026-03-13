import { PageIntro } from '../../components/page-intro';
import { SurfaceCard } from '../../components/surface-card';
import { dashboardApi } from '../../lib/api';
import { humanizeTeamCode } from '../../lib/presenter';

export const dynamic = 'force-dynamic';

export default async function TeamsPage() {
  const [teamsResponse, officeResponse] = await Promise.all([
    dashboardApi.getTeams(),
    dashboardApi.getOfficeSnapshot(),
  ]);

  return (
    <div className="grid gap-6 pb-10">
      <PageIntro
        eyebrow="Times"
        title="Estrutura operacional visivel e legivel."
        description="Aqui a plataforma mostra os times reais do sistema, os agentes alocados e o papel de cada frente, mantendo a arquitetura por tras intacta."
      />

      <section className="grid gap-4 xl:grid-cols-2">
        {teamsResponse.items.map((team) => {
          const members = officeResponse.items.filter((item) => item.teamCode === team.code);
          const activeMembers = members.filter((item) => item.state === 'running').length;
          const waitingMembers = members.filter((item) => item.state === 'waiting').length;

          return (
            <SurfaceCard key={team.code} className="rounded-[28px] p-5" tone="default">
              <p className="text-[11px] uppercase tracking-[0.24em] text-slate-500">
                {humanizeTeamCode(team.department)}
              </p>
              <h2 className="mt-3 text-2xl font-semibold tracking-[-0.04em] text-white">
                {team.displayName}
              </h2>
              <p className="mt-3 text-sm leading-7 text-slate-400">{team.description}</p>

              <div className="mt-5 flex flex-wrap gap-2 text-xs text-slate-400">
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  {members.length} agente(s)
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  {activeMembers} em execucao
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  {waitingMembers} aguardando
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  {team.isOperational ? 'Operacional' : 'Preparado'}
                </span>
              </div>

              <div className="mt-5 grid gap-3 md:grid-cols-2">
                {members.length === 0 ? (
                  <div className="rounded-[20px] border border-white/10 bg-white/[0.04] p-4 text-sm text-slate-400 md:col-span-2">
                    Nenhum agente vinculado a este time no snapshot atual.
                  </div>
                ) : (
                  members.map((member) => (
                    <div key={member.code} className="rounded-[20px] border border-white/10 bg-white/[0.04] p-4">
                      <p className="text-sm font-semibold text-white">{member.displayName}</p>
                      <p className="mt-1 text-xs text-slate-400">{member.role}</p>
                      <p className="mt-2 text-sm text-slate-300">{member.stateMessage}</p>
                    </div>
                  ))
                )}
              </div>
            </SurfaceCard>
          );
        })}
      </section>
    </div>
  );
}
