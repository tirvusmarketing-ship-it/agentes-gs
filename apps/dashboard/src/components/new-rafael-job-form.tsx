'use client';

import { opportunityMiningRequestSchema, type OpportunityMiningRequest } from '@gsgroup/schemas';
import { Button } from '@gsgroup/ui';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { dashboardApi, getWorkflowCreationInfraState } from '../lib/api';

interface NewRafaelJobFormProps {
  initialApiAvailable: boolean;
  initialCreationAvailable: boolean;
  initialInfraMessage: string;
}

const fieldClassName =
  'rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition focus:border-emerald-300/20';

const fieldLabel: Record<string, string> = {
  requestedByUserId: 'Solicitante',
  storeUrl: 'URL da loja',
  niche: 'Nicho',
  market: 'Mercado',
  notes: 'Notas',
  adLibraryLinks: 'Links da biblioteca de anuncios',
  productHints: 'Pistas de produto',
  observedProducts: 'Produtos observados',
  estimatedTrafficHint: 'Hint de trafego',
  analystNotes: 'Notas do analista',
  manualSignals: 'Sinais manuais',
  confidenceOverride: 'Override de confianca'
};

const translateIssue = (issue: { path: (string | number)[]; message: string; code: string }): string => {
  const path = issue.path.length > 0 ? String(issue.path[0]) : 'root';
  const label = fieldLabel[path] ?? path;

  if (issue.message.includes('Invalid url')) {
    return `${label}: informe uma URL valida.`;
  }

  if (issue.code === 'too_small') {
    return `${label}: valor informado e muito curto.`;
  }

  if (issue.code === 'invalid_type') {
    return `${label}: valor invalido.`;
  }

  return `${label}: ${issue.message}`;
};

const splitLines = (value: string): string[] =>
  value
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);

const parseOptionalScore = (value: string): number | undefined => {
  const normalized = value.trim();
  if (!normalized) {
    return undefined;
  }

  const parsed = Number(normalized.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : undefined;
};

const parseManualSignals = (
  value: string,
): Array<{
  source: 'operator' | 'analyst' | 'client' | 'external_tool';
  signalType: 'ad' | 'traffic' | 'product' | 'market' | 'risk';
  note: string;
  confidence?: number;
}> => {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const pipeSegments = line.split('|').map((segment) => segment.trim());
      if (pipeSegments.length >= 3) {
        const [signalType, source, note, confidence] = pipeSegments;
        const baseSignal = {
          signalType: signalType as 'ad' | 'traffic' | 'product' | 'market' | 'risk',
          source: source as 'operator' | 'analyst' | 'client' | 'external_tool',
          note: note ?? ''
        };
        const parsedConfidence = parseOptionalScore(confidence ?? '');
        return {
          ...baseSignal,
          ...(parsedConfidence !== undefined ? { confidence: parsedConfidence } : {})
        };
      }

      const colonIndex = line.indexOf(':');
      if (colonIndex > 0) {
        const signalType = line.slice(0, colonIndex).trim();
        const note = line.slice(colonIndex + 1).trim();
        return {
          signalType: signalType as 'ad' | 'traffic' | 'product' | 'market' | 'risk',
          source: 'analyst' as const,
          note
        };
      }

      return {
        signalType: 'market' as const,
        source: 'analyst' as const,
        note: line
      };
    });
};

