'use client';

import {
  createCaioJobRequestSchema,
  type CreateCaioJobRequest,
  type NinaAssetPolicy,
  type NinaCloneMode,
  type NinaSourceOwnership
} from '@gsgroup/schemas';
import { Button } from '@gsgroup/ui';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  getCaioJobCreationInfraState,
  dashboardApi,
} from '../lib/api';

type CaioMode =
  | 'create_from_scratch'
  | 'clone_internal_store'
  | 'external_reference_blueprint'
  | 'setup_and_clone';

type CloneType = 'public_visual_only' | 'visual_and_products' | 'products_only';

interface NewCaioJobFormProps {
  initialApiAvailable: boolean;
  initialCreationAvailable: boolean;
  initialInfraMessage: string;
}

const modeLabel: Record<CaioMode, string> = {
  create_from_scratch: 'Criar do zero',
  clone_internal_store: 'Clonar loja interna',
  external_reference_blueprint: 'Blueprint externo',
  setup_and_clone: 'Setup + clone'
};

const cloneTypeLabel: Record<CloneType, string> = {
  public_visual_only: 'Somente visual publico',
  visual_and_products: 'Visual + produtos',
  products_only: 'Somente produtos'
};

const cloneModeLabel: Record<NinaCloneMode, string> = {
  exact_clone_authorized: 'Clone exato autorizado',
  inspired_clone: 'Clone inspirado'
};

const sourceOwnershipLabel: Record<NinaSourceOwnership, string> = {
  owned: 'Origem propria',
  licensed: 'Origem licenciada',
  third_party_reference: 'Referencia de terceiro'
};

const assetPolicyLabel: Record<NinaAssetPolicy, string> = {
  reuse_authorized: 'Reusar autorizado',
  generate_new: 'Gerar novo',
  manual_required: 'Manual'
};

const fieldClassName =
  'rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition focus:border-emerald-300/20';

const fieldLabel: Record<string, string> = {
  mode: 'Modo',
  requestedByUserId: 'Solicitante',
  projectName: 'Nome do projeto',
  brandName: 'Nome da marca',
  market: 'Mercado',
  language: 'Idioma',
  currency: 'Moeda',
  cloneType: 'Tipo de clonagem',
  cloneMode: 'Modo de clone visual',
  sourceOwnership: 'Ownership da referencia',
  assetPolicy: 'Politica de assets',
  sourceUrl: 'URL de referencia',
  sourceStoreId: 'ID da loja interna',
  notes: 'Observacoes'
};

const translateIssue = (issue: { path: (string | number)[]; message: string; code: string }): string => {
  const path = issue.path.length > 0 ? String(issue.path[0]) : 'root';
  const label = fieldLabel[path] ?? path;

  if (issue.message.includes('Invalid url')) {
    return `${label}: informe uma URL valida.`;
  }

  if (issue.message.includes('requires sourceStoreId or sourceUrl')) {
    return 'No modo setup + clone, informe URL de referencia ou ID da loja interna.';
  }

  if (issue.code === 'too_small') {
    return `${label}: valor informado e muito curto.`;
  }

  if (issue.code === 'invalid_type') {
    return `${label}: valor invalido.`;
  }

  return `${label}: ${issue.message}`;
};

