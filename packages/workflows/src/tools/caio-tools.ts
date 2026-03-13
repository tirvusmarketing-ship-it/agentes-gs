import { generateId } from '@gsgroup/core';
import type { CaioExecutionInput } from '@gsgroup/schemas';
import type {
  ShopifyThemeAssetGenerationPlan,
  ShopifyThemeMutationLevel,
  ShopifyThemePendingAsset,
  ShopifyThemeVisualApplicationResult,
  ShopifyThemeVisualAssetPolicy,
  ShopifyThemeVisualAssetBrief,
  ShopifyThemeVisualCloneMode,
  ShopifyThemeVisualGenerationSummary,
  ShopifyThemeVisualSectionPayload,
  ShopifyThemeVisualSourceOwnership,
} from '@gsgroup/shopify';

const toSlug = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');

const marketDefaults = (market: string): { language: string; currency: string } => {
  if (market.toUpperCase() === 'BR') {
    return {
      language: 'pt-BR',
      currency: 'BRL'
    };
  }

  return {
    language: 'en',
    currency: 'USD'
  };
};

const buildDomainSeed = (input: CaioExecutionInput): string => {
  if (input.opportunityHandoff) {
    return input.opportunityHandoff.primaryProduct;
  }

  return input.brandName;
};

export type CaioExecutionAction =
  | 'created'
  | 'updated'
  | 'reused'
  | 'failed'
  | 'pending_manual_action';

export interface CaioPendingManualAction {
  area: 'bootstrap' | 'pages' | 'menus' | 'products' | 'visual' | 'qa';
  key: string;
  reason: string;
  blocking: boolean;
}

export interface CreateProjectRecordOutput {
  name: string;
  slug: string;
  description: string;
  market: string;
  language: string;
  handoffSource: 'direct_request' | 'opportunity_handoff';
}

export interface CreateStoreDraftOutput {
  name: string;
  slug: string;
  brandName: string;
  market: string;
  language: string;
  currency: string;
  domain: string;
  sourceReferenceUrl: string | null;
  shopifyContext?: {
    storeId: string;
    configuredShop: string;
    shopName: string;
    myshopifyDomain: string;
    apiVersion: string;
  };
  pendingManualActions?: CaioPendingManualAction[];
}

export interface ApplyOperationalPresetOutput {
  presetKey: string;
  locale: {
    market: string;
    language: string;
    currency: string;
  };
  pages: Array<{
    slug: string;
    title: string;
    pageType: 'content' | 'legal' | 'home';
    content: Record<string, unknown>;
    handle?: string;
    action?: CaioExecutionAction;
    externalPageId?: string | null;
    isPublished?: boolean;
    errorMessage?: string | null;
  }>;
  menus: Array<{
    name: string;
    location: string;
    handle?: string;
    items: Array<{
      label: string;
      slug: string;
      type?: 'HTTP' | 'PAGE';
      url?: string | null;
      resourceId?: string | null;
    }>;
    action?: CaioExecutionAction;
    externalMenuId?: string | null;
    errorMessage?: string | null;
  }>;
  warnings: string[];
  pendingManualActions?: CaioPendingManualAction[];
}

export interface GenerateVisualBlueprintOutput {
  blueprintId: string;
  sourceType: 'none' | 'internal_store' | 'external_reference';
  cloneMode: ShopifyThemeVisualCloneMode;
  sourceOwnership: ShopifyThemeVisualSourceOwnership;
  assetPolicy: ShopifyThemeVisualAssetPolicy;
  themeMutationLevel: ShopifyThemeMutationLevel;
  sections: string[];
  designTokens: {
    heroTone: string;
    accent: string;
    density: 'compact' | 'balanced';
  };
  notes: string;
  targetSections?: Array<{
    key: string;
    status: 'ready_for_visual_implementation' | 'brief_only';
    notes: string;
  }>;
  sectionPayloads?: ShopifyThemeVisualSectionPayload[];
  bannerRequirements?: string[];
  assetBriefs?: ShopifyThemeVisualAssetBrief[];
  pendingVisualAssets?: ShopifyThemePendingAsset[];
  pendingHeroAssets?: ShopifyThemePendingAsset[];
  assetGenerationPlan?: ShopifyThemeAssetGenerationPlan;
  visualGenerationSummary?: ShopifyThemeVisualGenerationSummary;
  ai?: Record<string, unknown>;
  visualApplication?: ApplyVisualThemeOutput;
  pendingManualActions?: CaioPendingManualAction[];
}