export const NewRafaelJobForm = ({
  initialApiAvailable,
  initialCreationAvailable,
  initialInfraMessage
}: NewRafaelJobFormProps) => {
  const router = useRouter();
  const [requestedByUserId, setRequestedByUserId] = useState('operator');
  const [storeUrl, setStoreUrl] = useState('https://example-store.test');
  const [niche, setNiche] = useState('beleza');
  const [market, setMarket] = useState('BR');
  const [notes, setNotes] = useState('');
  const [adLibraryLinks, setAdLibraryLinks] = useState('');
  const [productHints, setProductHints] = useState('');
  const [observedProducts, setObservedProducts] = useState('');
  const [estimatedTrafficHint, setEstimatedTrafficHint] = useState('');
  const [analystNotes, setAnalystNotes] = useState('');
  const [manualSignals, setManualSignals] = useState('');
  const [confidenceOverride, setConfidenceOverride] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [apiAvailable, setApiAvailable] = useState(initialApiAvailable);
  const [creationAvailable, setCreationAvailable] = useState(initialCreationAvailable);
  const [infraMessage, setInfraMessage] = useState(initialInfraMessage);
  const [refreshingInfra, setRefreshingInfra] = useState(false);

  const refreshInfrastructureStatus = async (): Promise<void> => {
    setRefreshingInfra(true);

    try {
      const infraState = await getWorkflowCreationInfraState();
      setApiAvailable(infraState.apiAvailable);
      setCreationAvailable(infraState.creationAvailable);
      setInfraMessage(infraState.message);
    } catch (error) {
      setApiAvailable(false);
      setCreationAvailable(false);
      setInfraMessage(
        error instanceof Error ? error.message : 'Nao foi possivel verificar a infraestrutura.',
      );
    } finally {
      setRefreshingInfra(false);
    }
  };

  useEffect(() => {
    void refreshInfrastructureStatus();
  }, []);

  const buildPayload = (): OpportunityMiningRequest => {
    const payload: Record<string, unknown> = {
      requestedByUserId: requestedByUserId.trim(),
      storeUrl: storeUrl.trim(),
      niche: niche.trim(),
      market: market.trim(),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(splitLines(adLibraryLinks).length > 0 ? { adLibraryLinks: splitLines(adLibraryLinks) } : {}),
      ...(splitLines(productHints).length > 0 ? { productHints: splitLines(productHints) } : {}),
      ...(splitLines(observedProducts).length > 0
        ? { observedProducts: splitLines(observedProducts) }
        : {}),
      ...(parseOptionalScore(estimatedTrafficHint) !== undefined
        ? { estimatedTrafficHint: parseOptionalScore(estimatedTrafficHint) }
        : {}),
      ...(analystNotes.trim() ? { analystNotes: analystNotes.trim() } : {}),
      ...(parseManualSignals(manualSignals).length > 0
        ? { manualSignals: parseManualSignals(manualSignals) }
        : {}),
      ...(parseOptionalScore(confidenceOverride) !== undefined
        ? { confidenceOverride: parseOptionalScore(confidenceOverride) }
        : {})
    };

    const parsed = opportunityMiningRequestSchema.safeParse(payload);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      throw new Error(firstIssue ? translateIssue(firstIssue) : 'Dados do formulario invalidos.');
    }

    return parsed.data;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      if (!creationAvailable) {
        throw new Error(
          apiAvailable
            ? 'API online, mas a infraestrutura para abrir missoes ainda nao esta pronta.'
            : 'API indisponivel. Aguarde a recuperacao para criar a missao.',
        );
      }

      const payload = buildPayload();
      const response = await dashboardApi.createRafaelJob(payload);

      setSuccessMessage('Missao criada com sucesso. Rafael vai delegar a analise para Murilo, Felipe, Bianca e Helena.');
      router.push(`/missions/${response.missionId}`);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Nao foi possivel criar a missao.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const infraTone = !apiAvailable
    ? 'text-rose-300'
    : creationAvailable
      ? 'text-emerald-300'
      : 'text-amber-300';

  return (
    <form
      onSubmit={handleSubmit}
      className="grid gap-6 rounded-[32px] border border-white/10 bg-[linear-gradient(180deg,rgba(10,15,30,0.9),rgba(8,11,22,0.96))] p-6 shadow-[0_30px_100px_rgba(0,0,0,0.35)] md:p-8"
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Nova missao do time de oportunidades
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            JARVIS roteia para Rafael, que delega a analise para Murilo, Felipe, Bianca e Helena.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm">
          <p className="font-semibold text-slate-200">Status da infraestrutura</p>
          <p className={infraTone}>{infraMessage}</p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <label className="grid gap-2 text-sm text-slate-300">
          Solicitante interno
          <input
            value={requestedByUserId}
            onChange={(event) => setRequestedByUserId(event.target.value)}
            className={fieldClassName}
            required
          />
        </label>

        <label className="grid gap-2 text-sm text-slate-300">
          Mercado
          <input
            value={market}
            onChange={(event) => setMarket(event.target.value)}
            className={fieldClassName}
            required
          />
        </label>

        <label className="grid gap-2 text-sm text-slate-300 md:col-span-2">
          URL da loja analisada
          <input
            value={storeUrl}
            onChange={(event) => setStoreUrl(event.target.value)}
            className={fieldClassName}
            placeholder="https://loja-alvo.com"
            required
          />
        </label>

        <label className="grid gap-2 text-sm text-slate-300">
          Nicho
          <input
            value={niche}
            onChange={(event) => setNiche(event.target.value)}
            className={fieldClassName}
            required
          />
        </label>

        <label className="grid gap-2 text-sm text-slate-300">
          Notas operacionais
          <input
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className={fieldClassName}
            placeholder="Contexto adicional para a mineracao."
          />
        </label>

        <label className="grid gap-2 text-sm text-slate-300 md:col-span-2">
          Links de biblioteca de anuncios
          <textarea
            value={adLibraryLinks}
            onChange={(event) => setAdLibraryLinks(event.target.value)}
            className={`${fieldClassName} min-h-24`}
            placeholder="Um link por linha ou separado por virgula."
          />
        </label>

        <label className="grid gap-2 text-sm text-slate-300 md:col-span-2">
          Pistas de produto
          <textarea
            value={productHints}
            onChange={(event) => setProductHints(event.target.value)}
            className={`${fieldClassName} min-h-24`}
            placeholder="Produtos ou colecoes suspeitas, um por linha."
          />
        </label>

        <label className="grid gap-2 text-sm text-slate-300 md:col-span-2">
          Produtos observados na loja
          <textarea
            value={observedProducts}
            onChange={(event) => setObservedProducts(event.target.value)}
            className={`${fieldClassName} min-h-24`}
            placeholder="Produtos vistos publicamente, um por linha."
          />
        </label>

        <label className="grid gap-2 text-sm text-slate-300">
          Hint de trafego mensal
          <input
            value={estimatedTrafficHint}
            onChange={(event) => setEstimatedTrafficHint(event.target.value)}
            className={fieldClassName}
            placeholder="Ex.: 45000"
            inputMode="numeric"
          />
        </label>

        <label className="grid gap-2 text-sm text-slate-300">
          Override de confianca
          <input
            value={confidenceOverride}
            onChange={(event) => setConfidenceOverride(event.target.value)}
            className={fieldClassName}
            placeholder="0 a 100, opcional"
            inputMode="numeric"
          />
        </label>

        <label className="grid gap-2 text-sm text-slate-300 md:col-span-2">
          Notas do analista
          <textarea
            value={analystNotes}
            onChange={(event) => setAnalystNotes(event.target.value)}
            className={`${fieldClassName} min-h-24`}
            placeholder="Observacoes qualitativas que devem influenciar o relatorio executivo."
          />
        </label>

        <label className="grid gap-2 text-sm text-slate-300 md:col-span-2">
          Sinais manuais estruturados
          <textarea
            value={manualSignals}
            onChange={(event) => setManualSignals(event.target.value)}
            className={`${fieldClassName} min-h-28`}
            placeholder={[
              'Formato por linha: tipo|fonte|nota|confianca',
              'Ex.: ad|analyst|Criativo com prova social e CTA agressivo|82',
              'Atalhos aceitos: traffic: loja com pico apos campanha'
            ].join('\n')}
          />
          <span className="text-xs text-slate-500">
            Tipos: ad, traffic, product, market, risk. Fontes: operator, analyst, client, external_tool.
          </span>
        </label>
      </div>

      {errorMessage ? (
        <div className="rounded-2xl border border-rose-300/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
          {errorMessage}
        </div>
      ) : null}

      {successMessage ? (
        <div className="rounded-2xl border border-emerald-300/20 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-100">
          {successMessage}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={submitting || !creationAvailable}>
          {submitting ? 'Criando missao...' : 'Criar missao de oportunidades'}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.push('/')}>
          Voltar ao dashboard
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={() => void refreshInfrastructureStatus()}
          disabled={refreshingInfra}
        >
          {refreshingInfra ? 'Atualizando status...' : 'Atualizar status da infraestrutura'}
        </Button>
      </div>
    </form>
  );
};
