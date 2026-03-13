'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type {
  DashboardJobSummary,
  DashboardMissionHandoff,
  DashboardMissionSummary,
  DashboardOfficeSnapshot,
  DashboardPipelineSummary,
} from '../lib/api';
import {
  buildMissionHeadline,
  confidenceLabel,
  formatDateTime,
} from '../lib/presenter';

interface JarvisConsoleProps {
  pipeline: DashboardPipelineSummary | null;
  office: DashboardOfficeSnapshot | null;
  handoffs: DashboardMissionHandoff[];
  missions: DashboardMissionSummary[];
  jobs: DashboardJobSummary[];
}

interface JarvisMessage {
  id: string;
  role: 'operator' | 'jarvis';
  content: string;
}

const quickActions = [
  'Como foi nosso dia hoje?',
  'O que esta travado?',
  'Quais handoffs estao prontos?',
  'Mostrar gargalos do time de criacao',
];

const voicePreferenceKey = 'jarvis_voice_enabled';

const buildJarvisReply = (
  command: string,
  pipeline: DashboardPipelineSummary | null,
  office: DashboardOfficeSnapshot | null,
  handoffs: DashboardMissionHandoff[],
  missions: DashboardMissionSummary[],
  jobs: DashboardJobSummary[],
): string => {
  const normalized = command.toLowerCase();
  const readyHandoffs = handoffs.filter((handoff) => handoff.status === 'ready');
  const approvalHandoffs = handoffs.filter((handoff) => handoff.status === 'approval_required');
  const failedAgents = office?.items.filter((agent) => agent.state === 'failed') ?? [];
  const waitingAgents = office?.items.filter((agent) => agent.state === 'waiting') ?? [];
  const latestMission = missions[0] ?? null;
  const latestCreation = missions.find((mission) => mission.team.code === 'creation') ?? null;
  const latestOpportunity = missions.find((mission) => mission.team.code === 'opportunities') ?? null;
  const creationJobs = jobs.filter((job) => job.mission?.teamCode === 'creation');
  const opportunityJobs = jobs.filter((job) => job.mission?.teamCode === 'opportunities');

  if (normalized.includes('dia')) {
    return [
      `Hoje fechamos ${pipeline?.opportunities.completed ?? 0} oportunidades, convertemos ${pipeline?.handoffs.convertedToCreation ?? 0} handoffs e temos ${pipeline?.creation.running ?? 0} criacoes em execucao.`,
      latestMission
        ? `A frente mais importante agora e "${buildMissionHeadline(latestMission)}".`
        : 'Ainda nao ha uma frente dominante registrada nesta janela.',
      pipeline?.bottlenecks.length
        ? `Pontos de atencao: ${pipeline.bottlenecks.join('; ')}.`
        : 'Sem gargalo estrutural relevante no momento.',
    ].join(' ');
  }

  if (normalized.includes('travado') || normalized.includes('gargalo')) {
    return [
      failedAgents.length > 0
        ? `${failedAgents.length} agente(s) estao em falha: ${failedAgents.map((agent) => agent.displayName).join(', ')}.`
        : 'Nao ha agente em falha ativa.',
      waitingAgents.length > 0
        ? `${waitingAgents.length} agente(s) aguardam revisao ou dependencia externa.`
        : 'Nao encontrei fila humana critica agora.',
      pipeline?.bottlenecks.length
        ? `Leitura do pipeline: ${pipeline.bottlenecks.join('; ')}.`
        : 'A operacao esta fluindo sem gargalo visivel.',
    ].join(' ');
  }

  if (normalized.includes('handoff')) {
    if (readyHandoffs.length === 0 && approvalHandoffs.length === 0) {
      return 'Nao ha handoffs prontos nem aguardando gate humano neste instante.';
    }

    return [
      readyHandoffs.length > 0
        ? `${readyHandoffs.length} handoff(s) estao prontos, com destaque para "${readyHandoffs[0]?.sourceMissionTitle ?? 'missao sem titulo'}".`
        : 'Nenhum handoff pronto agora.',
      approvalHandoffs.length > 0
        ? `${approvalHandoffs.length} handoff(s) ainda dependem de aprovacao humana.`
        : 'Nao ha gate humano represado.',
    ].join(' ');
  }

  if (normalized.includes('criacao')) {
    return [
      `${creationJobs.length} job(s) recentes do time de criacao e ${pipeline?.creation.waitingReview ?? 0} loja(s) aguardando revisao.`,
      latestCreation
        ? `Missao foco: "${buildMissionHeadline(latestCreation)}" com ${confidenceLabel(latestCreation.confidenceScore)}.`
        : 'Nenhuma missao de criacao ativa no momento.',
    ].join(' ');
  }

  if (normalized.includes('rafael') || normalized.includes('oportunidade')) {
    return [
      `${opportunityJobs.length} job(s) recentes do radar de oportunidades e ${pipeline?.opportunities.running ?? 0} missao(oes) em andamento.`,
      latestOpportunity
        ? `Frente foco: "${buildMissionHeadline(latestOpportunity)}" com ${confidenceLabel(latestOpportunity.confidenceScore)}.`
        : 'Nenhuma missao de oportunidades ativa agora.',
    ].join(' ');
  }

  return 'JARVIS online. Nesta etapa eu respondo com os dados reais do backend enquanto o endpoint conversacional dedicado ainda nao entrou.';
};