export interface ApplyVisualThemeOutput extends ShopifyThemeVisualApplicationResult {}

export interface PreparedProductDraft {
  title: string;
  handle: string;
  price: number;
  currency: string;
  variants: Array<{
    title: string;
    sku: string;
    price: number;
  }>;
  source: 'reference' | 'handoff' | 'internal_catalog';
  descriptionHtml?: string;
  action?: CaioExecutionAction;
  externalProductId?: string | null;
  errorMessage?: string | null;
  pendingManualAction?: CaioPendingManualAction | null;
}

export interface PrepareProductsImportOutput {
  strategy: 'skip' | 'structured_catalog_seed';
  source: string;
  estimatedProducts: number;
  products: PreparedProductDraft[];
  warnings?: string[];
  pendingManualActions?: CaioPendingManualAction[];
}

export interface MarkReadyForReviewOutput {
  reviewTicket: string;
  checklist: string[];
  issues: string[];
  qualityScore: number;
  status: 'waiting_review';
  evaluation: 'waiting_review' | 'correction_required' | 'visual_pending';
  humanReviewRequired: boolean;
  escalationRequired: boolean;
  pendingManualActions: CaioPendingManualAction[];
  pagesSummary?: {
    required: number;
    ready: number;
    failed: number;
  };
  menusSummary?: {
    required: number;
    ready: number;
    failed: number;
  };
  productsSummary?: {
    required: number;
    ready: number;
    failed: number;
  };
  visualSummary?: {
    status: 'applied' | 'partial_applied' | 'pending_manual_action';
    applied: number;
    partial: number;
    pending: number;
    pendingAssets: number;
    visualQualityScore: number;
    themeName: string;
    cloneMode?: ShopifyThemeVisualCloneMode;
    assetPolicy?: ShopifyThemeVisualAssetPolicy;
  };
}

export interface CreateAuditLogOutput {
  action: string;
  metadata: Record<string, unknown>;
  occurredAt: string;
}

export interface CreateAuditLogInput {
  action: string;
  metadata?: Record<string, unknown>;
}

export interface CaioTools {
  createProjectRecord(input: CaioExecutionInput): Promise<CreateProjectRecordOutput>;
  createStoreDraft(input: CaioExecutionInput): Promise<CreateStoreDraftOutput>;
  applyOperationalPreset(input: CaioExecutionInput): Promise<ApplyOperationalPresetOutput>;
  generateVisualBlueprint(input: CaioExecutionInput): Promise<GenerateVisualBlueprintOutput>;
  applyVisualTheme(
    input: CaioExecutionInput,
    context: {
      visualBlueprint: GenerateVisualBlueprintOutput;
    },
  ): Promise<ApplyVisualThemeOutput>;
  prepareProductsImport(input: CaioExecutionInput): Promise<PrepareProductsImportOutput>;
  markReadyForReview(
    input: CaioExecutionInput,
    context?: {
      preset?: ApplyOperationalPresetOutput;
      products?: PrepareProductsImportOutput;
      visualBlueprint?: GenerateVisualBlueprintOutput;
      visualApplication?: ApplyVisualThemeOutput;
    },
  ): Promise<MarkReadyForReviewOutput>;
  createAuditLog(input: CreateAuditLogInput): Promise<CreateAuditLogOutput>;
}

export class MockCaioTools implements CaioTools {
  async createProjectRecord(input: CaioExecutionInput): Promise<CreateProjectRecordOutput> {
    return {
      name: input.projectName,
      slug: toSlug(input.projectName),
      description: input.opportunityHandoff
        ? `Projeto criado pelo time de criacao a partir do handoff de oportunidade para ${input.opportunityHandoff.primaryProduct}.`
        : `Projeto criado pelo time de criacao para ${input.brandName}.`,
      market: input.market,
      language: input.language,
      handoffSource: input.opportunityHandoff ? 'opportunity_handoff' : 'direct_request'
    };
  }

