import { ShopifyRequestError } from './errors';
import type {
  ShopifyAdapter,
  ShopifyCredentialLookup,
  ShopifyLogger,
  ShopifyThemeAppliedSection,
  ShopifyThemeAppliedSetting,
  ShopifyThemePartialAppliedSection,
  ShopifyThemePendingAsset,
  ShopifyThemeRecord,
  ShopifyThemeVisualApplicationInput,
  ShopifyThemeVisualApplicationResult,
  ShopifyThemeVisualManualAction,
} from './types';

type JsonPrimitive = string | number | boolean | null;
type JsonValue = JsonPrimitive | JsonRecord | JsonArray;

interface JsonRecord {
  [key: string]: JsonValue;
}

interface JsonArray extends Array<JsonValue> {}

const REQUIRED_THEME_SCOPES = ['read_themes', 'write_themes'] as const;
const THEME_FILES_TO_READ = [
  'config/settings_data.json',
  'templates/index.json',
  'sections/header-group.json',
  'sections/footer-group.json',
] as const;
const THEME_JSON_HEADER_PATTERN = /^(\/\*[\s\S]*?\*\/\s*)/;

class NoopShopifyLogger implements ShopifyLogger {
  debug(_message: string, _metadata?: Record<string, unknown>): void {}
  info(_message: string, _metadata?: Record<string, unknown>): void {}
  warn(_message: string, _metadata?: Record<string, unknown>): void {}
  error(_message: string, _metadata?: Record<string, unknown>): void {}
  child(_bindings: Record<string, unknown>): ShopifyLogger {
    return this;
  }
}

interface ThemeFilesQueryResponse {
  theme: {
    id: string;
    name: string;
    role: string;
    files: {
      nodes: Array<{
        filename: string;
        body: {
          __typename: string;
          content?: string;
        };
      }>;
    };
  } | null;
}

interface ThemeListQueryResponse {
  themes: {
    nodes: Array<ShopifyThemeRecord>;
  };
}

interface ThemeFilesUpsertResponse {
  themeFilesUpsert: {
    upsertedThemeFiles: Array<{
      filename: string;
      checksumMd5: string | null;
      updatedAt: string;
    }>;
    userErrors: Array<{
      code?: string | null;
      field?: string[] | null;
      filename?: string | null;
      message: string;
    }>;
  };
}

interface ParsedThemeJsonDocument {
  filename: string;
  header: string;
  data: JsonRecord;
}

export interface ShopifyThemeVisualAdapterOptions {
  shopify: ShopifyAdapter;
  logger?: ShopifyLogger;
}

const isRecord = (value: JsonValue | undefined): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

const parseThemeJsonDocument = (
  filename: string,
  content: string,
): ParsedThemeJsonDocument => {
  const headerMatch = content.match(THEME_JSON_HEADER_PATTERN);
  const header = headerMatch?.[1] ?? '';
  const jsonText = content.replace(THEME_JSON_HEADER_PATTERN, '');
  const parsed = JSON.parse(jsonText) as JsonValue;

  if (!isRecord(parsed)) {
    throw new ShopifyRequestError(`Arquivo de tema ${filename} nao contem um objeto JSON valido.`, {
      code: 'theme_payload_mismatch',
      details: {
        filename,
      },
    });
  }

  return {
    filename,
    header,
    data: parsed,
  };
};

const serializeThemeJsonDocument = (document: ParsedThemeJsonDocument): string =>
  `${document.header}${JSON.stringify(document.data, null, 2)}\n`;

const ensureRecord = (target: JsonRecord, key: string): JsonRecord => {
  const current = target[key];
  if (isRecord(current)) {
    return current;
  }

  const next: JsonRecord = {};
  target[key] = next;
  return next;
};

const ensureNestedRecord = (target: JsonRecord, path: string[]): JsonRecord => {
  let current = target;
  for (const key of path) {
    current = ensureRecord(current, key);
  }
  return current;
};

