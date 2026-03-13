import Link from 'next/link';
import type { CSSProperties } from 'react';
import type {
  DashboardMissionHandoff,
  DashboardOfficeAgentSnapshot,
  DashboardOfficeSnapshot,
} from '../lib/api';
import styles from './office-scene.module.css';

interface OfficeSceneProps {
  office: DashboardOfficeSnapshot;
  handoffs: DashboardMissionHandoff[];
  healthStatus: string | null;
  apiError: string | null;
}

type RoomKey = 'jarvis' | 'opportunities' | 'creation' | 'hub';
type Facing = 'down' | 'up' | 'right' | 'left';
type StationVariant = 'compact' | 'executive' | 'hotdesk';
type StationTone = 'idle' | 'running' | 'waiting' | 'failed' | 'fallback' | 'completed';

interface StationSlot {
  left: string;
  top: string;
  facing: Facing;
  variant: StationVariant;
  chair: 'grey' | 'blue';
  device: 'screen' | 'laptop';
  accent: 'folders' | 'mugs' | null;
}

interface AssetDefinition {
  src: string;
  width: number;
  height: number;
}

const ASSETS = {
  tableBrown: { src: '/office-assets/furniture/table-brown.png', width: 64, height: 96 },
  tableNarrowBrown: { src: '/office-assets/furniture/table-narrow-brown.png', width: 32, height: 96 },
  tableSmallWhite: { src: '/office-assets/furniture/table-small-white.png', width: 32, height: 64 },
  chairGreyUp: { src: '/office-assets/furniture/chair-grey-up.png', width: 32, height: 32 },
  chairGreyDown: { src: '/office-assets/furniture/chair-grey-down.png', width: 32, height: 32 },
  chairBlueUp: { src: '/office-assets/furniture/chair-blue-up.png', width: 32, height: 32 },
  couchBrownDown: { src: '/office-assets/furniture/couch-brown-down.png', width: 64, height: 64 },
  armchairBlueDown: { src: '/office-assets/furniture/armchair-blue-down.png', width: 32, height: 64 },
  shelf: { src: '/office-assets/furniture/shelf.png', width: 64, height: 96 },
  shelfBig: { src: '/office-assets/furniture/shelf-big.png', width: 64, height: 96 },
  panelLeft: { src: '/office-assets/furniture/panel-left.png', width: 64, height: 128 },
  panelRight: { src: '/office-assets/furniture/panel-right.png', width: 64, height: 128 },
  screenWhiteUp: { src: '/office-assets/props/screen-white-up.png', width: 32, height: 32 },
  bigScreenWhiteUp: { src: '/office-assets/props/big-screen-white-up.png', width: 32, height: 32 },
  laptopBlackRight: { src: '/office-assets/props/laptop-black-right.png', width: 33, height: 32 },
  printer: { src: '/office-assets/props/printer.png', width: 64, height: 64 },
  coffeeDispenser: { src: '/office-assets/props/coffee-dispenser.png', width: 32, height: 32 },
  folders: { src: '/office-assets/props/folders.png', width: 32, height: 32 },
  mugs: { src: '/office-assets/props/mugs.png', width: 32, height: 32 },
  clock: { src: '/office-assets/props/clock.png', width: 32, height: 32 },
  plant: { src: '/office-assets/plants/plant.png', width: 96, height: 96 },
  plantSmall: { src: '/office-assets/plants/plant-small.png', width: 32, height: 64 },
  plantLarge: { src: '/office-assets/plants/plant-large.png', width: 64, height: 32 },
} satisfies Record<string, AssetDefinition>;