  async createStoreDraft(input: CaioExecutionInput): Promise<CreateStoreDraftOutput> {
    const defaults = marketDefaults(input.market);
    const storeName = input.opportunityHandoff
      ? `${input.opportunityHandoff.primaryProduct} Store`
      : `${input.brandName} Store`;
    return {
      name: storeName,
      slug: toSlug(storeName),
      brandName: input.brandName,
      market: input.market,
      language: input.language || defaults.language,
      currency: input.currency || defaults.currency,
      domain: `${toSlug(buildDomainSeed(input))}.local`,
      sourceReferenceUrl: input.sourceUrl ?? input.opportunityHandoff?.storeUrl ?? null,
      pendingManualActions: []
    };
  }

  async applyOperationalPreset(input: CaioExecutionInput): Promise<ApplyOperationalPresetOutput> {
    const locale = {
      market: input.market,
      language: input.language,
      currency: input.currency
    };

    return {
      presetKey: `preset_${input.market.toLowerCase()}_${input.language.toLowerCase()}`,
      locale,
      pages: [
        {
          slug: 'sobre',
          handle: 'sobre',
          title: 'Sobre a marca',
          pageType: 'content',
          content: {
            headline: `Conheca ${input.brandName}`,
            body: input.opportunityHandoff
              ? input.opportunityHandoff.handoffSummary
              : `Pagina institucional padrao para ${input.brandName}.`
          },
          action: 'created',
          externalPageId: null,
          isPublished: false,
          errorMessage: null
        },
        {
          slug: 'envio',
          handle: 'envio',
          title: 'Envio e entrega',
          pageType: 'content',
          content: {
            body: `Politica padrao de envio para o mercado ${input.market}.`
          },
          action: 'created',
          externalPageId: null,
          isPublished: false,
          errorMessage: null
        },
        {
          slug: 'politica-de-privacidade',
          handle: 'politica-de-privacidade',
          title: 'Politica de privacidade',
          pageType: 'legal',
          content: {
            body: 'Documento padrao de privacidade e tratamento de dados.'
          },
          action: 'created',
          externalPageId: null,
          isPublished: false,
          errorMessage: null
        }
      ],
      menus: [
        {
          name: 'Menu principal',
          location: 'main',
          handle: 'main-menu',
          items: [
            { label: 'Inicio', slug: '/', type: 'HTTP', url: '/' },
            { label: 'Produtos', slug: '/collections/all', type: 'HTTP', url: '/collections/all' },
            { label: 'Sobre', slug: '/pages/sobre', type: 'HTTP', url: '/pages/sobre' }
          ],
          action: 'created',
          externalMenuId: null,
          errorMessage: null
        },
        {
          name: 'Menu institucional',
          location: 'footer',
          handle: 'footer',
          items: [
            { label: 'Envio', slug: '/pages/envio', type: 'HTTP', url: '/pages/envio' },
            {
              label: 'Privacidade',
              slug: '/pages/politica-de-privacidade',
              type: 'HTTP',
              url: '/pages/politica-de-privacidade'
            }
          ],
          action: 'created',
          externalMenuId: null,
          errorMessage: null
        }
      ],
      warnings: [],
      pendingManualActions: []
    };
  }

