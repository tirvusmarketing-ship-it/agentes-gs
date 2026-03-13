type JsonRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const asRecordArray = (value: unknown): JsonRecord[] =>
  Array.isArray(value) ? value.filter((item): item is JsonRecord => isRecord(item)) : [];

const asString = (value: unknown): string => (typeof value === 'string' ? value : '-');

const asNumber = (value: unknown): number | null => (typeof value === 'number' ? value : null);

const normalizeText = (value: unknown): string =>
  typeof value === 'string' ? value.toLowerCase() : '';

const isMenuScopePendingReason = (value: unknown): boolean => {
  const text = normalizeText(value);
  return (
    text.includes('read_online_store_navigation') ||
    text.includes('write_online_store_navigation') ||
    text.includes('escopo shopify insuficiente para menus') ||
    text.includes('menus reais exigem os escopos shopify')
  );
};

const isMenuScopePendingAction = (value: JsonRecord): boolean =>
  asString(value.area) === 'menus' && isMenuScopePendingReason(value.reason);

const actionLabel = (value: unknown): string => {
  switch (value) {
    case 'created':
      return 'Criado';
    case 'updated':
      return 'Atualizado';
    case 'reused':
      return 'Reutilizado';
    case 'failed':
      return 'Falhou';
    case 'pending_manual_action':
      return 'Acao manual';
    default:
      return '-';
  }
};

const actionStyle = (value: unknown): string => {
  switch (value) {
    case 'created':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'updated':
      return 'border-sky-200 bg-sky-50 text-sky-700';
    case 'reused':
      return 'border-slate-200 bg-slate-100 text-slate-700';
    case 'failed':
      return 'border-rose-200 bg-rose-50 text-rose-700';
    case 'pending_manual_action':
      return 'border-amber-200 bg-amber-50 text-amber-700';
    default:
      return 'border-slate-200 bg-slate-50 text-slate-600';
  }
};

const gateLabel = (value: unknown): string => {
  switch (value) {
    case 'correction_required':
      return 'Correcao necessaria';
    case 'visual_pending':
      return 'Visual pendente';
    default:
      return 'Aguardando revisao';
  }
};

const visualStatusLabel = (value: unknown): string => {
  switch (value) {
    case 'applied':
      return 'Aplicado';
    case 'partial_applied':
      return 'Parcial';
    case 'pending_manual_action':
      return 'Pendente';
    default:
      return '-';
  }
};

const visualStatusStyle = (value: unknown): string => {
  switch (value) {
    case 'applied':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'partial_applied':
      return 'border-amber-200 bg-amber-50 text-amber-700';
    case 'pending_manual_action':
      return 'border-rose-200 bg-rose-50 text-rose-700';
    default:
      return 'border-slate-200 bg-slate-50 text-slate-600';
  }
};

const cloneModeLabel = (value: unknown): string => {
  switch (value) {
    case 'exact_clone_authorized':
      return 'Clone exato autorizado';
    case 'inspired_clone':
      return 'Clone inspirado';
    default:
      return '-';
  }
};

const assetPolicyLabel = (value: unknown): string => {
  switch (value) {
    case 'reuse_authorized':
      return 'Reuse autorizado';
    case 'generate_new':
      return 'Gerar novos assets';
    case 'manual_required':
      return 'Manual';
    default:
      return '-';
  }
};

const menuActionLabel = (menu: JsonRecord): string =>
  menu.action === 'pending_manual_action' && isMenuScopePendingReason(menu.errorMessage)
    ? 'Pendente escopo Shopify'
    : actionLabel(menu.action);

const manualActionTitle = (item: JsonRecord): string =>
  isMenuScopePendingAction(item)
    ? 'menus / escopo_app_shopify'
    : `${asString(item.area)} / ${asString(item.key)}`;

