import type { AgentReasoningService } from '@gsgroup/ai';
import { generateId, type StructuredLogger } from '@gsgroup/core';
import type { CaioExecutionInput } from '@gsgroup/schemas';
import {
  ShopifyRequestError,
  ShopifyThemeVisualAdapter,
  type ShopifyAdapter,
  type ShopifyThemeAssetGenerationPlan,
  type ShopifyThemeMutationLevel,
  type ShopifyThemeVisualApplicationInput,
  type ShopifyThemeVisualAssetPolicy,
  type ShopifyThemeVisualCloneMode,
  type ShopifyThemeVisualGenerationSummary,
  type ShopifyThemeVisualSourceOwnership,
} from '@gsgroup/shopify';
import type {
  ApplyOperationalPresetOutput,
  ApplyVisualThemeOutput,
  CaioPendingManualAction,
  CaioTools,
  CreateAuditLogInput,
  CreateAuditLogOutput,
  CreateProjectRecordOutput,
  CreateStoreDraftOutput,
  GenerateVisualBlueprintOutput,
  MarkReadyForReviewOutput,
  PrepareProductsImportOutput,
  PreparedProductDraft,
} from './caio-tools';
import type {
  NinaVisualAssetIntelligenceAIPayload,
  NinaVisualAssetPromptInput,
} from '../services/agent-prompt-registry';

const toSlug = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\\s-]/g, '')
    .replace(/\\s+/g, '-')
    .replace(/-+/g, '-');

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

const SHOPIFY_MENU_SCOPES = [
  'read_online_store_navigation',
  'write_online_store_navigation',
] as const;

const formatScopeList = (scopes: readonly string[]): string => scopes.join(', ');

const getTechnicalShopifyMessage = (error: unknown): string | null => {
  if (error instanceof ShopifyRequestError && error.details) {
    const technicalMessage = error.details.technicalMessage;
    return typeof technicalMessage === 'string' && technicalMessage.length > 0
      ? technicalMessage
      : null;
  }

  return null;
};

const buildMenuScopePendingMessage = (): string =>
  `Pendencia operacional: menus reais exigem os escopos Shopify ${formatScopeList(SHOPIFY_MENU_SCOPES)}. Atualize os escopos do app, publique uma nova versao, atualize ou reinstale a instalacao da loja e reexecute o job. Nao houve falha do sistema.`;

const marketDefaults = (market: string): { language: string; currency: string } => {
  if (market.toUpperCase() === 'BR') {
    return {
      language: 'pt-BR',
      currency: 'BRL',
    };
  }

  return {
    language: 'en',
    currency: 'USD',
  };
};

const buildBrandStory = (input: CaioExecutionInput): string =>
  input.opportunityHandoff
    ? input.opportunityHandoff.handoffSummary
    : `Brand story inicial para ${input.brandName} no mercado ${input.market}.`;

const renderParagraphs = (paragraphs: string[]): string =>
  paragraphs.map((paragraph) => `<p>${paragraph}</p>`).join('');

const buildStandardPages = (input: CaioExecutionInput): ApplyOperationalPresetOutput['pages'] => {
  const brandStory = buildBrandStory(input);
  return [
    {
      slug: 'faq',
      handle: 'faq',
      title: 'FAQ',
      pageType: 'content' as const,
      content: {
        bodyHtml: renderParagraphs([`Perguntas frequentes sobre ${input.brandName}.`, brandStory]),
        generatedFrom: input.opportunityHandoff ? 'opportunity_handoff' : 'direct_request',
      },
    },
    {
      slug: 'contact-us',
      handle: 'contact-us',
      title: 'Contact Us',
      pageType: 'content' as const,
      content: {
        bodyHtml: renderParagraphs([
          `Canal oficial de contato da ${input.brandName}.`,
          `Mercado principal: ${input.market}.`,
        ]),
        generatedFrom: input.opportunityHandoff ? 'opportunity_handoff' : 'direct_request',
      },
    },
    {
      slug: 'track-your-order',
      handle: 'track-your-order',
      title: 'Track Your Order',
      pageType: 'content' as const,
      content: {
        bodyHtml: renderParagraphs([
          'Pagina padrao para acompanhamento de pedidos e atualizacoes logisticas.',
        ]),
        generatedFrom: input.opportunityHandoff ? 'opportunity_handoff' : 'direct_request',
      },
    },
    {
      slug: 'shipping-policy',
      handle: 'shipping-policy',
      title: 'Shipping Policy',
      pageType: 'legal' as const,
      content: {
        bodyHtml: renderParagraphs([
          `Politica de envio padrao para ${input.market}.`,
          'Prazos e condicoes sujeitos a validacao humana final.',
        ]),
        generatedFrom: input.opportunityHandoff ? 'opportunity_handoff' : 'direct_request',
      },
    },
    {
      slug: 'refund-policy',
      handle: 'refund-policy',
      title: 'Refund Policy',
      pageType: 'legal' as const,
      content: {
        bodyHtml: renderParagraphs([
          'Politica padrao de reembolso e trocas para operacao interna.',
        ]),
        generatedFrom: input.opportunityHandoff ? 'opportunity_handoff' : 'direct_request',
      },
    },
    {
      slug: 'privacy-policy',
      handle: 'privacy-policy',
      title: 'Privacy Policy',
      pageType: 'legal' as const,
      content: {
        bodyHtml: renderParagraphs(['Politica padrao de privacidade e tratamento de dados.']),
        generatedFrom: input.opportunityHandoff ? 'opportunity_handoff' : 'direct_request',
      },
    },
    {
      slug: 'terms-of-service',
      handle: 'terms-of-service',
      title: 'Terms of Service',
      pageType: 'legal' as const,
      content: {
        bodyHtml: renderParagraphs(['Termos de servico padrao para operacao interna.']),
        generatedFrom: input.opportunityHandoff ? 'opportunity_handoff' : 'direct_request',
      },
    },
  ];
};