const ROOM_SLOTS: Record<RoomKey, StationSlot[]> = {
  jarvis: [
    {
      left: '62%',
      top: '63%',
      facing: 'down',
      variant: 'executive',
      chair: 'grey',
      device: 'screen',
      accent: 'folders',
    },
  ],
  opportunities: [
    {
      left: '22%',
      top: '38%',
      facing: 'right',
      variant: 'compact',
      chair: 'grey',
      device: 'screen',
      accent: 'folders',
    },
    {
      left: '60%',
      top: '32%',
      facing: 'down',
      variant: 'compact',
      chair: 'grey',
      device: 'laptop',
      accent: 'mugs',
    },
    {
      left: '20%',
      top: '73%',
      facing: 'down',
      variant: 'compact',
      chair: 'grey',
      device: 'screen',
      accent: 'mugs',
    },
    {
      left: '48%',
      top: '73%',
      facing: 'down',
      variant: 'compact',
      chair: 'grey',
      device: 'screen',
      accent: 'folders',
    },
    {
      left: '76%',
      top: '73%',
      facing: 'down',
      variant: 'compact',
      chair: 'grey',
      device: 'laptop',
      accent: 'mugs',
    },
  ],
  creation: [
    {
      left: '22%',
      top: '35%',
      facing: 'down',
      variant: 'compact',
      chair: 'grey',
      device: 'screen',
      accent: 'folders',
    },
    {
      left: '52%',
      top: '35%',
      facing: 'down',
      variant: 'compact',
      chair: 'grey',
      device: 'screen',
      accent: 'mugs',
    },
    {
      left: '82%',
      top: '35%',
      facing: 'down',
      variant: 'compact',
      chair: 'grey',
      device: 'screen',
      accent: 'folders',
    },
    {
      left: '22%',
      top: '74%',
      facing: 'down',
      variant: 'compact',
      chair: 'grey',
      device: 'screen',
      accent: 'mugs',
    },
    {
      left: '52%',
      top: '74%',
      facing: 'down',
      variant: 'compact',
      chair: 'grey',
      device: 'laptop',
      accent: 'folders',
    },
    {
      left: '82%',
      top: '74%',
      facing: 'down',
      variant: 'compact',
      chair: 'grey',
      device: 'screen',
      accent: 'mugs',
    },
  ],
  hub: [
    {
      left: '26%',
      top: '66%',
      facing: 'right',
      variant: 'hotdesk',
      chair: 'blue',
      device: 'laptop',
      accent: 'mugs',
    },
    {
      left: '74%',
      top: '66%',
      facing: 'left',
      variant: 'hotdesk',
      chair: 'blue',
      device: 'laptop',
      accent: 'folders',
    },
  ],
};

const AVATAR_BY_CODE: Record<string, number> = {
  jarvis: 5,
  rafael: 0,
  murilo: 1,
  felipe: 2,
  bianca: 3,
  helena: 4,
  caio: 1,
  enzo: 2,
  livia: 3,
  diego: 0,
  nina: 4,
  bruna: 5,
};

function SceneSprite({
  asset,
  className,
  style,
}: {
  asset: AssetDefinition;
  className?: string | undefined;
  style?: CSSProperties | undefined;
}) {
  return (
    <img
      alt=""
      aria-hidden="true"
      className={`${styles.sprite} ${className ?? ''}`.trim()}
      draggable="false"
      height={asset.height}
      src={asset.src}
      style={style}
      width={asset.width}
    />
  );
}

function hashCode(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }
  return hash;
}

function getAvatarIndex(agent: DashboardOfficeAgentSnapshot) {
  return AVATAR_BY_CODE[agent.code] ?? Math.abs(hashCode(agent.code)) % 6;
}

function getFirstName(agent: DashboardOfficeAgentSnapshot) {
  const [firstName] = agent.displayName.trim().split(/\s+/);
  return firstName ?? agent.displayName;
}

function getHealthLabel(healthStatus: string | null) {
  if (!healthStatus) return 'Sem health';
  return healthStatus === 'healthy'
    ? 'Healthy'
    : healthStatus.charAt(0).toUpperCase() + healthStatus.slice(1);
}