  async generateVisualBlueprint(input: CaioExecutionInput): Promise<GenerateVisualBlueprintOutput> {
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

    return {
      blueprintId: `bp_${generateId()}`,
      sourceType,
      cloneMode: input.sourceStoreId ? 'exact_clone_authorized' : 'inspired_clone',
      sourceOwnership: input.sourceStoreId ? 'owned' : 'third_party_reference',
      assetPolicy: input.sourceStoreId ? 'reuse_authorized' : 'generate_new',
      themeMutationLevel: input.sourceStoreId ? 'advanced' : 'safe',
      sections: ['header', 'hero', 'featured_products', 'benefits', 'social_proof', 'footer'],
      designTokens: {
        heroTone: input.opportunityHandoff ? 'performance-driven' : 'brand-builder',
        accent: input.market.toUpperCase() === 'BR' ? 'warm' : 'clean',
        density: input.cloneType === 'products_only' ? 'compact' : 'balanced'
      },
      notes: input.opportunityHandoff
        ? `Blueprint orientado pelo handoff do Rafael para ${input.opportunityHandoff.primaryProduct}.`
        : 'Blueprint visual estruturado para primeira execucao operacional.',
      targetSections: [
        {
          key: 'header',
          status: 'ready_for_visual_implementation',
          notes: 'Header, announcement bar e tom de navegacao definidos.'
        },
        {
          key: 'hero',
          status: 'ready_for_visual_implementation',
          notes: 'Mensagem principal e CTA definidos.'
        },
        {
          key: 'featured_products',
          status: 'ready_for_visual_implementation',
          notes: 'Secao prioriza o produto principal do handoff ou best seller.'
        },
        {
          key: 'benefits',
          status: 'brief_only',
          notes: 'Aguardando suporte dedicado do tema para cards ou icones.'
        },
        {
          key: 'social_proof',
          status: 'brief_only',
          notes: 'Aguardando futura camada de prova social real.'
        },
        {
          key: 'footer',
          status: 'ready_for_visual_implementation',
          notes: 'Newsletter e fechamento institucional definidos.'
        },
      ],
      sectionPayloads: [
        {
          key: 'header',
          status: 'ready',
          headline: `${input.brandName} agora com operacao ativa.`,
          body: `Selecao estruturada para ${input.market}.`,
          notes: 'Texto curto para barra superior.'
        },
        {
          key: 'hero',
          status: 'asset_required',
          headline: input.opportunityHandoff
            ? `Descubra ${input.opportunityHandoff.primaryProduct} com uma loja pronta para converter.`
            : `Conheca ${input.brandName} com uma vitrine clara e pronta para vender.`,
          body: 'Texto e CTA podem entrar agora; imagem hero definitiva depende de asset.',
          ctaLabel: 'Comprar agora',
          ctaUrl: '/collections/all',
          notes: 'Aplicacao segura em texto e CTA.'
        },
        {
          key: 'featured_products',
          status: 'ready',
          headline: 'Produtos em destaque',
          body: 'Colecao principal priorizada para a vitrine.',
          notes: 'Equivalente seguro para secao de destaque.'
        },
        {
          key: 'benefits',
          status: 'brief_only',
          headline: 'Beneficios principais',
          bulletPoints: ['Compra segura', 'Entrega monitorada', 'Suporte ativo'],
          notes: 'Brief preparado para futura secao nativa.'
        },
        {
          key: 'social_proof',
          status: 'brief_only',
          headline: 'Prova social',
          body: 'Reservar espaco para reviews, UGC ou selos.',
          notes: 'Depende de app ou secao dedicada.'
        },
        {
          key: 'footer',
          status: 'ready',
          headline: 'Receba novidades e ofertas',
          ctaLabel: 'Quero receber',
          notes: 'Aplicar quando houver bloco de newsletter.'
        },
      ],
      bannerRequirements: [
        'Hero principal em formato horizontal com area segura para headline e CTA.',
        'Versao mobile do hero com crop controlado para leitura.'
      ],
      assetBriefs: [
        {
          key: 'hero_primary',
          title: 'Hero principal',
          purpose: 'Completar a dobra principal com impacto visual real.',
          prompt: `Criar banner hero para ${input.brandName} com foco em ${input.market}.`,
          required: true,
          notes: 'Prioridade maxima para concluir a camada visual.'
        },
      ],
      pendingVisualAssets: [
        {
          key: 'hero_primary',
          title: 'Hero principal',
          requiredFor: 'hero',
          reason: 'Banner definitivo ainda nao existe.',
          status: 'brief_ready'
        },
      ],
      pendingHeroAssets: [
        {
          key: 'hero_primary',
          title: 'Hero principal',
          requiredFor: 'hero',
          reason: 'Banner definitivo ainda nao existe.',
          status: 'brief_ready'
        },
      ],
      assetGenerationPlan: {
        assets: [
          {
            key: 'hero_primary',
            assetType: 'hero',
            disposition: input.sourceStoreId ? 'reused_authorized' : 'generated_new',
            destinationSections: ['hero'],
            generationPrompt: `Criar hero principal para ${input.brandName}.`,
            sourceReference: input.sourceStoreId ?? input.sourceUrl ?? null,
            rationale: 'Ativo principal para concluir a dobra inicial.',
            humanReviewRequired: true
          }
        ],
        pendingActions: ['Aprovar o hero principal antes da publicacao.'],
        qualityScore: input.sourceStoreId ? 90 : 84,
        rationaleSummary: 'Plano de assets preparado para a fase visual.'
      },
      visualGenerationSummary: {
        reusedAuthorized: input.sourceStoreId ? 1 : 0,
        generatedNew: input.sourceStoreId ? 0 : 1,
        manualRequired: 0,
        pendingAssets: 1,
        qualityScore: input.sourceStoreId ? 90 : 84,
        rationaleSummary: 'Camada visual ainda depende do asset hero.'
      },
      pendingManualActions: []
    };
  }