const buildOperationalMenus = (
  pages: ApplyOperationalPresetOutput['pages'],
): ApplyOperationalPresetOutput['menus'] => {
  const pageByHandle = new Map(pages.map((page) => [page.handle ?? page.slug, page]));
  const pageItem = (handle: string, label: string) => {
    const page = pageByHandle.get(handle);
    return {
      label,
      slug: `/pages/${handle}`,
      type: 'PAGE' as const,
      url: `/pages/${handle}`,
      resourceId: page?.externalPageId ?? null,
    };
  };

  return [
    {
      name: 'Menu principal',
      location: 'main',
      handle: 'main-menu',
      items: [
        { label: 'Inicio', slug: '/', type: 'HTTP' as const, url: '/', resourceId: null },
        {
          label: 'Produtos',
          slug: '/collections/all',
          type: 'HTTP' as const,
          url: '/collections/all',
          resourceId: null,
        },
        pageItem('faq', 'FAQ'),
        pageItem('contact-us', 'Contact Us'),
        pageItem('track-your-order', 'Track Your Order'),
      ],
    },
    {
      name: 'Menu institucional',
      location: 'footer',
      handle: 'footer',
      items: [
        pageItem('shipping-policy', 'Shipping Policy'),
        pageItem('refund-policy', 'Refund Policy'),
        pageItem('privacy-policy', 'Privacy Policy'),
        pageItem('terms-of-service', 'Terms of Service'),
      ],
    },
  ];
};

const normalizeMenuItems = (
  items: Array<{
    label: string;
    type?: 'HTTP' | 'PAGE';
    url?: string | null;
    resourceId?: string | null;
  }>,
): string =>
  JSON.stringify(
    items.map((item) => ({
      label: item.label,
      type: item.type ?? 'HTTP',
      url: item.url ?? null,
      resourceId: item.resourceId ?? null,
    })),
  );

const buildProductDescription = (input: CaioExecutionInput, title: string): string => {
  const paragraphs = [
    `${title} preparado para catalogo inicial da ${input.brandName}.`,
    input.opportunityHandoff
      ? `Produto priorizado a partir do handoff do Rafael com score ${input.opportunityHandoff.opportunityScore}/100.`
      : `Produto inicial para o mercado ${input.market}.`,
    input.notes ?? 'Descricao inicial estruturada para revisao humana posterior.',
  ];
  return renderParagraphs(paragraphs);
};

const buildPreparedProducts = (input: CaioExecutionInput): PreparedProductDraft[] => {
  const rawProducts = input.opportunityHandoff?.detectedProducts.slice(0, 4) ?? [
    `${input.brandName} destaque`,
    `${input.brandName} kit premium`,
    `${input.brandName} best seller`,
  ];

  return rawProducts.map((title, index) => {
    const basePrice = 79 + index * 20;
    const isPrimaryOpportunityProduct = input.opportunityHandoff?.primaryProduct === title;
    return {
      title,
      handle: toSlug(title),
      price: basePrice,
      currency: input.currency,
      variants: isPrimaryOpportunityProduct
        ? [
            { title: 'Padrao', sku: `${toSlug(title).toUpperCase()}-STD`, price: basePrice },
            {
              title: 'Kit Duo',
              sku: `${toSlug(title).toUpperCase()}-DUO`,
              price: Math.round(basePrice * 1.8),
            },
          ]
        : [{ title: 'Padrao', sku: `${toSlug(title).toUpperCase()}-STD`, price: basePrice }],
      source: input.opportunityHandoff
        ? 'handoff'
        : input.sourceUrl
          ? 'reference'
          : 'internal_catalog',
      descriptionHtml: buildProductDescription(input, title),
      action: 'reused',
      externalProductId: null,
      errorMessage: null,
      pendingManualAction: null,
    };
  });
};

const NINA_VISUAL_PROMPT_KEY = 'nina.visual_asset_intelligence';

const deriveCloneMode = (input: CaioExecutionInput): ShopifyThemeVisualCloneMode => {
  if (input.cloneMode) {
    return input.cloneMode;
  }

  return input.sourceStoreId ? 'exact_clone_authorized' : 'inspired_clone';
};

const deriveSourceOwnership = (input: CaioExecutionInput): ShopifyThemeVisualSourceOwnership => {
  if (input.sourceOwnership) {
    return input.sourceOwnership;
  }

  if (input.sourceStoreId) {
    return 'owned';
  }

  return 'third_party_reference';
};

const deriveAssetPolicy = (
  input: CaioExecutionInput,
  cloneMode: ShopifyThemeVisualCloneMode,
  sourceOwnership: ShopifyThemeVisualSourceOwnership,
): ShopifyThemeVisualAssetPolicy => {
  if (input.assetPolicy) {
    return input.assetPolicy;
  }

  if (cloneMode === 'exact_clone_authorized' && sourceOwnership !== 'third_party_reference') {
    return 'reuse_authorized';
  }

  return 'generate_new';
};

