import Link from 'next/link';
import { PageIntro } from '../../components/page-intro';
import { SurfaceCard } from '../../components/surface-card';
import { dashboardApi } from '../../lib/api';
import { formatDateTime, humanizeStatus } from '../../lib/presenter';

export const dynamic = 'force-dynamic';

interface StoreViewModel {
  id: string;
  name: string;
  slug: string;
  status: string;
  missions: number;
  jobs: number;
  updatedAt: string;
}

export default async function StoresPage() {
  const [missionsResponse, jobsResponse, shopifyConnection] = await Promise.allSettled([
    dashboardApi.getMissions(),
    dashboardApi.getJobs(),
    dashboardApi.getShopifyConnection(),
  ]);

  const missions = missionsResponse.status === 'fulfilled' ? missionsResponse.value.items : [];
  const jobs = jobsResponse.status === 'fulfilled' ? jobsResponse.value.items : [];
  const connection = shopifyConnection.status === 'fulfilled' ? shopifyConnection.value : null;
  const storeMap = new Map<string, StoreViewModel>();

  for (const mission of missions) {
    if (!mission.store) {
      continue;
    }
    const current = storeMap.get(mission.store.id) ?? {
      ...mission.store,
      missions: 0,
      jobs: 0,
      updatedAt: mission.updatedAt,
    };
    current.missions += 1;
    if (mission.updatedAt > current.updatedAt) {
      current.updatedAt = mission.updatedAt;
    }
    storeMap.set(mission.store.id, current);
  }

  for (const job of jobs) {
    if (!job.store) {
      continue;
    }
    const current = storeMap.get(job.store.id) ?? {
      ...job.store,
      missions: 0,
      jobs: 0,
      updatedAt: job.updatedAt,
    };
    current.jobs += 1;
    if (job.updatedAt > current.updatedAt) {
      current.updatedAt = job.updatedAt;
    }
    storeMap.set(job.store.id, current);
  }

  const stores = Array.from(storeMap.values()).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));

  return (
    <div className="grid gap-6 pb-10">
      <PageIntro
        eyebrow="Lojas"
        title="Leitura operacional da camada Shopify."
        description="Ainda sem expor objetos crus da plataforma, esta tela mostra as lojas realmente ligadas ao pipeline, com contexto de missao, execucao e saude da conexao Shopify."
        aside={
          <SurfaceCard className="rounded-[28px] p-5" tone="accent">
            <p className="text-[11px] uppercase tracking-[0.28em] text-emerald-200/78">Conexao Shopify</p>
            <p className="mt-3 text-lg font-semibold text-white">
              {connection ? humanizeStatus(connection.status) : 'Sem leitura'}
            </p>
            <p className="mt-2 text-sm text-slate-300">{connection?.message ?? 'Nao foi possivel validar a conexao agora.'}</p>
          </SurfaceCard>
        }
      />

      <section className="grid gap-4 xl:grid-cols-2">
        {stores.length === 0 ? (
          <SurfaceCard className="rounded-[28px] p-5" tone="default">
            <p className="text-sm text-slate-400">Nenhuma loja consolidada a partir de missoes e jobs.</p>
          </SurfaceCard>
        ) : (
          stores.map((store) => (
            <SurfaceCard key={store.id} className="rounded-[28px] p-5" tone="default">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-base font-semibold text-white">{store.name}</p>
                  <p className="mt-1 text-sm text-slate-400">{store.slug}</p>
                </div>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] uppercase tracking-[0.22em] text-slate-200">
                  {humanizeStatus(store.status)}
                </span>
              </div>
              <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-400">
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  {store.missions} missao(oes)
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  {store.jobs} job(s)
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1">
                  Atualizada em {formatDateTime(store.updatedAt)}
                </span>
              </div>
              <div className="mt-4 text-sm text-slate-300">
                <Link href="/criacoes" className="text-emerald-100 hover:text-white">
                  Ver criacoes ligadas a lojas
                </Link>
              </div>
            </SurfaceCard>
          ))
        )}
      </section>
    </div>
  );
}