  async applyVisualTheme(
    _input: CaioExecutionInput,
    context: {
      visualBlueprint: GenerateVisualBlueprintOutput;
    },
  ): Promise<ApplyVisualThemeOutput> {
    return {
      checkedAt: new Date().toISOString(),
      visualBlueprintConsumed: true,
      theme: {
        id: 'gid://shopify/OnlineStoreTheme/mock',
        name: 'Mock theme',
        role: 'MAIN'
      },
      visualApplicationSummary: {
        status: 'partial_applied',
        appliedCount: 4,
        partialCount: 2,
        pendingCount: 1,
        visualQualityScore: 78
      },
      appliedThemeSettings: [
        {
          key: 'page_width',
          value: 'page-width',
          action: 'updated',
          source: 'designTokens.density'
        },
      ],
      appliedSections: [
        {
          key: 'header',
          themeSectionId: 'header_mock',
          themeSectionType: 'header',
          action: 'updated',
          fields: ['announcement_text', 'color_scheme_top'],
          notes: 'Header do mock atualizado.'
        },
        {
          key: 'hero',
          themeSectionId: 'hero_mock',
          themeSectionType: 'hero',
          action: 'updated',
          fields: ['text', 'button'],
          notes: 'Hero textual do mock atualizado.'
        },
      ],
      partialAppliedSections: [
        {
          key: 'benefits',
          themeSectionId: null,
          themeSectionType: null,
          appliedFields: [],
          missingFields: ['cards', 'icons'],
          notes: 'Tema mock sem secao dedicada.'
        },
      ],
      pendingManualActions: [
        {
          key: 'theme_support_benefits',
          reason: 'Tema mock sem secao dedicada de beneficios.',
          blocking: false,
          manualActionType: 'theme_support_gap'
        },
      ],
      pendingAssets: context.visualBlueprint.pendingVisualAssets ?? [],
      bannerRequirements: context.visualBlueprint.bannerRequirements ?? [],
      assetBriefs: context.visualBlueprint.assetBriefs ?? [],
      warnings: [],
      diagnostics: {
        templateType: 'json_template',
        sectionTypes: ['header', 'hero', 'product-list', 'footer'],
        supportedMappings: ['header', 'hero', 'featured_products', 'footer'],
        writtenFiles: [],
        skippedFiles: ['config/settings_data.json', 'templates/index.json']
      }
    };
  }

