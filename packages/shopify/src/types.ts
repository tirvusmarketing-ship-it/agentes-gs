export type ShopifyLogMetadata = Record<string, unknown>;

export interface ShopifyLogger {
  debug(message: string, metadata?: ShopifyLogMetadata): void;
  info(message: string, metadata?: ShopifyLogMetadata): void;
  warn(message: string, metadata?: ShopifyLogMetadata): void;
  error(message: string, metadata?: ShopifyLogMetadata): void;
  child(bindings: ShopifyLogMetadata): ShopifyLogger;
}

export interface ShopifyCredentialLookup {
  storeId?: string;
}

export interface ShopifyCredentials {
  storeId: string;
  shop: string;
  clientId: string;
  clientSecret: string;
  apiVersion: string;
}

export interface ShopifyCredentialProvider {
  getCredentials(lookup?: ShopifyCredentialLookup): Promise<ShopifyCredentials | null>;
}

export interface ShopifyTokenCacheEntry {
  accessToken: string;
  expiresAtEpochMs: number;
  grantedScopes: string[];
}

export interface ShopifyGraphqlError {
  message: string;
  extensions?: Record<string, unknown>;
}

export interface ShopifyGraphqlResponse<TData> {
  data?: TData;
  errors?: ShopifyGraphqlError[];
}

export interface ShopifyTokenResponse {
  access_token: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
}

export interface ShopifyBasicShopInfo {
  name: string;
  myshopifyDomain: string;
}

export interface ShopifyConnectionTestResult {
  checkedAt: string;
  storeId: string;
  shop: ShopifyBasicShopInfo;
}

export interface ShopifyAccessScopeRecord {
  handle: string;
}

export interface ShopifyAccessScopeInspection {
  checkedAt: string;
  storeId: string;
  shop: string;
  apiVersion: string;
  token: {
    usedCachedToken: boolean;
    grantedScopes: string[];
  };
  installation: {
    appInstallationId: string | null;
    accessScopes: ShopifyAccessScopeRecord[];
  };
}

export interface ShopifyThemeRecord {
  id: string;
  name: string;
  role: string;
}

export interface ShopifyThemeVisualDesignTokens {
  heroTone: string;
  accent: string;
  density: 'compact' | 'balanced';
}

export interface ShopifyThemeVisualTargetSection {
  key: string;
  status: 'ready_for_visual_implementation' | 'brief_only';
  notes: string;
}

export interface ShopifyThemeVisualSectionPayload {
  key: string;
  status: 'ready' | 'brief_only' | 'asset_required';
  headline?: string;
  body?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  bulletPoints?: string[];
  notes: string;
}

export interface ShopifyThemeVisualAssetBrief {
  key: string;
  title: string;
  purpose: string;
  prompt: string;
  required: boolean;
  notes?: string;
}

export interface ShopifyThemePendingAsset {
  key: string;
  title: string;
  requiredFor: string;
  reason: string;
  status: 'pending_asset' | 'brief_ready';
}

export type ShopifyThemeVisualCloneMode = 'exact_clone_authorized' | 'inspired_clone';

export type ShopifyThemeVisualSourceOwnership = 'owned' | 'licensed' | 'third_party_reference';

export type ShopifyThemeVisualAssetPolicy =
  | 'reuse_authorized'
  | 'generate_new'
  | 'manual_required';

export type ShopifyThemeMutationLevel = 'safe' | 'moderate' | 'advanced';

export interface ShopifyThemeAssetGenerationPlanItem {
  key: string;
  assetType: 'hero' | 'banner' | 'section_graphic' | 'icon_set';
  disposition: 'reused_authorized' | 'generated_new' | 'manual_required';
  destinationSections: string[];
  generationPrompt: string | null;
  sourceReference: string | null;
  rationale: string;
  humanReviewRequired: boolean;
}

export interface ShopifyThemeAssetGenerationPlan {
  assets: ShopifyThemeAssetGenerationPlanItem[];
  pendingActions: string[];
  qualityScore: number;
  rationaleSummary: string;
}

export interface ShopifyThemeVisualGenerationSummary {
  reusedAuthorized: number;
  generatedNew: number;
  manualRequired: number;
  pendingAssets: number;
  qualityScore: number;
  rationaleSummary: string;
}

export interface ShopifyThemeVisualApplicationInput {
  brandName: string;
  market: string;
  language: string;
  designTokens: ShopifyThemeVisualDesignTokens;
  targetSections: ShopifyThemeVisualTargetSection[];
  sectionPayloads: ShopifyThemeVisualSectionPayload[];
  bannerRequirements: string[];
  assetBriefs: ShopifyThemeVisualAssetBrief[];
  pendingAssets?: ShopifyThemePendingAsset[];
  pendingHeroAssets?: ShopifyThemePendingAsset[];
}

export interface ShopifyThemeAppliedSetting {
  key: string;
  value: string | number | boolean;
  action: 'updated' | 'reused';
  source: string;
}

export interface ShopifyThemeAppliedSection {
  key: string;
  themeSectionId: string;
  themeSectionType: string;
  action: 'updated' | 'reused';
  fields: string[];
  notes: string;
}