const resolveThemeProfile = (input: ShopifyThemeVisualApplicationInput) => {
  const isWarm = input.designTokens.accent.toLowerCase() === 'warm';
  const isCompact = input.designTokens.density === 'compact';
  const isPerformanceHero = input.designTokens.heroTone.toLowerCase() === 'performance-driven';

  return {
    pageWidth: isCompact ? 'narrow' : 'page-width',
    primaryButtonRadius: isCompact ? 28 : 100,
    secondaryButtonRadius: isCompact ? 28 : 100,
    pillsBorderRadius: isCompact ? 24 : 40,
    badgeSaleColorScheme: isWarm ? 'scheme-3' : 'scheme-4',
    badgeSoldOutColorScheme: 'scheme-5',
    headerScheme: isWarm ? 'scheme-3' : 'scheme-1',
    headerTransparentScheme: 'scheme-6',
    heroScheme: isPerformanceHero ? 'scheme-6' : isWarm ? 'scheme-3' : 'scheme-1',
    featuredScheme: isWarm ? 'scheme-2' : 'scheme-2',
    footerScheme: isWarm ? 'scheme-3' : 'scheme-1',
  };
};

const updateScalarValue = (
  target: JsonRecord,
  key: string,
  value: string | number | boolean,
): 'updated' | 'reused' => {
  const current = target[key];
  if (current === value) {
    return 'reused';
  }

  target[key] = value;
  return 'updated';
};

const summarizeSectionAction = (
  actions: Array<'updated' | 'reused'>,
): 'updated' | 'reused' => (actions.includes('updated') ? 'updated' : 'reused');

const toPendingAssets = (input: ShopifyThemeVisualApplicationInput): ShopifyThemePendingAsset[] => {
  const explicitPendingAssets = input.pendingAssets ?? [];
  if (explicitPendingAssets.length > 0) {
    return explicitPendingAssets;
  }

  return input.assetBriefs.map((brief) => ({
    key: brief.key,
    title: brief.title,
    requiredFor: brief.key.includes('hero') ? 'hero' : 'visual',
    reason: brief.required
      ? 'Asset visual ainda nao foi produzido.'
      : 'Brief visual preparado para refinamento futuro.',
    status: brief.required ? 'brief_ready' : 'pending_asset',
  }));
};

const findSectionEntry = (
  document: ParsedThemeJsonDocument,
  predicate: (sectionId: string, section: JsonRecord) => boolean,
): { sectionId: string; section: JsonRecord } | null => {
  const sections = ensureRecord(document.data, 'sections');

  for (const [sectionId, value] of Object.entries(sections)) {
    if (!isRecord(value)) {
      continue;
    }

    if (predicate(sectionId, value)) {
      return {
        sectionId,
        section: value,
      };
    }
  }

  return null;
};

const findBlockEntry = (
  section: JsonRecord,
  predicate: (blockId: string, block: JsonRecord) => boolean,
): { blockId: string; block: JsonRecord } | null => {
  const blocks = ensureRecord(section, 'blocks');

  for (const [blockId, value] of Object.entries(blocks)) {
    if (!isRecord(value)) {
      continue;
    }

    if (predicate(blockId, value)) {
      return {
        blockId,
        block: value,
      };
    }
  }

  return null;
};

const buildManualAction = (
  key: string,
  reason: string,
  manualActionType: ShopifyThemeVisualManualAction['manualActionType'],
  blocking: boolean,
): ShopifyThemeVisualManualAction => ({
  key,
  reason,
  manualActionType,
  blocking,
});

export class ShopifyThemeVisualAdapter {
  private readonly shopify: ShopifyAdapter;
  private readonly logger: ShopifyLogger;

  constructor(options: ShopifyThemeVisualAdapterOptions) {
    this.shopify = options.shopify;
    this.logger = options.logger?.child({ component: 'shopify_theme_visual' }) ?? new NoopShopifyLogger();
  }