  async prepareProductsImport(input: CaioExecutionInput): Promise<PrepareProductsImportOutput> {
    if (input.cloneType === 'public_visual_only') {
      return {
        strategy: 'skip',
        source: 'none',
        estimatedProducts: 0,
        products: [],
        warnings: [],
        pendingManualActions: []
      };
    }

    const productNames =
      input.opportunityHandoff?.detectedProducts.slice(0, 4) ??
      [
        `${input.brandName} destaque`,
        `${input.brandName} kit premium`,
        `${input.brandName} best seller`
      ];

    const products: PreparedProductDraft[] = productNames.map((title, index) => ({
      title,
      handle: toSlug(title),
      price: 79 + index * 20,
      currency: input.currency,
      variants: [
        {
          title: 'Padrao',
          sku: `${toSlug(title).toUpperCase()}-STD`,
          price: 79 + index * 20
        }
      ],
      source: input.opportunityHandoff
        ? 'handoff'
        : input.sourceUrl
          ? 'reference'
          : 'internal_catalog',
      descriptionHtml: `<p>${title} preparado para catalogo inicial.</p>`,
      action: 'created',
      externalProductId: null,
      errorMessage: null,
      pendingManualAction: null
    }));

    return {
      strategy: 'structured_catalog_seed',
      source: input.sourceStoreId ?? input.sourceUrl ?? input.opportunityHandoff?.storeUrl ?? 'internal_catalog',
      estimatedProducts: products.length,
      products,
      warnings: [],
      pendingManualActions: []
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
    const qualityScore = input.opportunityHandoff ? 90 : 82;
    const issues = [
      input.cloneType === 'products_only'
        ? 'Blueprint visual parcial porque o foco foi produtos.'
        : null,
      ...((context?.visualApplication?.pendingManualActions ?? []).map((action) => action.reason)),
    ].filter((value): value is string => Boolean(value));
    const visualSummary = context?.visualApplication?.visualApplicationSummary;
    const hasVisualTechnicalIssue =
      context?.visualApplication?.pendingManualActions.some(
        (action) =>
          action.manualActionType === 'theme_mutation_error' ||
          action.manualActionType === 'theme_payload_mismatch',
      ) ?? false;
    const evaluation = hasVisualTechnicalIssue
      ? 'correction_required'
      : visualSummary && visualSummary.status !== 'applied'
        ? 'visual_pending'
        : issues.length > 0
          ? 'correction_required'
          : 'waiting_review';

    return {
      reviewTicket: `review_${generateId()}`,
      checklist: [
        'Validar consistencia da marca',
        'Validar preset operacional',
        'Validar paginas institucionais',
        'Validar menus e navegacao',
        'Validar produtos e variantes',
        'Validar blueprint visual consumido pela Nina',
        'Validar aplicacao visual segura no tema Shopify',
        'Validar score final de QA'
      ],
      issues,
      qualityScore,
      status: 'waiting_review',
      evaluation,
      humanReviewRequired: true,
      escalationRequired: qualityScore < 75,
      pendingManualActions: [
        ...(context?.visualBlueprint?.pendingManualActions ?? []),
        ...((context?.visualApplication?.pendingManualActions ?? []).map((action) => ({
          area: 'visual' as const,
          key: action.key,
          reason: action.reason,
          blocking: action.blocking
        }))),
        ...(context?.preset?.pendingManualActions ?? []),
        ...(context?.products?.pendingManualActions ?? [])
      ],
      pagesSummary: {
        required: context?.preset?.pages.length ?? 0,
        ready: context?.preset?.pages.length ?? 0,
        failed: 0
      },
      menusSummary: {
        required: context?.preset?.menus.length ?? 0,
        ready: context?.preset?.menus.length ?? 0,
        failed: 0
      },
      productsSummary: {
        required: context?.products?.products.length ?? 0,
        ready: context?.products?.products.length ?? 0,
        failed: 0
      },
      ...(visualSummary && context?.visualApplication
        ? {
            visualSummary: {
              status: visualSummary.status,
              applied: visualSummary.appliedCount,
              partial: visualSummary.partialCount,
              pending: visualSummary.pendingCount,
              pendingAssets: context.visualApplication.pendingAssets.length,
              visualQualityScore: visualSummary.visualQualityScore,
              themeName: context.visualApplication.theme.name,
              ...(context.visualBlueprint?.cloneMode
                ? { cloneMode: context.visualBlueprint.cloneMode }
                : {}),
              ...(context.visualBlueprint?.assetPolicy
                ? { assetPolicy: context.visualBlueprint.assetPolicy }
                : {}),
            }
          }
        : {})
    };
  }

  async createAuditLog(input: CreateAuditLogInput): Promise<CreateAuditLogOutput> {
    return {
      action: input.action,
      metadata: input.metadata ?? {},
      occurredAt: new Date().toISOString()
    };
  }
}