const enforceCloneModePolicy = (
  cloneMode: ShopifyThemeVisualCloneMode,
  sourceOwnership: ShopifyThemeVisualSourceOwnership,
): ShopifyThemeVisualCloneMode =>
  cloneMode === 'exact_clone_authorized' && sourceOwnership === 'third_party_reference'
    ? 'inspired_clone'
    : cloneMode;

const enforceAssetPolicy = (
  assetPolicy: ShopifyThemeVisualAssetPolicy,
  cloneMode: ShopifyThemeVisualCloneMode,
  sourceOwnership: ShopifyThemeVisualSourceOwnership,
): ShopifyThemeVisualAssetPolicy => {
  if (cloneMode === 'exact_clone_authorized' && sourceOwnership !== 'third_party_reference') {
    return assetPolicy === 'manual_required' ? 'reuse_authorized' : assetPolicy;
  }

  return assetPolicy === 'reuse_authorized' ? 'generate_new' : assetPolicy;
};

const deriveThemeMutationLevel = (
  cloneMode: ShopifyThemeVisualCloneMode,
  sourceOwnership: ShopifyThemeVisualSourceOwnership,
): ShopifyThemeMutationLevel =>
  cloneMode === 'exact_clone_authorized' && sourceOwnership !== 'third_party_reference'
    ? 'advanced'
    : 'safe';

const buildBaselineAssetGenerationPlan = (
  input: CaioExecutionInput,
  cloneMode: ShopifyThemeVisualCloneMode,
  sourceOwnership: ShopifyThemeVisualSourceOwnership,
  assetPolicy: ShopifyThemeVisualAssetPolicy,
): ShopifyThemeAssetGenerationPlan => ({
  assets: [
    {
      key: 'hero_primary',
      assetType: 'hero',
      disposition:
        cloneMode === 'exact_clone_authorized' && assetPolicy === 'reuse_authorized'
          ? 'reused_authorized'
          : 'generated_new',
      destinationSections: ['hero'],
      generationPrompt:
        assetPolicy === 'reuse_authorized'
          ? null
          : `Criar hero principal para ${input.brandName} no mercado ${input.market}, mantendo area segura para headline e CTA.`,
      sourceReference:
        sourceOwnership === 'third_party_reference'
          ? input.sourceUrl ?? null
          : input.sourceStoreId ?? input.sourceUrl ?? null,
      rationale:
        assetPolicy === 'reuse_authorized'
          ? 'Ativo pode ser reutilizado por autorizacao formal.'
          : 'Ativo deve ser gerado de forma nova para concluir a camada visual com seguranca.',
      humanReviewRequired: true,
    },
  ],
  pendingActions: [
    'Validar aprovacao do criativo hero antes da publicacao final.',
    'Revisar corte mobile do asset hero no tema.',
  ],
  qualityScore: assetPolicy === 'reuse_authorized' ? 90 : 84,
  rationaleSummary:
    assetPolicy === 'reuse_authorized'
      ? 'Plano prioriza reaproveitamento autorizado com revisao humana.'
      : 'Plano prioriza geracao de ativos novos para evitar dependencia indevida de terceiros.',
});

const buildBaselineVisualGenerationSummary = (
  assetPolicy: ShopifyThemeVisualAssetPolicy,
): ShopifyThemeVisualGenerationSummary => ({
  reusedAuthorized: assetPolicy === 'reuse_authorized' ? 1 : 0,
  generatedNew: assetPolicy === 'generate_new' ? 1 : 0,
  manualRequired: assetPolicy === 'manual_required' ? 1 : 0,
  pendingAssets: 1,
  qualityScore: assetPolicy === 'reuse_authorized' ? 90 : assetPolicy === 'generate_new' ? 84 : 70,
  rationaleSummary:
    assetPolicy === 'reuse_authorized'
      ? 'Visual pode atingir fidelidade maior porque existe autorizacao de reuse.'
      : assetPolicy === 'generate_new'
        ? 'Visual depende de ativos novos para concluir hero e banners com seguranca.'
        : 'Visual ainda depende de definicao manual de assets.',
});