const pickPortugueseVoice = (voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null => {
  const exact = voices.find((voice) => voice.lang.toLowerCase() === 'pt-br');
  if (exact) {
    return exact;
  }

  const generic = voices.find((voice) => voice.lang.toLowerCase().startsWith('pt'));
  return generic ?? null;
};

export function JarvisConsole({
  pipeline,
  office,
  handoffs,
  missions,
  jobs,
}: JarvisConsoleProps) {
  const [draft, setDraft] = useState('');
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [messages, setMessages] = useState<JarvisMessage[]>([
    {
      id: 'intro',
      role: 'jarvis',
      content:
        'JARVIS online. Eu consolido missoes, jobs, handoffs e o estado real dos agentes para te responder com uma leitura executiva da operacao.',
    },
  ]);
  const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const messagesRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const stored = window.localStorage.getItem(voicePreferenceKey);
    setVoiceEnabled(stored === 'true');
  }, []);

  useEffect(() => {
    if (!speechSupported) {
      return;
    }

    const loadVoices = () => {
      setVoices(window.speechSynthesis.getVoices());
    };

    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, [speechSupported]);

  useEffect(() => {
    if (!messagesRef.current) {
      return;
    }

    messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
  }, [messages]);

  const speak = (message: JarvisMessage) => {
    if (!speechSupported || message.role !== 'jarvis') {
      return;
    }

    const utterance = new SpeechSynthesisUtterance(message.content);
    const voice = pickPortugueseVoice(voices);
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = 'pt-BR';
    }

    utterance.rate = 1;
    utterance.pitch = 1;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };

  const persistVoicePreference = (value: boolean) => {
    setVoiceEnabled(value);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(voicePreferenceKey, String(value));
    }
    if (!value && speechSupported) {
      window.speechSynthesis.cancel();
    }
  };

  const sendCommand = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      return;
    }

    const replyContent = buildJarvisReply(trimmed, pipeline, office, handoffs, missions, jobs);
    const operatorMessage: JarvisMessage = {
      id: `operator-${Date.now()}`,
      role: 'operator',
      content: trimmed,
    };
    const jarvisMessage: JarvisMessage = {
      id: `jarvis-${Date.now() + 1}`,
      role: 'jarvis',
      content: replyContent,
    };

    setMessages((current) => [...current, operatorMessage, jarvisMessage]);
    setDraft('');

    if (voiceEnabled) {
      speak(jarvisMessage);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[radial-gradient(circle_at_top,rgba(67,222,255,0.22),transparent_16%),linear-gradient(180deg,#07101d,#06101a_55%,#050b14)] px-4 py-6 text-[#d8efff] md:px-6 md:py-8">
      <div className="pointer-events-none absolute inset-0 opacity-40 [background-image:linear-gradient(rgba(124,212,255,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(124,212,255,0.05)_1px,transparent_1px)] [background-size:32px_32px]" />

      <div className="relative mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-5xl flex-col">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="rounded-full border border-cyan-300/12 bg-cyan-300/5 px-4 py-2 text-xs uppercase tracking-[0.22em] text-cyan-100/80 transition hover:bg-cyan-300/10 hover:text-white"
          >
            Dashboard
          </Link>
          <button
            type="button"
            onClick={() => persistVoicePreference(!voiceEnabled)}
            className="rounded-full border border-cyan-300/12 bg-cyan-300/5 px-4 py-2 text-xs uppercase tracking-[0.22em] text-cyan-100/80 transition hover:bg-cyan-300/10 hover:text-white"
          >
            Voz {voiceEnabled ? 'ligada' : 'desligada'}
          </button>
        </div>

        <div className="mx-auto w-full max-w-3xl text-center">
          <p className="text-[11px] uppercase tracking-[0.5em] text-cyan-100/45">executive intelligence</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-[0.36em] text-cyan-100 md:text-5xl">
            J.A.R.V.I.S.
          </h1>
          <p className="mt-3 text-sm text-cyan-100/65">
            Central executiva da operacao
          </p>
        </div>

        <div className="relative mx-auto mt-8 h-40 w-40">
          <div className="absolute inset-0 rounded-full border border-cyan-300/20" />
          <div className="absolute inset-[14px] rounded-full border border-cyan-300/20" />
          <div className="absolute inset-[30px] rounded-full border border-cyan-300/20" />
          <div className="absolute inset-[42px] rounded-full bg-[radial-gradient(circle_at_center,rgba(205,248,255,0.96),rgba(73,242,255,0.72)_28%,rgba(11,61,94,0.25)_66%,transparent_72%)] shadow-[0_0_30px_rgba(57,215,255,0.35)]" />
          <div className="absolute left-1/2 top-1/2 h-[188px] w-[188px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-300/10 animate-pulse" />
        </div>

        <div className="mx-auto mt-8 flex w-full max-w-3xl flex-1 flex-col">
          <div
            ref={messagesRef}
            className="hide-scrollbar min-h-[320px] flex-1 overflow-y-auto rounded-[28px] border border-cyan-300/12 bg-[linear-gradient(180deg,rgba(7,18,32,0.88),rgba(6,14,24,0.96))] px-5 py-5 shadow-[0_24px_60px_rgba(0,0,0,0.34)] md:px-6"
          >
            <div className="mb-5 flex items-center justify-between gap-3 border-b border-cyan-300/10 pb-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.28em] text-cyan-100/40">output stream</p>
                <p className="mt-1 text-sm text-cyan-100/70">Fluxo conversacional da operacao</p>
              </div>
              {!speechSupported ? (
                <p className="text-[11px] uppercase tracking-[0.2em] text-cyan-100/35">voz indisponivel</p>
              ) : null}
            </div>

            <div className="space-y-4">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`rounded-[22px] border px-4 py-4 ${message.role === 'jarvis' ? 'border-cyan-300/12 bg-cyan-300/6' : 'ml-auto max-w-[88%] border-white/10 bg-white/[0.05]'}`}
                >
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <p className="text-[11px] uppercase tracking-[0.28em] text-cyan-100/40">
                      {message.role === 'jarvis' ? 'JARVIS' : 'Operador'}
                    </p>
                    {message.role === 'jarvis' ? (
                      <button
                        type="button"
                        onClick={() => speak(message)}
                        className="rounded-full border border-cyan-300/12 bg-cyan-300/5 px-3 py-1 text-[10px] uppercase tracking-[0.22em] text-cyan-100/75 transition hover:bg-cyan-300/10 hover:text-white"
                      >
                        Ouvir
                      </button>
                    ) : null}
                  </div>
                  <p className="text-sm leading-7 text-cyan-50/92">{message.content}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {quickActions.map((action) => (
              <button
                key={action}
                type="button"
                onClick={() => sendCommand(action)}
                className="rounded-full border border-cyan-300/12 bg-cyan-300/5 px-3 py-2 text-[11px] uppercase tracking-[0.2em] text-cyan-100/75 transition hover:bg-cyan-300/10 hover:text-white"
              >
                {action}
              </button>
            ))}
          </div>

          <div className="mt-5 rounded-[28px] border border-cyan-300/12 bg-[rgba(5,13,24,0.92)] p-3 shadow-[0_20px_42px_rgba(0,0,0,0.32)]">
            <div className="flex flex-col gap-3 md:flex-row md:items-end">
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    sendCommand(draft);
                  }
                }}
                className="min-h-[92px] flex-1 resize-none rounded-[22px] border border-transparent bg-transparent px-4 py-4 text-sm text-white outline-none placeholder:text-cyan-100/35"
                placeholder="Pergunte sobre o estado da operacao, handoffs, gargalos ou prioridade do dia."
              />
              <button
                type="button"
                onClick={() => sendCommand(draft)}
                className="rounded-[22px] border border-cyan-300/16 bg-cyan-300/10 px-5 py-4 text-sm text-cyan-50 transition hover:bg-cyan-300/16 md:min-w-[140px]"
              >
                Enviar
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-cyan-100/45">
            <p>
              Base real: {missions.length} missoes, {jobs.length} jobs e {handoffs.length} handoffs.
            </p>
            <p>
              Ultima leitura: {pipeline ? formatDateTime(pipeline.checkedAt) : '-'}.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