export interface ShopifyThemePartialAppliedSection {
  key: string;
  themeSectionId: string | null;
  themeSectionType: string | null;
  appliedFields: string[];
  missingFields: string[];
  notes: string;
}

export interface ShopifyThemeVisualManualAction {
  key: string;
  reason: string;
  blocking: boolean;
  manualActionType:
    | 'shopify_app_scope'
    | 'theme_support_gap'
    | 'theme_payload_mismatch'
    | 'theme_mutation_error'
    | 'theme_installation'
    | 'visual_asset_required';
}

export interface ShopifyThemeVisualApplicationSummary {
  status: 'applied' | 'partial_applied' | 'pending_manual_action';
  appliedCount: number;
  partialCount: number;
  pendingCount: number;
  visualQualityScore: number;
}

export interface ShopifyThemeVisualApplicationDiagnostics {
  templateType: 'json_template';
  sectionTypes: string[];
  supportedMappings: string[];
  writtenFiles: string[];
  skippedFiles: string[];
}

export interface ShopifyThemeVisualApplicationResult {
  checkedAt: string;
  visualBlueprintConsumed: boolean;
  theme: ShopifyThemeRecord;
  visualApplicationSummary: ShopifyThemeVisualApplicationSummary;
  appliedThemeSettings: ShopifyThemeAppliedSetting[];
  appliedSections: ShopifyThemeAppliedSection[];
  partialAppliedSections: ShopifyThemePartialAppliedSection[];
  pendingManualActions: ShopifyThemeVisualManualAction[];
  pendingAssets: ShopifyThemePendingAsset[];
  bannerRequirements: string[];
  assetBriefs: ShopifyThemeVisualAssetBrief[];
  warnings: string[];
  diagnostics: ShopifyThemeVisualApplicationDiagnostics;
}

export interface ShopifyPageInput {
  handle: string;
  title: string;
  body: string;
  isPublished?: boolean;
}

export interface ShopifyPageRecord {
  id: string;
  handle: string;
  title: string;
  bodySummary: string | null;
  isPublished: boolean;
  updatedAt: string | null;
}

export interface ShopifyMenuItemInput {
  title: string;
  type: 'HTTP' | 'PAGE';
  url?: string | null;
  resourceId?: string | null;
  items?: ShopifyMenuItemInput[];
}

export interface ShopifyMenuItemRecord {
  id: string | null;
  title: string;
  type: string;
  url: string | null;
  resourceId: string | null;
  items: ShopifyMenuItemRecord[];
}

export interface ShopifyMenuInput {
  handle: string;
  title: string;
  items: ShopifyMenuItemInput[];
}

export interface ShopifyMenuRecord {
  id: string;
  handle: string;
  title: string;
  items: ShopifyMenuItemRecord[];
}

export interface ShopifyProductVariantInput {
  title: string;
  price: number;
  sku?: string | null;
}

export interface ShopifyProductVariantRecord {
  id: string;
  title: string;
  price: string | null;
  sku: string | null;
  selectedOptions: Array<{
    name: string;
    value: string;
  }>;
}

export interface ShopifyProductInput {
  handle: string;
  title: string;
  descriptionHtml: string;
  productType?: string | null;
  vendor?: string | null;
  tags?: string[];
  status?: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  variants: ShopifyProductVariantInput[];
}

export interface ShopifyProductRecord {
  id: string;
  handle: string;
  title: string;
  descriptionHtml: string | null;
  status: string;
  updatedAt: string | null;
  variants: ShopifyProductVariantRecord[];
}

export interface ShopifyAdapter {
  getAccessToken(options?: ShopifyCredentialLookup & { forceRefresh?: boolean }): Promise<string>;
  inspectAccessScopes(
    options?: ShopifyCredentialLookup & { forceRefresh?: boolean },
  ): Promise<ShopifyAccessScopeInspection>;
  graphqlRequest<TData, TVariables extends Record<string, unknown> = Record<string, unknown>>(
    query: string,
    variables?: TVariables,
    lookup?: ShopifyCredentialLookup,
  ): Promise<TData>;
  fetchBasicShopInfo(lookup?: ShopifyCredentialLookup): Promise<ShopifyBasicShopInfo>;
  testConnection(lookup?: ShopifyCredentialLookup): Promise<ShopifyConnectionTestResult>;
  findPageByHandle(
    handle: string,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyPageRecord | null>;
  createPage(input: ShopifyPageInput, lookup?: ShopifyCredentialLookup): Promise<ShopifyPageRecord>;
  updatePage(
    pageId: string,
    input: ShopifyPageInput,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyPageRecord>;
  findMenuByHandle(
    handle: string,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyMenuRecord | null>;
  createMenu(input: ShopifyMenuInput, lookup?: ShopifyCredentialLookup): Promise<ShopifyMenuRecord>;
  updateMenu(
    menuId: string,
    input: ShopifyMenuInput,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyMenuRecord>;
  findProductByHandle(
    handle: string,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyProductRecord | null>;
  createProduct(
    input: ShopifyProductInput,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyProductRecord>;
  updateProduct(
    productId: string,
    input: ShopifyProductInput,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyProductRecord>;
  syncProductVariants(
    productId: string,
    variants: ShopifyProductVariantInput[],
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyProductRecord>;
}