const buildBaselineVisualBlueprint = (
  input: CaioExecutionInput,
): GenerateVisualBlueprintOutput => {
  const sourceType =
    input.mode === 'clone_internal_store'
      ? 'internal_store'
      : input.mode === 'external_reference_blueprint'
        ? 'external_reference'
        : input.mode === 'setup_and_clone'
          ? input.sourceStoreId
            ? 'internal_store'
            : 'external_reference'
          : 'none';
  const initialCloneMode = deriveCloneMode(input);
  const sourceOwnership = deriveSourceOwnership(input);
  const cloneMode = enforceCloneModePolicy(initialCloneMode, sourceOwnership);
  const assetPolicy = enforceAssetPolicy(
    deriveAssetPolicy(input, cloneMode, sourceOwnership),
    cloneMode,
    sourceOwnership,
  );
  const themeMutationLevel = deriveThemeMutationLevel(cloneMode, sourceOwnership);
  const assetGenerationPlan = buildBaselineAssetGenerationPlan(
    input,
    cloneMode,
    sourceOwnership,
    assetPolicy,
  );
  const visualGenerationSummary = buildBaselineVisualGenerationSummary(assetPolicy);

  return {
    blueprintId: `bp_${generateId()}`,
    sourceType,
    cloneMode,
    sourceOwnership,
    assetPolicy,
    themeMutationLevel,
    sections: ['header', 'hero', 'featured_products', 'benefits', 'social_proof', 'footer'],
    designTokens: {
      heroTone: input.opportunityHandoff ? 'performance-driven' : 'brand-builder',
      accent: input.market.toUpperCase() === 'BR' ? 'warm' : 'clean',
      density: input.cloneType === 'products_only' ? 'compact' : 'balanced',
    },
    notes: input.opportunityHandoff
      ? `Blueprint orientado pelo handoff do Rafael para ${input.opportunityHandoff.primaryProduct}.`
      : 'Blueprint visual estruturado para primeira execucao operacional.',
    targetSections: [
      {
        key: 'header',
        status: 'ready_for_visual_implementation',
        notes: 'Announcement bar, navegacao e tom do header definidos.',
      },
      { key: 'hero', status: 'ready_for_visual_implementation', notes: 'Hero e CTA definidos.' },
      {
        key: 'featured_products',
        status: 'ready_for_visual_implementation',
        notes: 'Produtos principais priorizados.',
      },
      {
        key: 'benefits',
        status: 'brief_only',
        notes: 'Aguardando secao segura do tema para cards de beneficios.',
      },
      { key: 'social_proof', status: 'brief_only', notes: 'Aplicacao visual futura.' },
      {
        key: 'footer',
        status: 'ready_for_visual_implementation',
        notes: 'Newsletter e fechamento institucional definidos.',
      },
    ],
    sectionPayloads: [
      {
        key: 'header',
        status: 'ready',
        headline: `${input.brandName} com operacao ativa para ${input.market}.`,
        body: input.opportunityHandoff
          ? `Curadoria orientada por ${input.opportunityHandoff.primaryProduct}.`
          : `Selecao estruturada para ${input.brandName}.`,
        notes: 'Aplicar na barra de anuncios e cabecalho.',
      },
      {
        key: 'hero',
        status: 'asset_required',
        headline: input.opportunityHandoff
          ? `Descubra ${input.opportunityHandoff.primaryProduct} com uma vitrine pronta para converter.`
          : `Conheca ${input.brandName} com uma vitrine clara, confiavel e pronta para vender.`,
        body: 'Texto e CTA podem ser aplicados agora. Banner hero definitivo depende de asset.',
        ctaLabel: 'Comprar agora',
        ctaUrl: '/collections/all',
        notes: 'Aplicar texto e CTA imediatamente; manter o asset como pendencia controlada.',
      },
      {
        key: 'featured_products',
        status: 'ready',
        headline: 'Produtos em destaque',
        body: 'Colecao principal priorizada para a vitrine.',
        notes: 'Usar como equivalente seguro para destaque de produtos.',
      },
      {
        key: 'benefits',
        status: 'brief_only',
        headline: 'Beneficios principais',
        bulletPoints: ['Compra segura', 'Entrega monitorada', 'Suporte ativo'],
        notes: 'Brief pronto para futura secao de beneficios.',
      },
      {
        key: 'social_proof',
        status: 'brief_only',
        headline: 'Prova social',
        body: 'Reservar area para reviews, UGC ou selos de confianca.',
        notes: 'Depende de app ou secao dedicada.',
      },
      {
        key: 'footer',
        status: 'ready',
        headline: 'Receba novidades e ofertas',
        ctaLabel: 'Quero receber',
        notes: 'Aplicar no bloco de newsletter do footer.',
      },
    ],
    bannerRequirements: [
      'Hero principal em formato horizontal com area segura para headline e CTA.',
      'Versao mobile do hero com crop controlado e sem bloquear leitura.',
    ],
    assetBriefs: [
      {
        key: 'hero_primary',
        title: 'Hero principal',
        purpose: 'Completar a dobra principal com impacto visual real.',
        prompt:
          assetPolicy === 'reuse_authorized'
            ? `Reaproveitar ou adaptar hero autorizado para ${input.brandName} no mercado ${input.market}.`
            : `Criar banner hero para ${input.brandName} com foco em ${input.market} e area segura para CTA.`,
        required: true,
        notes:
          assetPolicy === 'reuse_authorized'
            ? 'Pode reaproveitar asset autorizado com revisao final.'
            : 'Prioridade maxima para concluir a camada visual.',
      },
      {
        key: 'benefits_icons',
        title: 'Icones de beneficios',
        purpose: 'Dar suporte a futura secao de beneficios.',
        prompt: `Criar iconografia simples para entrega, seguranca e suporte da marca ${input.brandName}.`,
        required: false,
        notes: 'Pode entrar na fase seguinte de refinamento.',
      },
    ],
    pendingVisualAssets: [
      {
        key: 'hero_primary',
        title: 'Hero principal',
        requiredFor: 'hero',
        reason:
          assetPolicy === 'reuse_authorized'
            ? 'Ativo hero autorizado ainda precisa ser selecionado e recortado.'
            : 'Banner hero definitivo ainda nao foi produzido.',
        status: 'brief_ready',
      },
    ],
    pendingHeroAssets: [
      {
        key: 'hero_primary',
        title: 'Hero principal',
        requiredFor: 'hero',
        reason:
          assetPolicy === 'reuse_authorized'
            ? 'Ativo hero autorizado ainda precisa ser selecionado e recortado.'
            : 'Banner hero definitivo ainda nao foi produzido.',
        status: 'brief_ready',
      },
    ],
    assetGenerationPlan,
    visualGenerationSummary,
    pendingManualActions: [],
  };
};

export interface ShopifyBackedCaioToolsDependencies {
  shopify: ShopifyAdapter;
  logger: StructuredLogger;
  themeVisualAdapter?: ShopifyThemeVisualAdapter;
  reasoningService?: AgentReasoningService;
}

