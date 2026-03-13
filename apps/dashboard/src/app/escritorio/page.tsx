import Link from 'next/link';
import { OfficeScene } from '../../components/office-scene';
import {
  DASHBOARD_API_BASE_URL,
  DashboardApiOfflineError,
  DashboardApiRequestError,
  dashboardApi,
  type DashboardHealthDetailed,
  type DashboardMissionHandoff,
  type DashboardOfficeSnapshot,
} from '../../lib/api';

export const dynamic = 'force-dynamic';

export default async function EscritorioPage() {
  let apiError: string | null = null;
  let healthData: DashboardHealthDetailed | null = null;
  let officeData: DashboardOfficeSnapshot | null = null;
  let handoffs: DashboardMissionHandoff[] = [];

  const [healthResult, officeResult, handoffResult] = await Promise.allSettled([
    dashboardApi.getHealthDetailed(),
    dashboardApi.getOfficeSnapshot(),
    dashboardApi.getHandoffs({
      sourceTeamCode: 'opportunities',
      targetTeamCode: 'creation',
    }),
  ]);

  if (healthResult.status === 'fulfilled') {
    healthData = healthResult.value;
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

  if (officeResult.status === 'fulfilled') {
    officeData = officeResult.value;
  } else {
    const error = officeResult.reason;
    if (error instanceof DashboardApiOfflineError) {
      apiError = apiError ?? `API indisponivel em ${DASHBOARD_API_BASE_URL}.`;
    } else if (error instanceof DashboardApiRequestError) {
      apiError = apiError ?? error.message;
    } else {
      apiError = apiError ?? (error instanceof Error ? error.message : 'Falha ao carregar o escritorio.');
    }
  }

  if (handoffResult.status === 'fulfilled') {
    handoffs = handoffResult.value.items.slice(0, 8);
  }

  if (!officeData) {
    return (
      <div className="bg-app flex min-h-screen items-center justify-center px-4 py-10 text-[#f6f2e8]">
        <div className="glass-shell max-w-xl rounded-[28px] border border-white/10 p-6 text-center">
          <p className="pixel-font text-[11px] uppercase text-[#d7f5cc]">Escritorio indisponivel</p>
          <h1 className="mt-4 text-3xl font-semibold text-white">
            Nao foi possivel abrir o predio agora
          </h1>
          <p className="mt-3 text-sm leading-7 text-[#c6c1b6]">
            {apiError ?? 'Erro desconhecido ao carregar o snapshot do escritorio.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/"
              className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-[#d4dfeb] transition hover:bg-white/10 hover:text-white"
            >
              Voltar ao dashboard
            </Link>
            <Link
              href="/jarvis"
              className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-[#d4dfeb] transition hover:bg-white/10 hover:text-white"
            >
              Abrir JARVIS
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <OfficeScene
      office={officeData}
      handoffs={handoffs}
      healthStatus={healthData?.status ?? null}
      apiError={apiError}
    />
  );
}