function formatCheckedAt(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function getRoomPreference(agent: DashboardOfficeAgentSnapshot): RoomKey[] {
  if (agent.code === 'jarvis' || agent.role === 'executive') {
    return ['jarvis', 'hub', 'creation', 'opportunities'];
  }

  if (agent.teamCode.toLowerCase().includes('opportun')) {
    return ['opportunities', 'hub', 'creation', 'jarvis'];
  }

  if (agent.teamCode.toLowerCase().includes('creation')) {
    return ['creation', 'hub', 'opportunities', 'jarvis'];
  }

  if (agent.role === 'manager') {
    return ['hub', 'jarvis', 'creation', 'opportunities'];
  }

  return ['hub', 'creation', 'opportunities', 'jarvis'];
}

function getStatePriority(agent: DashboardOfficeAgentSnapshot) {
  switch (agent.state) {
    case 'running':
      return 0;
    case 'waiting':
      return 1;
    case 'failed':
      return 2;
    case 'completed':
      return 4;
    default:
      return 3;
  }
}

function allocateAgents(items: DashboardOfficeAgentSnapshot[]) {
  const roomOrder: RoomKey[] = ['jarvis', 'opportunities', 'creation', 'hub'];
  const capacities = Object.fromEntries(
    roomOrder.map((room) => [room, ROOM_SLOTS[room].length]),
  ) as Record<RoomKey, number>;
  const assigned = Object.fromEntries(
    roomOrder.map((room) => [room, [] as DashboardOfficeAgentSnapshot[]]),
  ) as Record<RoomKey, DashboardOfficeAgentSnapshot[]>;

  const sortedAgents = [...items].sort((left, right) => {
    const roleWeight =
      (left.role === 'executive' ? -2 : left.role === 'manager' ? -1 : 0) -
      (right.role === 'executive' ? -2 : right.role === 'manager' ? -1 : 0);
    if (roleWeight !== 0) return roleWeight;

    const stateWeight = getStatePriority(left) - getStatePriority(right);
    if (stateWeight !== 0) return stateWeight;

    return left.displayName.localeCompare(right.displayName, 'pt-BR');
  });

  for (const agent of sortedAgents) {
    const preferences = getRoomPreference(agent);
    let targetRoom: RoomKey | null = null;

    for (const room of preferences) {
      if (assigned[room].length < capacities[room]) {
        targetRoom = room;
        break;
      }
    }

    if (!targetRoom) {
      targetRoom = roomOrder.reduce((bestRoom, room) =>
        assigned[room].length < assigned[bestRoom].length ? room : bestRoom,
      );
    }

    assigned[targetRoom].push(agent);
  }

  return assigned;
}

function getAgentTone(agent: DashboardOfficeAgentSnapshot | undefined): StationTone {
  if (!agent) return 'idle';
  if (agent.state === 'failed') return 'failed';
  if (agent.latestRun?.aiStatus === 'fallback') return 'fallback';
  if (agent.state === 'running') return 'running';
  if (agent.state === 'waiting') return 'waiting';
  if (agent.state === 'completed') return 'completed';
  return 'idle';
}

function getCharacterStyle(
  avatarIndex: number,
  direction: Facing,
  scale: number,
): CSSProperties {
  const frame = 1;
  const row = direction === 'down' ? 0 : direction === 'up' ? 1 : 2;

  return {
    width: 16 * scale,
    height: 32 * scale,
    backgroundImage: `url(/office-assets/characters/char_${avatarIndex}.png)`,
    backgroundSize: `${112 * scale}px ${96 * scale}px`,
    backgroundPosition: `-${frame * 16 * scale}px -${row * 32 * scale}px`,
    transform: direction === 'left' ? 'scaleX(-1)' : undefined,
  };
}

function summarizeHandoffs(handoffs: DashboardMissionHandoff[]) {
  const ready = handoffs.filter((handoff) =>
    handoff.status === 'ready' || handoff.status === 'auto_routed',
  ).length;

  const gate = handoffs.filter((handoff) =>
    handoff.status === 'approval_required' ||
    handoff.status === 'blocked' ||
    handoff.status === 'rejected',
  ).length;

  return { ready, gate };
}

function truncate(value: string, maxLength: number) {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, Math.max(0, maxLength - 3)).trim()}...`;
}

function AgentStation({
  agent,
  slot,
}: {
  agent: DashboardOfficeAgentSnapshot | undefined;
  slot: StationSlot;
}) {
  const tone = getAgentTone(agent);
  const avatarIndex = agent ? getAvatarIndex(agent) : 0;
  const scale = slot.variant === 'executive' ? 3.7 : slot.variant === 'hotdesk' ? 3.05 : 3.15;
  const chairAsset =
    slot.chair === 'blue' ? ASSETS.chairBlueUp : ASSETS.chairGreyDown;
  const deviceAsset = slot.device === 'screen' ? ASSETS.screenWhiteUp : ASSETS.laptopBlackRight;
  const deskAsset =
    slot.variant === 'executive'
      ? ASSETS.tableBrown
      : slot.variant === 'hotdesk'
        ? ASSETS.tableNarrowBrown
        : ASSETS.tableSmallWhite;

  return (
    <div
      className={styles.agentStation}
      data-tone={tone}
      data-variant={slot.variant}
      style={{ left: slot.left, top: slot.top }}
      title={agent ? `${agent.displayName} • ${agent.stateLabel}` : 'Estacao pronta para uso'}
    >
      <SceneSprite asset={deskAsset} className={styles.stationDesk} />
      <SceneSprite asset={chairAsset} className={styles.stationChair} />
      <SceneSprite asset={deviceAsset} className={styles.stationDevice} />
      {slot.accent ? (
        <SceneSprite
          asset={slot.accent === 'folders' ? ASSETS.folders : ASSETS.mugs}
          className={styles.stationAccent}
        />
      ) : null}
      {agent ? (
        <div className={styles.agentPresence}>
          <span className={styles.agentShadow} />
          <span className={styles.agentAura} data-tone={tone} />
          <span
            className={styles.agentSprite}
            style={getCharacterStyle(avatarIndex, slot.facing, scale)}
          />
          <span className={styles.agentLabel}>
            <span className={styles.agentStatusDot} data-tone={tone} />
            <span className={`pixel-font ${styles.agentName}`}>{getFirstName(agent)}</span>
          </span>
        </div>
      ) : (
        <span className={styles.emptySeatGlow} />
      )}
    </div>
  );
}

function RoomPlaque({
  kicker,
  title,
  detail,
}: {
  kicker: string;
  title: string;
  detail?: string;
}) {
  return (
    <div className={styles.roomPlaque}>
      <p className={`pixel-font ${styles.roomKicker}`}>{kicker}</p>
      <h2 className={styles.roomTitle}>{title}</h2>
      {detail ? <p className={styles.roomDetail}>{detail}</p> : null}
    </div>
  );
}

function MetricCard({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string;
  tone?: 'default' | 'good' | 'warn' | 'danger';
}) {
  return (
    <article className={styles.metricCard} data-tone={tone}>
      <p className={`pixel-font ${styles.metricLabel}`}>{label}</p>
      <p className={styles.metricValue}>{value}</p>
    </article>
  );
}

export function OfficeScene({
  office,
  handoffs,
  healthStatus,
  apiError,
}: OfficeSceneProps) {
  const assignedAgents = allocateAgents(office.items);
  const handoffSummary = summarizeHandoffs(handoffs);
  const healthLabel = getHealthLabel(healthStatus);
  const visibleHandoffs = handoffs.slice(0, 2);

  return (
    <div className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.topbar}>
          <div className={styles.topbarCopy}>
            <p className={`pixel-font ${styles.kicker}`}>GS Group virtual office</p>
            <div className={styles.titleRow}>
              <h1 className={styles.title}>Escritorio operacional</h1>
              <span className={styles.healthBadge} data-tone={healthStatus === 'healthy' ? 'good' : 'warn'}>
                {healthLabel}
              </span>
            </div>
            <p className={styles.subtitle}>
              Cena fixa, salas montadas e leitura operacional discreta dentro de um escritorio pixelado habitado.
            </p>
          </div>

          <nav className={styles.nav}>
            <Link href="/" className={styles.navLink}>Dashboard</Link>
            <Link href="/jarvis" className={styles.navLink}>JARVIS</Link>
            <Link href="/missions" className={styles.navLink}>Missoes</Link>
            <Link href="/jobs" className={styles.navLink}>Jobs</Link>
          </nav>
        </header>

        <section className={styles.metrics}>
          <MetricCard label="Predio vivo" value={`${office.items.length} agentes no snapshot`} />
          <MetricCard label="Execucao" value={`${office.summary.running} trabalhando agora`} tone="good" />
          <MetricCard label="Reviews" value={`${office.summary.waiting} aguardando validacao`} tone="warn" />
          <MetricCard label="Handoffs" value={`${handoffSummary.ready} prontos / ${handoffSummary.gate} em gate`} />
          <MetricCard label="Risco" value={`${office.summary.failed} pontos de bloqueio`} tone={office.summary.failed > 0 ? 'danger' : 'default'} />
        </section>

        {apiError ? <div className={styles.errorBanner}>{apiError}</div> : null}

        <section className={styles.sceneFrame}>
          <div className={styles.sceneScroller}>
            <div className={styles.board}>
              <SceneSprite
                asset={ASSETS.plantSmall}
                className={styles.boardPlant}
                style={{ left: '2.5%', top: '22%', width: '2.3rem' }}
              />
              <SceneSprite
                asset={ASSETS.plant}
                className={styles.boardPlant}
                style={{ left: '11.2%', top: '83%', width: '4.4rem' }}
              />
              <SceneSprite
                asset={ASSETS.plant}
                className={styles.boardPlant}
                style={{ left: '91%', top: '14%', width: '4.6rem' }}
              />
              <SceneSprite
                asset={ASSETS.plantSmall}
                className={styles.boardPlant}
                style={{ left: '88.6%', top: '85%', width: '2.1rem' }}
              />
              <SceneSprite
                asset={ASSETS.printer}
                className={styles.boardDecor}
                style={{ left: '47.2%', top: '46%', width: '3.2rem' }}
              />
              <SceneSprite
                asset={ASSETS.panelLeft}
                className={styles.boardDecor}
                style={{ left: '35.6%', top: '15%', width: '2.3rem' }}
              />
              <SceneSprite
                asset={ASSETS.panelRight}
                className={styles.boardDecor}
                style={{ left: '63.5%', top: '15%', width: '2.3rem' }}
              />

              <div className={`${styles.room} ${styles.lobby}`}>
                <RoomPlaque
                  detail="recepcao e espera"
                  kicker="Lobby"
                  title="Entrada"
                />
                <div className={styles.windowBand} data-tone="cool" />
                <div className={styles.receptionDesk} />
                <div className={styles.waitingRow}>
                  <SceneSprite asset={ASSETS.chairBlueUp} className={styles.waitingChair} />
                  <SceneSprite asset={ASSETS.chairBlueUp} className={styles.waitingChair} />
                  <SceneSprite asset={ASSETS.chairBlueUp} className={styles.waitingChair} />
                </div>
                <SceneSprite
                  asset={ASSETS.screenWhiteUp}
                  className={styles.roomDecor}
                  style={{ left: '64%', top: '18%', width: '2.1rem' }}
                />
                <SceneSprite
                  asset={ASSETS.clock}
                  className={styles.roomDecor}
                  style={{ left: '85%', top: '16%', width: '1.7rem' }}
                />
                <SceneSprite
                  asset={ASSETS.shelf}
                  className={styles.roomDecor}
                  style={{ left: '82%', top: '54%', width: '4.2rem' }}
                />
                <SceneSprite
                  asset={ASSETS.plant}
                  className={styles.roomDecor}
                  style={{ left: '10%', top: '66%', width: '4.4rem' }}
                />
              </div>

              <div className={`${styles.room} ${styles.jarvis}`}>
                <RoomPlaque
                  detail="comando executivo"
                  kicker="JARVIS"
                  title="Sala do JARVIS"
                />
                <div className={styles.windowBand} data-tone="glass" />
                <div className={styles.jarvisDeskBackdrop} />
                <SceneSprite
                  asset={ASSETS.bigScreenWhiteUp}
                  className={styles.roomDecor}
                  style={{ left: '54%', top: '23%', width: '2.8rem' }}
                />
                <SceneSprite
                  asset={ASSETS.shelfBig}
                  className={styles.roomDecor}
                  style={{ left: '8%', top: '54%', width: '4.9rem' }}
                />
                <SceneSprite
                  asset={ASSETS.shelfBig}
                  className={styles.roomDecor}
                  style={{ left: '82%', top: '54%', width: '4.9rem' }}
                />
                <SceneSprite
                  asset={ASSETS.plant}
                  className={styles.roomDecor}
                  style={{ left: '13%', top: '82%', width: '4.8rem' }}
                />
                <SceneSprite
                  asset={ASSETS.armchairBlueDown}
                  className={styles.roomDecor}
                  style={{ left: '42%', top: '79%', width: '2.5rem' }}
                />
                {ROOM_SLOTS.jarvis.map((slot, index) => (
                  <AgentStation key={`jarvis-slot-${index}`} agent={assignedAgents.jarvis[index]} slot={slot} />
                ))}
              </div>

              <div className={`${styles.room} ${styles.cafe}`}>
                <RoomPlaque
                  detail="pausa e cafe"
                  kicker="Cafe"
                  title="Cafe"
                />
                <div className={styles.windowBand} data-tone="mint" />
                <SceneSprite
                  asset={ASSETS.coffeeDispenser}
                  className={styles.roomDecor}
                  style={{ left: '79%', top: '22%', width: '2rem' }}
                />
                <SceneSprite
                  asset={ASSETS.couchBrownDown}
                  className={styles.roomDecor}
                  style={{ left: '28%', top: '71%', width: '5rem' }}
                />
                <SceneSprite
                  asset={ASSETS.armchairBlueDown}
                  className={styles.roomDecor}
                  style={{ left: '72%', top: '71%', width: '2.4rem' }}
                />
                <SceneSprite
                  asset={ASSETS.tableSmallWhite}
                  className={styles.roomDecor}
                  style={{ left: '55%', top: '67%', width: '2.6rem' }}
                />
                <SceneSprite
                  asset={ASSETS.mugs}
                  className={styles.roomDecor}
                  style={{ left: '56%', top: '60%', width: '1.5rem' }}
                />
                <SceneSprite
                  asset={ASSETS.plant}
                  className={styles.roomDecor}
                  style={{ left: '12%', top: '80%', width: '4.2rem' }}
                />
              </div>

              <div className={`${styles.room} ${styles.opportunities}`}>
                <RoomPlaque
                  detail="analise e handoff"
                  kicker="Oportunidades"
                  title="Oportunidades"
                />
                <SceneSprite
                  asset={ASSETS.shelf}
                  className={styles.roomDecor}
                  style={{ left: '7%', top: '28%', width: '4.1rem' }}
                />
                <SceneSprite
                  asset={ASSETS.screenWhiteUp}
                  className={styles.roomDecor}
                  style={{ left: '80%', top: '22%', width: '2rem' }}
                />
                <SceneSprite
                  asset={ASSETS.plantSmall}
                  className={styles.roomDecor}
                  style={{ left: '9%', top: '86%', width: '2rem' }}
                />
                {ROOM_SLOTS.opportunities.map((slot, index) => (
                  <AgentStation
                    key={`opportunity-slot-${index}`}
                    agent={assignedAgents.opportunities[index]}
                    slot={slot}
                  />
                ))}
              </div>

              <div className={`${styles.room} ${styles.hub}`}>
                <RoomPlaque
                  detail="lounge e apoio"
                  kicker="Hub"
                  title="Convivio"
                />
                <div className={styles.hubRug} />
                <SceneSprite
                  asset={ASSETS.couchBrownDown}
                  className={styles.roomDecor}
                  style={{ left: '50%', top: '72%', width: '5.3rem' }}
                />
                <SceneSprite
                  asset={ASSETS.armchairBlueDown}
                  className={styles.roomDecor}
                  style={{ left: '23%', top: '72%', width: '2.3rem' }}
                />
                <SceneSprite
                  asset={ASSETS.armchairBlueDown}
                  className={styles.roomDecor}
                  style={{ left: '76%', top: '72%', width: '2.3rem' }}
                />
                <SceneSprite
                  asset={ASSETS.printer}
                  className={styles.roomDecor}
                  style={{ left: '82%', top: '18%', width: '2.9rem' }}
                />
                <SceneSprite
                  asset={ASSETS.plant}
                  className={styles.roomDecor}
                  style={{ left: '14%', top: '34%', width: '4rem' }}
                />
                <SceneSprite
                  asset={ASSETS.tableSmallWhite}
                  className={styles.roomDecor}
                  style={{ left: '50%', top: '60%', width: '2.7rem' }}
                />
                {ROOM_SLOTS.hub.map((slot, index) => (
                  <AgentStation key={`hub-slot-${index}`} agent={assignedAgents.hub[index]} slot={slot} />
                ))}
              </div>

              <div className={`${styles.room} ${styles.creation}`}>
                <RoomPlaque
                  detail="aplicacao e review"
                  kicker="Criacao"
                  title="Criacao"
                />
                <SceneSprite
                  asset={ASSETS.shelfBig}
                  className={styles.roomDecor}
                  style={{ left: '90%', top: '32%', width: '4.4rem' }}
                />
                <SceneSprite
                  asset={ASSETS.shelfBig}
                  className={styles.roomDecor}
                  style={{ left: '90%', top: '78%', width: '4.4rem' }}
                />
                <SceneSprite
                  asset={ASSETS.screenWhiteUp}
                  className={styles.roomDecor}
                  style={{ left: '18%', top: '18%', width: '2rem' }}
                />
                <SceneSprite
                  asset={ASSETS.plantSmall}
                  className={styles.roomDecor}
                  style={{ left: '90%', top: '89%', width: '1.9rem' }}
                />
                {ROOM_SLOTS.creation.map((slot, index) => (
                  <AgentStation key={`creation-slot-${index}`} agent={assignedAgents.creation[index]} slot={slot} />
                ))}
              </div>

              <div className={`${styles.room} ${styles.warRoom}`}>
                <RoomPlaque
                  detail="fila de handoffs"
                  kicker="War room"
                  title="Sala de reuniao"
                />
                <div className={styles.warTable} />
                <div className={styles.warScreen}>
                  <span className={`pixel-font ${styles.warScreenLabel}`}>handoffs</span>
                  <strong>{handoffSummary.ready}</strong>
                  <span>{handoffSummary.gate} em gate</span>
                </div>
                <div className={styles.noteRail}>
                  {visibleHandoffs.length > 0 ? (
                    visibleHandoffs.map((handoff) => {
                      const tone =
                        handoff.status === 'ready' || handoff.status === 'auto_routed' ? 'ready' : 'gate';
                      const summary =
                        handoff.sourceMissionTitle ??
                        handoff.summary ??
                        `${handoff.sourceTeamCode} para ${handoff.targetTeamCode}`;

                      return (
                        <article
                          className={styles.handoffNote}
                          data-tone={tone}
                          key={handoff.id}
                          title={`${summary} (${handoff.sourceTeamCode} -> ${handoff.targetTeamCode})`}
                        >
                          <p className={`pixel-font ${styles.handoffTag}`}>
                            {tone === 'ready' ? 'Pronto' : 'Em gate'}
                          </p>
                          <strong>{truncate(summary, 26)}</strong>
                        </article>
                      );
                    })
                  ) : (
                    <article className={styles.handoffNote} data-tone="ready">
                      <p className={`pixel-font ${styles.handoffTag}`}>Calmo</p>
                      <strong>Sem handoffs abertos</strong>
                    </article>
                  )}
                </div>
                <div className={styles.warSummaryBar}>
                  <div className={styles.warSummaryItem}>
                    <span className={`pixel-font ${styles.counterLabel}`}>review</span>
                    <strong>{office.summary.waiting}</strong>
                  </div>
                  <div className={styles.warSummaryItem}>
                    <span className={`pixel-font ${styles.counterLabel}`}>falha</span>
                    <strong>{office.summary.failed}</strong>
                  </div>
                </div>
                <SceneSprite
                  asset={ASSETS.chairGreyUp}
                  className={styles.roomDecor}
                  style={{ left: '22%', top: '67%', width: '2rem' }}
                />
                <SceneSprite
                  asset={ASSETS.chairGreyUp}
                  className={styles.roomDecor}
                  style={{ left: '78%', top: '67%', width: '2rem' }}
                />
              </div>

              <div className={styles.entranceMarker}>
                <p className={`pixel-font ${styles.markerLabel}`}>Entrada</p>
                <span className={styles.markerArrow} />
              </div>
            </div>
          </div>

          <footer className={styles.footerBar}>
            <span>Snapshot {formatCheckedAt(office.checkedAt)}</span>
            <span>{office.items.length} agentes visiveis no escritorio</span>
            <span>{handoffSummary.ready} handoffs prontos</span>
          </footer>
        </section>
      </div>
    </div>
  );
}