export class ShopifyBackedCaioTools implements CaioTools {
  private readonly shopify: ShopifyAdapter;
  private readonly themeVisualAdapter: ShopifyThemeVisualAdapter;
  private readonly reasoningService: AgentReasoningService | undefined;
  private readonly logger: StructuredLogger;

  constructor(dependencies: ShopifyBackedCaioToolsDependencies) {
    this.shopify = dependencies.shopify;
    this.logger = dependencies.logger.child({ component: 'caio_shopify_tools' });
    this.reasoningService = dependencies.reasoningService;
    this.themeVisualAdapter =
      dependencies.themeVisualAdapter ??
      new ShopifyThemeVisualAdapter({
        shopify: this.shopify,
        logger: this.logger.child({ component: 'shopify_theme_visual' }),
      });
  }

  async createProjectRecord(input: CaioExecutionInput): Promise<CreateProjectRecordOutput> {
    return {
      name: input.projectName,
      slug: toSlug(input.projectName),
      description: input.opportunityHandoff
        ? `Projeto criado pelo time de criacao a partir do handoff de oportunidade para ${input.opportunityHandoff.primaryProduct}.`
        : `Projeto criado pelo time de criacao para ${input.brandName}.`,
      market: input.market,
      language: input.language,
      handoffSource: input.opportunityHandoff ? 'opportunity_handoff' : 'direct_request',
    };
  }

  async createStoreDraft(input: CaioExecutionInput): Promise<CreateStoreDraftOutput> {
    const defaults = marketDefaults(input.market);
    const storeName = input.opportunityHandoff
      ? `${input.opportunityHandoff.primaryProduct} Store`
      : `${input.brandName} Store`;
    const connection = await this.shopify.testConnection();
    this.logger.info('Shopify bootstrap context validated for creation workflow', {
      shop: connection.shop.myshopifyDomain,
      storeId: connection.storeId,
    });

    return {
      name: storeName,
      slug: toSlug(storeName),
      brandName: input.brandName,
      market: input.market,
      language: input.language || defaults.language,
      currency: input.currency || defaults.currency,
      domain: connection.shop.myshopifyDomain,
      sourceReferenceUrl: input.sourceUrl ?? input.opportunityHandoff?.storeUrl ?? null,
      shopifyContext: {
        storeId: connection.storeId,
        configuredShop: connection.shop.myshopifyDomain,
        shopName: connection.shop.name,
        myshopifyDomain: connection.shop.myshopifyDomain,
        apiVersion: 'runtime',
      },
      pendingManualActions: [],
    };
  }

  async applyOperationalPreset(input: CaioExecutionInput): Promise<ApplyOperationalPresetOutput> {
    const pages = buildStandardPages(input);
    const pendingManualActions: CaioPendingManualAction[] = [];
    const warnings: string[] = [];

    for (const page of pages) {
      try {
        const existing = await this.shopify.findPageByHandle(page.handle ?? page.slug);
        const synced = existing
          ? await this.shopify.updatePage(existing.id, {
              handle: page.handle ?? page.slug,
              title: page.title,
              body: String(page.content.bodyHtml ?? ''),
              isPublished: false,
            })
          : await this.shopify.createPage({
              handle: page.handle ?? page.slug,
              title: page.title,
              body: String(page.content.bodyHtml ?? ''),
              isPublished: false,
            });

        page.externalPageId = synced.id;
        page.isPublished = synced.isPublished;
        page.action = existing ? 'updated' : 'created';
        page.errorMessage = null;
      } catch (error) {
        const message =
          error instanceof ShopifyRequestError && error.code === 'insufficient_scope'
            ? 'Escopo Shopify insuficiente para paginas.'
            : error instanceof Error
              ? error.message
              : 'Falha desconhecida ao sincronizar pagina.';
        this.logger.warn('Page sync failed during operational preset', {
          handle: page.handle ?? page.slug,
          error: message,
        });
        page.action = 'failed';
        page.errorMessage = message;
        warnings.push(message);
        pendingManualActions.push({
          area: 'pages',
          key: `page_${page.handle ?? page.slug}`,
          reason: message,
          blocking: true,
        });
      }
    }

    const menus = buildOperationalMenus(pages);
    for (const menu of menus) {
      try {
        const existing = await this.shopify.findMenuByHandle(menu.handle ?? menu.location);
        const desiredItems = menu.items.map((item) => ({
          title: item.label,
          type: item.type ?? 'HTTP',
          ...(item.resourceId ? { resourceId: item.resourceId } : {}),
          ...(item.url ? { url: item.url } : {}),
        }));

        if (existing) {
          const normalizedExisting = JSON.stringify(
            existing.items.map((item) => ({
              label: item.title,
              type: item.type,
              url: item.url,
              resourceId: item.resourceId,
            })),
          );
          const normalizedDesired = normalizeMenuItems(menu.items);

          const synced =
            normalizedExisting === normalizedDesired
              ? existing
              : await this.shopify.updateMenu(existing.id, {
                  handle: menu.handle ?? menu.location,
                  title: menu.name,
                  items: desiredItems,
                });

          menu.externalMenuId = synced.id;
          menu.action = normalizedExisting === normalizedDesired ? 'reused' : 'updated';
          menu.errorMessage = null;
        } else {
          const synced = await this.shopify.createMenu({
            handle: menu.handle ?? menu.location,
            title: menu.name,
            items: desiredItems,
          });
          menu.externalMenuId = synced.id;
          menu.action = 'created';
          menu.errorMessage = null;
        }
      } catch (error) {
        const isScopePending =
          error instanceof ShopifyRequestError && error.code === 'insufficient_scope';
        const message = isScopePending
          ? buildMenuScopePendingMessage()
          : error instanceof Error
            ? error.message
            : 'Falha desconhecida ao sincronizar menu.';
        const technicalMessage = getTechnicalShopifyMessage(error);
        this.logger.warn('Menu sync requires manual action', {
          handle: menu.handle ?? menu.location,
          error: message,
          errorCode: error instanceof ShopifyRequestError ? (error.code ?? null) : null,
          requiredScopes: isScopePending ? SHOPIFY_MENU_SCOPES : [],
          technicalMessage,
          manualActionType: isScopePending ? 'shopify_app_scope' : 'unknown_manual_action',
          systemFailure: !isScopePending,
        });
        menu.action = 'pending_manual_action';
        menu.errorMessage = message;
        warnings.push(message);
        pendingManualActions.push({
          area: 'menus',
          key: `menu_${menu.handle ?? menu.location}`,
          reason: message,
          blocking: false,
        });
      }
    }

    return {
      presetKey: `preset_${input.market.toLowerCase()}_${input.language.toLowerCase()}`,
      locale: {
        market: input.market,
        language: input.language,
        currency: input.currency,
      },
      pages,
      menus,
      warnings,
      pendingManualActions,
    };
  }