export const NewCaioJobForm = ({
  initialApiAvailable,
  initialCreationAvailable,
  initialInfraMessage
}: NewCaioJobFormProps) => {
  const router = useRouter();
  const [mode, setMode] = useState<CaioMode>('create_from_scratch');
  const [projectName, setProjectName] = useState('Projeto Operacional');
  const [brandName, setBrandName] = useState('Nova Marca');
  const [market, setMarket] = useState('BR');
  const [language, setLanguage] = useState('pt-BR');
  const [currency, setCurrency] = useState('BRL');
  const [sourceUrl, setSourceUrl] = useState('');
  const [sourceStoreId, setSourceStoreId] = useState('');
  const [cloneType, setCloneType] = useState<CloneType>('visual_and_products');
  const [cloneMode, setCloneMode] = useState<NinaCloneMode>('inspired_clone');
  const [sourceOwnership, setSourceOwnership] = useState<NinaSourceOwnership>('third_party_reference');
  const [assetPolicy, setAssetPolicy] = useState<NinaAssetPolicy>('generate_new');
  const [notes, setNotes] = useState('');
  const [requestedByUserId, setRequestedByUserId] = useState('operator');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [apiAvailable, setApiAvailable] = useState(initialApiAvailable);
  const [creationAvailable, setCreationAvailable] = useState(initialCreationAvailable);
  const [infraMessage, setInfraMessage] = useState(initialInfraMessage);
  const [refreshingInfra, setRefreshingInfra] = useState(false);

  const requiresSourceUrl = useMemo(() => mode === 'external_reference_blueprint', [mode]);
  const requiresSourceStoreId = useMemo(() => mode === 'clone_internal_store', [mode]);
  const setupAndCloneNeedsAnySource = useMemo(() => mode === 'setup_and_clone', [mode]);

  const refreshInfrastructureStatus = async (): Promise<void> => {
    setRefreshingInfra(true);

    try {
      const infraState = await getCaioJobCreationInfraState();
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

  const buildPayload = (): CreateCaioJobRequest => {
    const payload: Record<string, unknown> = {
      mode,
      requestedByUserId: requestedByUserId.trim(),
      projectName: projectName.trim(),
      brandName: brandName.trim(),
      market: market.trim(),
      language: language.trim(),
      currency: currency.trim().toUpperCase(),
      cloneType,
      cloneMode,
      sourceOwnership,
      assetPolicy,
      ...(notes.trim() ? { notes: notes.trim() } : {})
    };

    if (sourceUrl.trim()) {
      payload.sourceUrl = sourceUrl.trim();
    }

    if (sourceStoreId.trim()) {
      payload.sourceStoreId = sourceStoreId.trim();
    }

    const parsed = createCaioJobRequestSchema.safeParse(payload);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const validationMessage = firstIssue
        ? translateIssue(firstIssue)
        : 'Dados do formulario invalidos.';
      throw new Error(validationMessage);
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
            ? 'API online, mas a infraestrutura para criar execucoes nao esta pronta.'
            : 'API indisponivel. Aguarde a recuperacao para criar a execucao.',
        );
      }

      const payload = buildPayload();
      const response = await dashboardApi.createCaioJob(payload);

      setSuccessMessage('Missao criada com sucesso. Enzo assume a execucao operacional sob supervisao do Caio.');
      router.push(`/jobs/${response.jobId}`);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Nao foi possivel criar a execucao.',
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
          <h1 className="text-2xl font-semibold tracking-tight text-white">Nova missao do time de criacao</h1>
          <p className="mt-1 text-sm text-slate-400">
            Caio vai planejar a missao e delegar a execucao para Enzo, Livia, Diego, Nina e Bruna.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm">
          <p className="font-semibold text-slate-200">Status da infraestrutura</p>
          <p className={infraTone}>{infraMessage}</p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <label className="grid gap-2 text-sm text-slate-300">
          Modo de execucao
          <select
            value={mode}
            onChange={(event) => setMode(event.target.value as CaioMode)}
            className={fieldClassName}
          >
            {Object.entries(modeLabel).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-2 text-sm text-slate-300">
          Tipo de clonagem
          <select
            value={cloneType}
            onChange={(event) => setCloneType(event.target.value as CloneType)}
            className={fieldClassName}
          >
            {Object.entries(cloneTypeLabel).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-2 text-sm text-slate-300">
          Modo de clone visual
          <select
            value={cloneMode}
            onChange={(event) => setCloneMode(event.target.value as NinaCloneMode)}
            className={fieldClassName}
          >
            {Object.entries(cloneModeLabel).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-2 text-sm text-slate-300">
          Ownership da referencia
          <select
            value={sourceOwnership}
            onChange={(event) => setSourceOwnership(event.target.value as NinaSourceOwnership)}
            className={fieldClassName}
          >
            {Object.entries(sourceOwnershipLabel).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-2 text-sm text-slate-300">
          Politica de assets
          <select
            value={assetPolicy}
            onChange={(event) => setAssetPolicy(event.target.value as NinaAssetPolicy)}
            className={fieldClassName}
          >
            {Object.entries(assetPolicyLabel).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-2 text-sm text-slate-300">
          Nome do projeto
          <input
            value={projectName}
            onChange={(event) => setProjectName(event.target.value)}
            className={fieldClassName}
            required
          />
        </label>

        <label className="grid gap-2 text-sm text-slate-300">
          Nome da marca
          <input
            value={brandName}
            onChange={(event) => setBrandName(event.target.value)}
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

        <label className="grid gap-2 text-sm text-slate-300">
          Idioma
          <input
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
            className={fieldClassName}
            required
          />
        </label>

        <label className="grid gap-2 text-sm text-slate-300">
          Moeda
          <input
            value={currency}
            onChange={(event) => setCurrency(event.target.value.toUpperCase())}
            className={fieldClassName}
            required
            minLength={3}
            maxLength={3}
          />
        </label>

        <label className="grid gap-2 text-sm text-slate-300">
          Solicitante interno
          <input
            value={requestedByUserId}
            onChange={(event) => setRequestedByUserId(event.target.value)}
            className={fieldClassName}
            required
          />
        </label>

        <label className="grid gap-2 text-sm text-slate-300 md:col-span-2">
          URL da loja de referencia
          <input
            value={sourceUrl}
            onChange={(event) => setSourceUrl(event.target.value)}
            className={fieldClassName}
            placeholder="https://loja-referencia.com"
            required={requiresSourceUrl}
          />
          {requiresSourceUrl ? (
            <span className="text-xs text-slate-500">Obrigatorio para o modo blueprint externo.</span>
          ) : null}
        </label>

        <label className="grid gap-2 text-sm text-slate-300 md:col-span-2">
          ID da loja interna de referencia
          <input
            value={sourceStoreId}
            onChange={(event) => setSourceStoreId(event.target.value)}
            className={fieldClassName}
            placeholder="internal_store_001"
            required={requiresSourceStoreId}
          />
          {requiresSourceStoreId ? (
            <span className="text-xs text-slate-500">Obrigatorio para o modo clonar loja interna.</span>
          ) : null}
          {setupAndCloneNeedsAnySource ? (
            <span className="text-xs text-slate-500">
              Para setup + clone, informe URL de referencia ou ID de loja interna.
            </span>
          ) : null}
        </label>

        <label className="grid gap-2 text-sm text-slate-300 md:col-span-2">
          Observacoes operacionais
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className={`${fieldClassName} min-h-28`}
            placeholder="Contexto adicional para a execucao."
          />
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
          {submitting ? 'Criando execucao...' : 'Criar execucao'}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.push('/')}>
          Voltar ao dashboard
        </Button>
        <Button type="button" variant="secondary" onClick={() => void refreshInfrastructureStatus()} disabled={refreshingInfra}>
          {refreshingInfra ? 'Atualizando status...' : 'Atualizar status da infraestrutura'}
        </Button>
      </div>
    </form>
  );
};