  async applyVisualBlueprint(
    input: ShopifyThemeVisualApplicationInput,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyThemeVisualApplicationResult> {
    const pendingAssets = toPendingAssets(input);
    const scopeInspection = await this.shopify.inspectAccessScopes(lookup);
    const grantedScopeSet = new Set(
      scopeInspection.installation.accessScopes.map((scope) => scope.handle),
    );
    const missingThemeScopes = REQUIRED_THEME_SCOPES.filter((scope) => !grantedScopeSet.has(scope));

    if (missingThemeScopes.length > 0) {
      const pendingManualAction = buildManualAction(
        'theme_scope_missing',
        `Pendencia operacional: aplicacao visual real no tema exige os escopos Shopify ${missingThemeScopes.join(', ')}. Atualize os escopos do app, publique uma nova versao, reinstale ou atualize a instalacao da loja e reexecute o job.`,
        'shopify_app_scope',
        false,
      );

      return this.buildResult({
        theme: {
          id: 'theme_unavailable',
          name: 'Tema principal nao inspecionado',
          role: 'UNKNOWN',
        },
        appliedThemeSettings: [],
        appliedSections: [],
        partialAppliedSections: [],
        pendingManualActions: [pendingManualAction],
        pendingAssets,
        bannerRequirements: input.bannerRequirements,
        assetBriefs: input.assetBriefs,
        warnings: [pendingManualAction.reason],
        diagnostics: {
          templateType: 'json_template',
          sectionTypes: [],
          supportedMappings: [],
          writtenFiles: [],
          skippedFiles: [...THEME_FILES_TO_READ],
        },
      });
    }

    const theme = await this.getMainTheme(lookup);
    const parsedFiles = await this.readThemeJsonDocuments(theme.id, lookup);
    const settingsData = parsedFiles.get('config/settings_data.json');
    const indexTemplate = parsedFiles.get('templates/index.json');
    const headerGroup = parsedFiles.get('sections/header-group.json');
    const footerGroup = parsedFiles.get('sections/footer-group.json');

    if (!settingsData || !indexTemplate || !headerGroup || !footerGroup) {
      const pendingManualAction = buildManualAction(
        'theme_files_missing',
        'Tema principal sem os arquivos JSON esperados para aplicacao visual segura.',
        'theme_installation',
        true,
      );

      return this.buildResult({
        theme,
        appliedThemeSettings: [],
        appliedSections: [],
        partialAppliedSections: [],
        pendingManualActions: [pendingManualAction],
        pendingAssets,
        bannerRequirements: input.bannerRequirements,
        assetBriefs: input.assetBriefs,
        warnings: [pendingManualAction.reason],
        diagnostics: {
          templateType: 'json_template',
          sectionTypes: [],
          supportedMappings: [],
          writtenFiles: [],
          skippedFiles: [...THEME_FILES_TO_READ],
        },
      });
    }

    const profile = resolveThemeProfile(input);
    const payloadByKey = new Map(input.sectionPayloads.map((payload) => [payload.key, payload]));
    const appliedThemeSettings: ShopifyThemeAppliedSetting[] = [];
    const appliedSections: ShopifyThemeAppliedSection[] = [];
    const partialAppliedSections: ShopifyThemePartialAppliedSection[] = [];
    const pendingManualActions: ShopifyThemeVisualManualAction[] = [];
    const warnings: string[] = [];
    const writtenFiles: string[] = [];
    const skippedFiles: string[] = [];

    const currentSettings = ensureRecord(settingsData.data, 'current');
    const applyThemeSetting = (
      key: string,
      value: string | number | boolean,
      source: string,
    ): void => {
      const action = updateScalarValue(currentSettings, key, value);
      appliedThemeSettings.push({
        key,
        value,
        action,
        source,
      });
    };

    applyThemeSetting('page_width', profile.pageWidth, 'designTokens.density');
    applyThemeSetting(
      'button_border_radius_primary',
      profile.primaryButtonRadius,
      'designTokens.density',
    );
    applyThemeSetting(
      'button_border_radius_secondary',
      profile.secondaryButtonRadius,
      'designTokens.density',
    );
    applyThemeSetting('pills_border_radius', profile.pillsBorderRadius, 'designTokens.density');
    applyThemeSetting(
      'badge_sale_color_scheme',
      profile.badgeSaleColorScheme,
      'designTokens.accent',
    );
    applyThemeSetting(
      'badge_sold_out_color_scheme',
      profile.badgeSoldOutColorScheme,
      'designTokens.accent',
    );

    const headerPayload = payloadByKey.get('header');
    const announcementSectionEntry = findSectionEntry(
      headerGroup,
      (_sectionId, section) => section['type'] === 'header-announcements',
    );
    const headerSectionEntry = findSectionEntry(
      headerGroup,
      (_sectionId, section) => section['type'] === 'header',
    );

    if (announcementSectionEntry && headerSectionEntry) {
      const sectionSettings = ensureNestedRecord(announcementSectionEntry.section, ['settings']);
      const announcementBlock = findBlockEntry(
        announcementSectionEntry.section,
        (_blockId, block) => block['type'] === '_announcement',
      );
      const headerSettings = ensureNestedRecord(headerSectionEntry.section, ['settings']);
      const sectionActions: Array<'updated' | 'reused'> = [];
      const fields: string[] = [];

      sectionActions.push(
        updateScalarValue(sectionSettings, 'color_scheme', profile.headerScheme),
      );
      fields.push('color_scheme');
      sectionActions.push(
        updateScalarValue(headerSettings, 'color_scheme_top', profile.headerScheme),
      );
      fields.push('color_scheme_top');
      sectionActions.push(
        updateScalarValue(
          headerSettings,
          'color_scheme_transparent',
          profile.headerTransparentScheme,
        ),
      );
      fields.push('color_scheme_transparent');

      if (announcementBlock) {
        const announcementSettings = ensureNestedRecord(announcementBlock.block, ['settings']);
        const announcementText =
          headerPayload?.headline ??
          `${input.brandName} com operacao ativa para ${input.market}.`;
        sectionActions.push(updateScalarValue(announcementSettings, 'text', announcementText));
        fields.push('announcement_text');
      } else {
        partialAppliedSections.push({
          key: 'header',
          themeSectionId: announcementSectionEntry.sectionId,
          themeSectionType: 'header-announcements',
          appliedFields: ['color_scheme'],
          missingFields: ['announcement_text'],
          notes: 'Tema sem bloco de announcement reutilizavel para texto.',
        });
      }

      appliedSections.push({
        key: 'header',
        themeSectionId: headerSectionEntry.sectionId,
        themeSectionType: 'header',
        action: summarizeSectionAction(sectionActions),
        fields,
        notes: 'Header e announcement bar atualizados com equivalencias nativas do tema.',
      });
    } else {
      const reason =
        'Tema atual nao possui header JSON com announcement bar compativel para aplicacao segura.';
      partialAppliedSections.push({
        key: 'header',
        themeSectionId: headerSectionEntry?.sectionId ?? null,
        themeSectionType: headerSectionEntry ? 'header' : null,
        appliedFields: [],
        missingFields: ['header', 'announcement_bar'],
        notes: reason,
      });
      pendingManualActions.push(
        buildManualAction('theme_support_header', reason, 'theme_support_gap', false),
      );
    }

    const heroPayload = payloadByKey.get('hero');
    const heroSectionEntry = findSectionEntry(
      indexTemplate,
      (_sectionId, section) => section['type'] === 'hero',
    );

    if (heroSectionEntry) {
      const heroSettings = ensureNestedRecord(heroSectionEntry.section, ['settings']);
      const heroTextBlock = findBlockEntry(
        heroSectionEntry.section,
        (_blockId, block) => block['type'] === 'text',
      );
      const heroButtonBlock = findBlockEntry(
        heroSectionEntry.section,
        (_blockId, block) => block['type'] === 'button',
      );
      const sectionActions: Array<'updated' | 'reused'> = [];
      const fields: string[] = [];

      sectionActions.push(updateScalarValue(heroSettings, 'color_scheme', profile.heroScheme));
      fields.push('color_scheme');

      if (heroTextBlock && heroPayload?.headline) {
        const textSettings = ensureNestedRecord(heroTextBlock.block, ['settings']);
        sectionActions.push(
          updateScalarValue(textSettings, 'text', `<p>${heroPayload.headline}</p>`),
        );
        fields.push('headline');
      } else {
        partialAppliedSections.push({
          key: 'hero',
          themeSectionId: heroSectionEntry.sectionId,
          themeSectionType: 'hero',
          appliedFields: ['color_scheme'],
          missingFields: ['headline'],
          notes: 'Hero sem bloco de texto editavel ou headline ausente no blueprint.',
        });
      }

      if (heroButtonBlock && heroPayload?.ctaLabel && heroPayload?.ctaUrl) {
        const buttonSettings = ensureNestedRecord(heroButtonBlock.block, ['settings']);
        sectionActions.push(updateScalarValue(buttonSettings, 'label', heroPayload.ctaLabel));
        fields.push('cta_label');
        sectionActions.push(updateScalarValue(buttonSettings, 'link', heroPayload.ctaUrl));
        fields.push('cta_url');
      } else {
        partialAppliedSections.push({
          key: 'hero',
          themeSectionId: heroSectionEntry.sectionId,
          themeSectionType: 'hero',
          appliedFields: ['color_scheme'],
          missingFields: ['cta_label', 'cta_url'],
          notes: 'Hero sem bloco de CTA editavel ou CTA ausente no blueprint.',
        });
      }

      appliedSections.push({
        key: 'hero',
        themeSectionId: heroSectionEntry.sectionId,
        themeSectionType: 'hero',
        action: summarizeSectionAction(sectionActions),
        fields,
        notes: 'Hero atualizado com texto e CTA seguros; asset segue como pendencia controlada.',
      });
    } else {
      const reason = 'Tema atual nao possui secao hero JSON compativel para aplicacao segura.';
      partialAppliedSections.push({
        key: 'hero',
        themeSectionId: null,
        themeSectionType: null,
        appliedFields: [],
        missingFields: ['hero'],
        notes: reason,
      });
      pendingManualActions.push(
        buildManualAction('theme_support_hero', reason, 'theme_support_gap', false),
      );
    }

    const featuredSectionEntry = findSectionEntry(
      indexTemplate,
      (_sectionId, section) => section['type'] === 'product-list',
    );

    if (featuredSectionEntry) {
      const featuredSettings = ensureNestedRecord(featuredSectionEntry.section, ['settings']);
      const featuredAction = updateScalarValue(
        featuredSettings,
        'color_scheme',
        profile.featuredScheme,
      );
      appliedSections.push({
        key: 'featured_products',
        themeSectionId: featuredSectionEntry.sectionId,
        themeSectionType: 'product-list',
        action: featuredAction,
        fields: ['color_scheme'],
        notes: 'Secao equivalente de destaque de produtos alinhada ao token visual.',
      });
    } else {
      const reason =
        'Tema atual nao possui secao equivalente de produtos em destaque para aplicacao segura.';
      partialAppliedSections.push({
        key: 'featured_products',
        themeSectionId: null,
        themeSectionType: null,
        appliedFields: [],
        missingFields: ['product-list'],
        notes: reason,
      });
      pendingManualActions.push(
        buildManualAction('theme_support_featured_products', reason, 'theme_support_gap', false),
      );
    }

    const footerPayload = payloadByKey.get('footer');
    const footerSectionEntry = findSectionEntry(
      footerGroup,
      (_sectionId, section) => section['type'] === 'footer',
    );

    if (footerSectionEntry) {
      const footerSettings = ensureNestedRecord(footerSectionEntry.section, ['settings']);
      const footerNewsletterBlock = findBlockEntry(
        footerSectionEntry.section,
        (_blockId, block) => block['type'] === 'email-signup',
      );
      const sectionActions: Array<'updated' | 'reused'> = [];
      const fields: string[] = [];

      sectionActions.push(updateScalarValue(footerSettings, 'color_scheme', profile.footerScheme));
      fields.push('color_scheme');

      if (footerNewsletterBlock) {
        const newsletterSettings = ensureNestedRecord(footerNewsletterBlock.block, ['settings']);
        const newsletterHeading = footerPayload?.headline ?? 'Receba novidades e ofertas';
        const newsletterLabel = footerPayload?.ctaLabel ?? 'Quero receber';
        sectionActions.push(updateScalarValue(newsletterSettings, 'heading', newsletterHeading));
        fields.push('newsletter_heading');
        sectionActions.push(updateScalarValue(newsletterSettings, 'label', newsletterLabel));
        fields.push('newsletter_label');
      } else {
        partialAppliedSections.push({
          key: 'footer',
          themeSectionId: footerSectionEntry.sectionId,
          themeSectionType: 'footer',
          appliedFields: ['color_scheme'],
          missingFields: ['newsletter_heading', 'newsletter_label'],
          notes: 'Tema sem bloco de newsletter reutilizavel no footer.',
        });
      }

      appliedSections.push({
        key: 'footer',
        themeSectionId: footerSectionEntry.sectionId,
        themeSectionType: 'footer',
        action: summarizeSectionAction(sectionActions),
        fields,
        notes: 'Footer institucional alinhado ao tom visual e captura de lead.',
      });
    } else {
      const reason = 'Tema atual nao possui footer JSON compativel para aplicacao segura.';
      partialAppliedSections.push({
        key: 'footer',
        themeSectionId: null,
        themeSectionType: null,
        appliedFields: [],
        missingFields: ['footer'],
        notes: reason,
      });
      pendingManualActions.push(
        buildManualAction('theme_support_footer', reason, 'theme_support_gap', false),
      );
    }

    for (const sectionKey of ['benefits', 'social_proof']) {
      const payload = payloadByKey.get(sectionKey);
      const reason =
        sectionKey === 'benefits'
          ? 'Tema atual nao possui cards ou icones nativos de beneficios.'
          : 'Tema atual nao possui bloco nativo de prova social ou reviews.';
      partialAppliedSections.push({
        key: sectionKey,
        themeSectionId: null,
        themeSectionType: null,
        appliedFields: [],
        missingFields: payload?.bulletPoints?.length ? ['section_layout', 'icons'] : ['section_layout'],
        notes: reason,
      });
      pendingManualActions.push(
        buildManualAction(`theme_support_${sectionKey}`, reason, 'theme_support_gap', false),
      );
    }

    if (pendingAssets.length > 0) {
      warnings.push(
        `${pendingAssets.length} asset(s) visuais seguem pendentes para concluir a camada visual.`,
      );
    }

    const serializedFiles = new Map<string, string>([
      ['config/settings_data.json', serializeThemeJsonDocument(settingsData)],
      ['templates/index.json', serializeThemeJsonDocument(indexTemplate)],
      ['sections/header-group.json', serializeThemeJsonDocument(headerGroup)],
      ['sections/footer-group.json', serializeThemeJsonDocument(footerGroup)],
    ]);

    const originalFiles = await this.readThemeFileTexts(theme.id, lookup);
    const filesToWrite = [...serializedFiles.entries()]
      .filter(([filename, content]) => content !== originalFiles.get(filename))
      .map(([filename, content]) => ({
        filename,
        body: {
          type: 'TEXT' as const,
          value: content,
        },
      }));

    for (const filename of serializedFiles.keys()) {
      if (filesToWrite.some((entry) => entry.filename === filename)) {
        writtenFiles.push(filename);
      } else {
        skippedFiles.push(filename);
      }
    }

    if (filesToWrite.length > 0) {
      try {
        const mutationResponse = await this.shopify.graphqlRequest<
          ThemeFilesUpsertResponse,
          {
            themeId: string;
            files: Array<{
              filename: string;
              body: {
                type: 'TEXT';
                value: string;
              };
            }>;
          }
        >(
          `
          mutation ThemeFilesUpsert($themeId: ID!, $files: [OnlineStoreThemeFilesUpsertFileInput!]!) {
            themeFilesUpsert(themeId: $themeId, files: $files) {
              upsertedThemeFiles {
                filename
                checksumMd5
                updatedAt
              }
              userErrors {
                code
                field
                filename
                message
              }
            }
          }
          `,
          {
            themeId: theme.id,
            files: filesToWrite,
          },
          lookup,
        );

        const firstUserError = mutationResponse.themeFilesUpsert.userErrors[0];
        if (firstUserError) {
          const reason = `Shopify recusou a aplicacao visual do tema: ${firstUserError.message}`;
          pendingManualActions.push(
            buildManualAction(
              firstUserError.code?.toLowerCase().includes('invalid')
                ? 'theme_payload_mismatch'
                : 'theme_mutation_error',
              reason,
              firstUserError.code?.toLowerCase().includes('invalid')
                ? 'theme_payload_mismatch'
                : 'theme_mutation_error',
              true,
            ),
          );
          warnings.push(reason);
        } else {
          this.logger.info('Shopify theme visual files updated', {
            themeId: theme.id,
            themeName: theme.name,
            writtenFiles,
          });
        }
      } catch (error) {
        if (error instanceof ShopifyRequestError && error.code === 'insufficient_scope') {
          const reason =
            'Pendencia operacional: o app Shopify ainda nao tem permissao efetiva para editar o tema desta loja.';
          pendingManualActions.push(
            buildManualAction('theme_scope_runtime', reason, 'shopify_app_scope', false),
          );
          warnings.push(reason);
        } else if (error instanceof ShopifyRequestError) {
          const reason = `Falha tecnica na mutation de tema Shopify: ${error.message}`;
          pendingManualActions.push(
            buildManualAction('theme_mutation_error', reason, 'theme_mutation_error', true),
          );
          warnings.push(reason);
        } else {
          throw error;
        }
      }
    } else {
      this.logger.info('Shopify theme visual application is already idempotent', {
        themeId: theme.id,
        themeName: theme.name,
      });
    }

    const sectionTypes = [
      ...[indexTemplate, headerGroup, footerGroup].flatMap((document) => {
        const sections = ensureRecord(document.data, 'sections');
        return Object.values(sections)
          .filter(isRecord)
          .map((section) => String(section['type'] ?? 'unknown'));
      }),
    ];

    return this.buildResult({
      theme,
      appliedThemeSettings,
      appliedSections,
      partialAppliedSections,
      pendingManualActions,
      pendingAssets,
      bannerRequirements: input.bannerRequirements,
      assetBriefs: input.assetBriefs,
      warnings,
      diagnostics: {
        templateType: 'json_template',
        sectionTypes,
        supportedMappings: ['header', 'hero', 'featured_products', 'footer'],
        writtenFiles,
        skippedFiles,
      },
    });
  }

  private async getMainTheme(lookup?: ShopifyCredentialLookup): Promise<ShopifyThemeRecord> {
    const response = await this.shopify.graphqlRequest<ThemeListQueryResponse>(
      `
      query MainOnlineStoreTheme {
        themes(first: 10, roles: [MAIN]) {
          nodes {
            id
            name
            role
          }
        }
      }
      `,
      {},
      lookup,
    );
    const theme = response.themes.nodes[0];
    if (!theme) {
      throw new ShopifyRequestError('Nenhum tema principal encontrado na Shopify.', {
        code: 'theme_installation',
      });
    }

    return theme;
  }

  private async readThemeJsonDocuments(
    themeId: string,
    lookup?: ShopifyCredentialLookup,
  ): Promise<Map<string, ParsedThemeJsonDocument>> {
    const fileTexts = await this.readThemeFileTexts(themeId, lookup);
    const parsed = new Map<string, ParsedThemeJsonDocument>();

    for (const [filename, content] of fileTexts.entries()) {
      parsed.set(filename, parseThemeJsonDocument(filename, content));
    }

    return parsed;
  }

  private async readThemeFileTexts(
    themeId: string,
    lookup?: ShopifyCredentialLookup,
  ): Promise<Map<string, string>> {
    const response = await this.shopify.graphqlRequest<
      ThemeFilesQueryResponse,
      { id: string; filenames: string[] }
    >(
      `
      query ThemeVisualFiles($id: ID!, $filenames: [String!]) {
        theme(id: $id) {
          id
          name
          role
          files(first: 20, filenames: $filenames) {
            nodes {
              filename
              body {
                __typename
                ... on OnlineStoreThemeFileBodyText {
                  content
                }
              }
            }
          }
        }
      }
      `,
      {
        id: themeId,
        filenames: [...THEME_FILES_TO_READ],
      },
      lookup,
    );

    const result = new Map<string, string>();

    for (const file of response.theme?.files.nodes ?? []) {
      if (file.body.__typename !== 'OnlineStoreThemeFileBodyText' || !file.body.content) {
        continue;
      }

      result.set(file.filename, file.body.content);
    }

    return result;
  }

  private buildResult(input: {
    theme: ShopifyThemeRecord;
    appliedThemeSettings: ShopifyThemeAppliedSetting[];
    appliedSections: ShopifyThemeAppliedSection[];
    partialAppliedSections: ShopifyThemePartialAppliedSection[];
    pendingManualActions: ShopifyThemeVisualManualAction[];
    pendingAssets: ShopifyThemePendingAsset[];
    bannerRequirements: string[];
    assetBriefs: ShopifyThemeVisualApplicationInput['assetBriefs'];
    warnings: string[];
    diagnostics: ShopifyThemeVisualApplicationResult['diagnostics'];
  }): ShopifyThemeVisualApplicationResult {
    const appliedCount = input.appliedSections.length + input.appliedThemeSettings.length;
    const partialCount = input.partialAppliedSections.length;
    const pendingCount = input.pendingManualActions.length + input.pendingAssets.length;
    const status =
      input.pendingManualActions.some((action) => action.blocking) && appliedCount === 0
        ? 'pending_manual_action'
        : partialCount > 0 || pendingCount > 0
          ? 'partial_applied'
          : 'applied';
    const visualQualityScore = clamp(
      88 +
        input.appliedSections.length * 2 +
        input.appliedThemeSettings.filter((setting) => setting.action === 'updated').length -
        input.partialAppliedSections.length * 6 -
        input.pendingAssets.filter((asset) => asset.status === 'brief_ready').length * 4 -
        input.pendingManualActions.filter((action) => action.blocking).length * 12,
      42,
      97,
    );

    return {
      checkedAt: new Date().toISOString(),
      visualBlueprintConsumed: true,
      theme: input.theme,
      visualApplicationSummary: {
        status,
        appliedCount,
        partialCount,
        pendingCount,
        visualQualityScore,
      },
      appliedThemeSettings: input.appliedThemeSettings,
      appliedSections: input.appliedSections,
      partialAppliedSections: input.partialAppliedSections,
      pendingManualActions: input.pendingManualActions,
      pendingAssets: input.pendingAssets,
      bannerRequirements: input.bannerRequirements,
      assetBriefs: input.assetBriefs,
      warnings: input.warnings,
      diagnostics: input.diagnostics,
    };
  }
}