  async generateVisualBlueprint(input: CaioExecutionInput): Promise<GenerateVisualBlueprintOutput> {
    const baselineBlueprint = buildBaselineVisualBlueprint(input);
    if (!this.reasoningService?.isEnabled(NINA_VISUAL_PROMPT_KEY)) {
      return baselineBlueprint;
    }

    const reasoningAttempt = await this.reasoningService.tryRunPrompt<
      NinaVisualAssetPromptInput,
      NinaVisualAssetIntelligenceAIPayload
    >({
      promptKey: NINA_VISUAL_PROMPT_KEY,
      input: {
        request: input,
        baselineBlueprint,
        inferredCloneMode: baselineBlueprint.cloneMode,
        inferredSourceOwnership: baselineBlueprint.sourceOwnership,
        inferredAssetPolicy: baselineBlueprint.assetPolicy,
      }
    });
    const aiRecord = this.reasoningService.buildRecord(
      NINA_VISUAL_PROMPT_KEY,
      reasoningAttempt,
      {
        fallbackUsed: reasoningAttempt.status !== 'completed'
      },
    );

    if (reasoningAttempt.status !== 'completed') {
      return {
        ...baselineBlueprint,
        ai: {
          nina: aiRecord
        }
      };
    }

    const safeCloneMode = enforceCloneModePolicy(
      reasoningAttempt.output.cloneMode,
      reasoningAttempt.output.sourceOwnership,
    );
    const safeAssetPolicy = enforceAssetPolicy(
      reasoningAttempt.output.assetPolicy,
      safeCloneMode,
      reasoningAttempt.output.sourceOwnership,
    );
    const safeThemeMutationLevel = deriveThemeMutationLevel(
      safeCloneMode,
      reasoningAttempt.output.sourceOwnership,
    );
    const normalizedPlanAssets = reasoningAttempt.output.assetGenerationPlan.assets.map(
      (
        asset: NinaVisualAssetIntelligenceAIPayload['assetGenerationPlan']['assets'][number],
      ) => {
        const disposition =
          safeAssetPolicy === 'reuse_authorized'
            ? asset.disposition === 'manual_required'
              ? 'reused_authorized'
              : asset.disposition
            : asset.disposition === 'reused_authorized'
              ? 'generated_new'
              : asset.disposition;

        return {
          ...asset,
          disposition,
          generationPrompt:
            disposition === 'generated_new'
              ? asset.generationPrompt ??
                `Criar ativo ${asset.assetType} para ${input.brandName} no mercado ${input.market}.`
              : null,
          sourceReference:
            disposition === 'reused_authorized'
              ? asset.sourceReference ?? input.sourceStoreId ?? input.sourceUrl ?? null
              : asset.sourceReference ?? input.sourceUrl ?? null,
        };
      },
    );
    const visualGenerationSummary = {
      ...reasoningAttempt.output.visualGenerationSummary,
      reusedAuthorized:
        safeAssetPolicy === 'reuse_authorized'
          ? reasoningAttempt.output.visualGenerationSummary.reusedAuthorized
          : 0,
      generatedNew:
        safeAssetPolicy === 'generate_new'
          ? Math.max(1, reasoningAttempt.output.visualGenerationSummary.generatedNew)
          : reasoningAttempt.output.visualGenerationSummary.generatedNew,
      pendingAssets: reasoningAttempt.output.pendingVisualAssets.length,
      qualityScore: clamp(reasoningAttempt.output.visualGenerationSummary.qualityScore, 0, 100),
    };

    this.logger.info('Nina asset intelligence enriched visual blueprint', {
      cloneMode: safeCloneMode,
      sourceOwnership: reasoningAttempt.output.sourceOwnership,
      assetPolicy: safeAssetPolicy,
      themeMutationLevel: safeThemeMutationLevel,
      pendingAssets: reasoningAttempt.output.pendingVisualAssets.length,
      assetPlanItems: normalizedPlanAssets.length,
    });

    return {
      ...baselineBlueprint,
      cloneMode: safeCloneMode,
      sourceOwnership: reasoningAttempt.output.sourceOwnership,
      assetPolicy: safeAssetPolicy,
      themeMutationLevel: safeThemeMutationLevel,
      notes: reasoningAttempt.output.notes,
      bannerRequirements: reasoningAttempt.output.bannerRequirements,
      assetBriefs: reasoningAttempt.output.assetBriefs.map((brief) => ({
        key: brief.key,
        title: brief.title,
        purpose: brief.purpose,
        prompt: brief.prompt,
        required: brief.required,
        ...(brief.notes ? { notes: brief.notes } : {}),
      })),
      pendingVisualAssets: reasoningAttempt.output.pendingVisualAssets,
      pendingHeroAssets: reasoningAttempt.output.pendingHeroAssets,
      assetGenerationPlan: {
        ...reasoningAttempt.output.assetGenerationPlan,
        assets: normalizedPlanAssets
      },
      visualGenerationSummary,
      ai: {
        nina: aiRecord
      }
    };
  }