export function CreationOperationSummary({
  result,
  title = 'Aplicacao real na Shopify',
}: {
  result: JsonRecord | null;
  title?: string;
}) {
  if (!result) {
    return null;
  }

  const review = isRecord(result.review) ? result.review : null;
  const artifacts = isRecord(result.artifacts) ? result.artifacts : null;
  const bootstrap = artifacts && isRecord(artifacts.bootstrap) ? artifacts.bootstrap : null;
  const shopifyContext =
    bootstrap && isRecord(bootstrap.shopifyContext) ? bootstrap.shopifyContext : null;
  const presetWrapper = artifacts && isRecord(artifacts.preset) ? artifacts.preset : null;
  const preset = presetWrapper && isRecord(presetWrapper.preset) ? presetWrapper.preset : null;
  const productsWrapper = artifacts && isRecord(artifacts.products) ? artifacts.products : null;
  const productsPayload =
    productsWrapper && isRecord(productsWrapper.products) ? productsWrapper.products : null;
  const visualBlueprint =
    artifacts && isRecord(artifacts.visualBlueprint) ? artifacts.visualBlueprint : null;
  const visualApplicationDirect =
    artifacts && isRecord(artifacts.visualApplication) ? artifacts.visualApplication : null;
  const visualApplication =
    visualApplicationDirect ??
    (visualBlueprint && isRecord(visualBlueprint.visualApplication)
      ? visualBlueprint.visualApplication
      : null);

  const pages = asRecordArray(preset?.pages);
  const menus = asRecordArray(preset?.menus);
  const products = asRecordArray(productsPayload?.products);
  const pendingManualActions = asRecordArray(review?.pendingManualActions);
  const menuScopePendingActions = pendingManualActions.filter((item) =>
    isMenuScopePendingAction(item),
  );
  const visualSummary =
    review && isRecord(review.visualSummary)
      ? review.visualSummary
      : visualApplication && isRecord(visualApplication.visualApplicationSummary)
        ? visualApplication.visualApplicationSummary
        : null;
  const appliedThemeSettings = asRecordArray(visualApplication?.appliedThemeSettings);
  const appliedSections = asRecordArray(visualApplication?.appliedSections);
  const partialAppliedSections = asRecordArray(visualApplication?.partialAppliedSections);
  const pendingAssets = asRecordArray(visualApplication?.pendingAssets);
  const pendingVisualActions = asRecordArray(visualApplication?.pendingManualActions);
  const assetGenerationPlan =
    visualBlueprint && isRecord(visualBlueprint.assetGenerationPlan)
      ? visualBlueprint.assetGenerationPlan
      : null;
  const assetPlanItems = asRecordArray(assetGenerationPlan?.assets);
  const visualGenerationSummary =
    visualBlueprint && isRecord(visualBlueprint.visualGenerationSummary)
      ? visualBlueprint.visualGenerationSummary
      : null;
  const visualAi =
    visualBlueprint && isRecord(visualBlueprint.ai) ? visualBlueprint.ai : null;
  const ninaAi =
    visualAi && isRecord(visualAi.nina) ? visualAi.nina : null;

  if (!review && !preset && !productsPayload && !shopifyContext && !visualBlueprint) {
    return null;
  }

  return (
    <section className="creation-summary grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
      <article className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">{title}</p>
        {menuScopePendingActions.length > 0 ? (
          <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm font-semibold text-amber-900">
              Menus aguardando escopo do app Shopify
            </p>
            <p className="mt-1 text-sm text-amber-800">
              Nao houve falha do sistema. Atualize os escopos de navegacao do app, atualize ou
              reinstale a instalacao da loja e reexecute o job para tentar novamente
              menuCreate/menuUpdate.
            </p>
          </div>
        ) : null}
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Shopify alvo</p>
            <p className="mt-2 text-sm font-semibold text-slate-900">
              {asString(shopifyContext?.myshopifyDomain)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{asString(shopifyContext?.shopName)}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Gate final</p>
            <p className="mt-2 text-sm font-semibold uppercase tracking-wide text-slate-900">
              {gateLabel(review?.evaluation)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Quality score: {asNumber(review?.qualityScore) ?? '-'}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Paginas</p>
            <p className="mt-2 text-sm font-semibold text-slate-900">
              {typeof review?.pagesSummary === 'object' &&
              review.pagesSummary &&
              'ready' in review.pagesSummary
                ? `${String((review.pagesSummary as JsonRecord).ready)} / ${String((review.pagesSummary as JsonRecord).required)} prontas`
                : `${pages.length} mapeadas`}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Menus</p>
            <p className="mt-2 text-sm font-semibold text-slate-900">
              {typeof review?.menusSummary === 'object' &&
              review.menusSummary &&
              'ready' in review.menusSummary
                ? `${String((review.menusSummary as JsonRecord).ready)} / ${String((review.menusSummary as JsonRecord).required)} prontos`
                : `${menus.length} mapeados`}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {menuScopePendingActions.length > 0
                ? `${menuScopePendingActions.length} pendencia(s) de escopo do app`
                : 'Sem bloqueio operacional de escopo'}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Produtos</p>
            <p className="mt-2 text-sm font-semibold text-slate-900">
              {typeof review?.productsSummary === 'object' &&
              review.productsSummary &&
              'ready' in review.productsSummary
                ? `${String((review.productsSummary as JsonRecord).ready)} / ${String((review.productsSummary as JsonRecord).required)} prontos`
                : `${products.length} sincronizados`}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Camada visual</p>
            <div className="mt-2 flex items-center gap-2">
              <span
                className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold uppercase tracking-wide ${visualStatusStyle(visualSummary?.status)}`}
              >
                {visualStatusLabel(visualSummary?.status)}
              </span>
              <span className="text-xs text-slate-500">
                Score visual: {asNumber(visualSummary?.visualQualityScore) ?? '-'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {visualSummary
                ? `${String(visualSummary.applied ?? '-')} aplicadas, ${String(visualSummary.partial ?? '-')} parciais, ${String(visualSummary.pending ?? '-')} pendentes`
                : visualBlueprint
                  ? 'Blueprint visual pronto, aplicacao ainda nao persistida'
                  : 'Sem blueprint visual'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {cloneModeLabel(visualBlueprint?.cloneMode)} | {assetPolicyLabel(visualBlueprint?.assetPolicy)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Pendencias</p>
            <p className="mt-2 text-sm font-semibold text-slate-900">
              {pendingManualActions.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Assets faltantes: {pendingAssets.length}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Plano de assets</p>
            <p className="mt-2 text-sm font-semibold text-slate-900">
              {assetPlanItems.length} item(ns) planejados
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Quality visual: {asNumber(visualGenerationSummary?.qualityScore) ?? '-'}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">IA da Nina</p>
            <p className="mt-2 text-sm font-semibold text-slate-900">
              {ninaAi ? 'Ativa' : 'Nao registrada'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {typeof ninaAi?.rationaleSummary === 'string'
                ? ninaAi.rationaleSummary
                : 'Sem rationale resumido persistido.'}
            </p>
          </div>
        </div>
      </article>

      <article className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          Estrutura e visual aplicados
        </p>
        <div className="mt-5 space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Paginas institucionais
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {pages.length === 0 ? (
                <span className="text-sm text-slate-500">Nenhuma pagina.</span>
              ) : null}
              {pages.map((page) => (
                <span
                  key={`${asString(page.slug)}-${asString(page.externalPageId)}`}
                  className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${actionStyle(page.action)}`}
                >
                  {page.title
                    ? `${asString(page.title)} - ${actionLabel(page.action)}`
                    : actionLabel(page.action)}
                </span>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Menus</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {menus.length === 0 ? (
                <span className="text-sm text-slate-500">Nenhum menu.</span>
              ) : null}
              {menus.map((menu) => (
                <span
                  key={`${asString(menu.location)}-${asString(menu.externalMenuId)}`}
                  className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${actionStyle(menu.action)}`}
                >
                  {menu.name
                    ? `${asString(menu.name)} - ${menuActionLabel(menu)}`
                    : menuActionLabel(menu)}
                </span>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Produtos</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {products.length === 0 ? (
                <span className="text-sm text-slate-500">Nenhum produto.</span>
              ) : null}
              {products.map((product) => (
                <span
                  key={`${asString(product.handle)}-${asString(product.externalProductId)}`}
                  className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${actionStyle(product.action)}`}
                >
                  {product.title
                    ? `${asString(product.title)} - ${actionLabel(product.action)}`
                    : actionLabel(product.action)}
                </span>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Settings de tema aplicados
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {appliedThemeSettings.length === 0 ? (
                <span className="text-sm text-slate-500">Nenhum setting visual aplicado.</span>
              ) : null}
              {appliedThemeSettings.map((setting) => (
                <span
                  key={`${asString(setting.key)}-${asString(setting.source)}`}
                  className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${setting.action === 'updated' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-100 text-slate-700'}`}
                >
                  {asString(setting.key)} - {actionLabel(setting.action)}
                </span>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Secoes visuais aplicadas
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {appliedSections.length === 0 ? (
                <span className="text-sm text-slate-500">Nenhuma secao visual aplicada.</span>
              ) : null}
              {appliedSections.map((section) => (
                <span
                  key={`${asString(section.key)}-${asString(section.themeSectionId)}`}
                  className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${section.action === 'updated' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-100 text-slate-700'}`}
                >
                  {asString(section.key)} - {actionLabel(section.action)}
                </span>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Secoes parcialmente aplicadas
            </p>
            {partialAppliedSections.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">Nenhuma secao parcial registrada.</p>
            ) : (
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
                {partialAppliedSections.map((section) => (
                  <li
                    key={`${asString(section.key)}-${asString(section.themeSectionId)}`}
                    className="rounded-xl border border-amber-200 bg-amber-50 p-3"
                  >
                    <p className="font-medium text-amber-900">{asString(section.key)}</p>
                    <p className="mt-1 text-amber-800">{asString(section.notes)}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Inteligencia visual
            </p>
            {visualGenerationSummary || assetGenerationPlan ? (
              <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                <p>
                  Clone mode: <span className="font-medium text-slate-900">{cloneModeLabel(visualBlueprint?.cloneMode)}</span>
                </p>
                <p className="mt-1">
                  Politica de asset:{' '}
                  <span className="font-medium text-slate-900">{assetPolicyLabel(visualBlueprint?.assetPolicy)}</span>
                </p>
                <p className="mt-1">
                  Reuse autorizado: {asNumber(visualGenerationSummary?.reusedAuthorized) ?? 0} |
                  Gerados novos: {asNumber(visualGenerationSummary?.generatedNew) ?? 0} | Manual:{' '}
                  {asNumber(visualGenerationSummary?.manualRequired) ?? 0}
                </p>
                {typeof visualGenerationSummary?.rationaleSummary === 'string' ? (
                  <p className="mt-2 text-slate-600">{visualGenerationSummary.rationaleSummary}</p>
                ) : null}
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-600">Sem planejamento visual de IA persistido.</p>
            )}
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Assets faltantes
            </p>
            {pendingAssets.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">Nenhum asset pendente registrado.</p>
            ) : (
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
                {pendingAssets.map((asset) => (
                  <li
                    key={`${asString(asset.key)}-${asString(asset.requiredFor)}`}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                  >
                    <p className="font-medium text-slate-900">{asString(asset.title)}</p>
                    <p className="mt-1 text-slate-600">
                      {asString(asset.requiredFor)}: {asString(asset.reason)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Pendencias operacionais
            </p>
            {pendingManualActions.length === 0 && pendingVisualActions.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">Nenhuma pendencia manual registrada.</p>
            ) : (
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
                {pendingManualActions.map((item) => (
                  <li
                    key={`${asString(item.area)}-${asString(item.key)}`}
                    className="rounded-xl border border-amber-200 bg-amber-50 p-3"
                  >
                    <p className="font-medium text-amber-900">{manualActionTitle(item)}</p>
                    <p className="mt-1 text-amber-800">{asString(item.reason)}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </article>
    </section>
  );
}