  async applyVisualTheme(
    input: CaioExecutionInput,
    context: {
      visualBlueprint: GenerateVisualBlueprintOutput;
    },
  ): Promise<ApplyVisualThemeOutput> {
    const visualBlueprint = context.visualBlueprint;
    const themeInput: ShopifyThemeVisualApplicationInput = {
      brandName: input.brandName,
      market: input.market,
      language: input.language,
      designTokens: visualBlueprint.designTokens,
      targetSections: visualBlueprint.targetSections ?? [],
      sectionPayloads: visualBlueprint.sectionPayloads ?? [],
      bannerRequirements: visualBlueprint.bannerRequirements ?? [],
      assetBriefs: visualBlueprint.assetBriefs ?? [],
      pendingAssets: visualBlueprint.pendingVisualAssets ?? [],
      pendingHeroAssets: visualBlueprint.pendingHeroAssets ?? [],
    };

    const output = await this.themeVisualAdapter.applyVisualBlueprint(themeInput);
    this.logger.info('Visual theme application executed by Nina', {
      themeId: output.theme.id,
      themeName: output.theme.name,
      status: output.visualApplicationSummary.status,
      appliedCount: output.visualApplicationSummary.appliedCount,
      partialCount: output.visualApplicationSummary.partialCount,
      pendingCount: output.visualApplicationSummary.pendingCount,
      writtenFiles: output.diagnostics.writtenFiles,
      pendingManualActions: output.pendingManualActions.map((action) => action.key),
    });

    return output;
  }

  async prepareProductsImport(input: CaioExecutionInput): Promise<PrepareProductsImportOutput> {
    if (input.cloneType === 'public_visual_only') {
      return {
        strategy: 'skip',
        source: 'none',
        estimatedProducts: 0,
        products: [],
        warnings: [],
        pendingManualActions: [],
      };
    }

    const products = buildPreparedProducts(input);
    const warnings: string[] = [];
    const pendingManualActions: CaioPendingManualAction[] = [];

    for (const product of products) {
      try {
        const existing = await this.shopify.findProductByHandle(product.handle);
        const synced = existing
          ? await this.shopify.updateProduct(existing.id, {
              handle: product.handle,
              title: product.title,
              descriptionHtml: product.descriptionHtml ?? '',
              productType: input.opportunityHandoff?.niche ?? input.market,
              vendor: input.brandName,
              tags: [input.market, input.brandName, product.source],
              status: 'DRAFT',
              variants: product.variants,
            })
          : await this.shopify.createProduct({
              handle: product.handle,
              title: product.title,
              descriptionHtml: product.descriptionHtml ?? '',
              productType: input.opportunityHandoff?.niche ?? input.market,
              vendor: input.brandName,
              tags: [input.market, input.brandName, product.source],
              status: 'DRAFT',
              variants: product.variants,
            });

        product.externalProductId = synced.id;
        product.action = existing ? 'updated' : 'created';
        product.errorMessage = null;
        product.pendingManualAction = null;
      } catch (error) {
        const message =
          error instanceof ShopifyRequestError && error.code === 'insufficient_scope'
            ? 'Escopo Shopify insuficiente para produtos.'
            : error instanceof Error
              ? error.message
              : 'Falha desconhecida ao sincronizar produto.';
        const existing = await this.shopify.findProductByHandle(product.handle);
        const isManualSafeCase =
          error instanceof ShopifyRequestError && error.code === 'variant_shape_mismatch';
        this.logger.warn('Product sync did not finish cleanly', {
          handle: product.handle,
          error: message,
          safeManualFallback: isManualSafeCase,
        });

        product.externalProductId = existing?.id ?? null;
        product.action = isManualSafeCase ? 'pending_manual_action' : 'failed';
        product.errorMessage = message;
        product.pendingManualAction = {
          area: 'products',
          key: `product_${product.handle}`,
          reason: message,
          blocking: !isManualSafeCase,
        };
        warnings.push(message);
        pendingManualActions.push(product.pendingManualAction);
      }
    }

    return {
      strategy: 'structured_catalog_seed',
      source:
        input.sourceStoreId ??
        input.sourceUrl ??
        input.opportunityHandoff?.storeUrl ??
        'internal_catalog',
      estimatedProducts: products.length,
      products,
      warnings,
      pendingManualActions,
    };
  }

  async markReadyForReview(
    input: CaioExecutionInput,
    context?: {
      preset?: ApplyOperationalPresetOutput;
      products?: PrepareProductsImportOutput;
      visualBlueprint?: GenerateVisualBlueprintOutput;
      visualApplication?: ApplyVisualThemeOutput;
    },
  ): Promise<MarkReadyForReviewOutput> {
    const preset = context?.preset;
    const products = context?.products;
    const visualBlueprint = context?.visualBlueprint;
    const visualApplication = context?.visualApplication;
    const visualPendingManualActions =
      visualApplication?.pendingManualActions.map(
        (action): CaioPendingManualAction => ({
          area: 'visual',
          key: action.key,
          reason: action.reason,
          blocking: action.blocking,
        }),
      ) ?? [];
    const pendingManualActions = [
      ...(preset?.pendingManualActions ?? []),
      ...(products?.pendingManualActions ?? []),
      ...(visualBlueprint?.pendingManualActions ?? []),
      ...visualPendingManualActions,
    ];

    const pagesRequired = preset?.pages.length ?? 0;
    const pagesReady =
      preset?.pages.filter(
        (page) =>
          page.action === 'created' || page.action === 'updated' || page.action === 'reused',
      ).length ?? 0;
    const pagesFailed = preset?.pages.filter((page) => page.action === 'failed').length ?? 0;

    const menusRequired = preset?.menus.length ?? 0;
    const menusReady =
      preset?.menus.filter(
        (menu) =>
          menu.action === 'created' || menu.action === 'updated' || menu.action === 'reused',
      ).length ?? 0;
    const menusFailed = preset?.menus.filter((menu) => menu.action === 'failed').length ?? 0;

    const productsRequired = products?.products.length ?? 0;
    const productsReady =
      products?.products.filter(
        (product) =>
          product.action === 'created' ||
          product.action === 'updated' ||
          product.action === 'reused',
      ).length ?? 0;
    const productsFailed =
      products?.products.filter((product) => product.action === 'failed').length ?? 0;

    const issues = [
      ...(preset?.pages ?? [])
        .filter((page) => page.action === 'failed')
        .map((page) => `Pagina ${page.title} falhou: ${page.errorMessage}`),
      ...(preset?.menus ?? [])
        .filter((menu) => menu.action === 'failed')
        .map((menu) => `Menu ${menu.name} falhou: ${menu.errorMessage}`),
      ...(products?.products ?? [])
        .filter((product) => product.action === 'failed')
        .map((product) => `Produto ${product.title} falhou: ${product.errorMessage}`),
      ...pendingManualActions.map((action) => `Acao manual (${action.area}): ${action.reason}`),
    ];
    const visualTechnicalIssues =
      visualApplication?.pendingManualActions.filter(
        (action) =>
          action.manualActionType === 'theme_payload_mismatch' ||
          action.manualActionType === 'theme_mutation_error',
      ) ?? [];
    const visualOperationalPending =
      (visualApplication?.visualApplicationSummary.status ?? 'applied') !== 'applied' ||
      (visualApplication?.pendingAssets.length ?? 0) > 0;

    const qualityPenalty =
      pagesFailed * 10 +
      menusFailed * 12 +
      productsFailed * 15 +
      pendingManualActions.filter((action) => action.blocking).length * 8 +
      pendingManualActions.filter((action) => !action.blocking).length * 2;
    const qualityScore = clamp(96 - qualityPenalty, 35, 99);
    const evaluation =
      pagesFailed > 0 ||
      menusFailed > 0 ||
      productsFailed > 0 ||
      visualTechnicalIssues.length > 0
        ? 'correction_required'
        : visualOperationalPending
          ? 'visual_pending'
        : 'waiting_review';

    return {
      reviewTicket: `review_${generateId()}`,
      checklist: [
        'Validar associacao da loja na Shopify',
        'Validar paginas institucionais obrigatorias',
        'Validar menus padrao',
        'Validar produto principal criado',
        'Validar consistencia minima do setup',
        'Validar blueprint visual consumido pela Nina',
        'Validar aplicacao visual segura no tema Shopify',
        'Validar quality score e gate final',
      ],
      issues,
      qualityScore,
      status: 'waiting_review',
      evaluation,
      humanReviewRequired: true,
      escalationRequired: qualityScore < 70,
      pendingManualActions,
      pagesSummary: {
        required: pagesRequired,
        ready: pagesReady,
        failed: pagesFailed,
      },
      menusSummary: {
        required: menusRequired,
        ready: menusReady,
        failed: menusFailed,
      },
      productsSummary: {
        required: productsRequired,
        ready: productsReady,
        failed: productsFailed,
      },
      ...(visualApplication
        ? {
            visualSummary: {
              status: visualApplication.visualApplicationSummary.status,
              applied: visualApplication.visualApplicationSummary.appliedCount,
              partial: visualApplication.visualApplicationSummary.partialCount,
              pending: visualApplication.visualApplicationSummary.pendingCount,
              pendingAssets: visualApplication.pendingAssets.length,
              visualQualityScore: visualApplication.visualApplicationSummary.visualQualityScore,
              themeName: visualApplication.theme.name,
              ...(visualBlueprint?.cloneMode ? { cloneMode: visualBlueprint.cloneMode } : {}),
              ...(visualBlueprint?.assetPolicy ? { assetPolicy: visualBlueprint.assetPolicy } : {}),
            },
          }
        : {}),
    };
  }

  async createAuditLog(input: CreateAuditLogInput): Promise<CreateAuditLogOutput> {
    return {
      action: input.action,
      metadata: input.metadata ?? {},
      occurredAt: new Date().toISOString(),
    };
  }
}
