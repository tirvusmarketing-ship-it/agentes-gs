import { ShopifyAuthError, ShopifyConfigurationError, ShopifyRequestError } from './errors';
import type {
  ShopifyAdapter,
  ShopifyBasicShopInfo,
  ShopifyCredentialLookup,
  ShopifyCredentialProvider,
  ShopifyCredentials,
  ShopifyAccessScopeInspection,
  ShopifyGraphqlResponse,
  ShopifyLogger,
  ShopifyMenuInput,
  ShopifyMenuItemInput,
  ShopifyMenuItemRecord,
  ShopifyMenuRecord,
  ShopifyPageInput,
  ShopifyPageRecord,
  ShopifyProductInput,
  ShopifyProductRecord,
  ShopifyProductVariantInput,
  ShopifyProductVariantRecord,
  ShopifyTokenCacheEntry,
  ShopifyTokenResponse,
} from './types';

const DEFAULT_TOKEN_TTL_MS = 5 * 60 * 1000;
const TOKEN_REFRESH_SAFETY_WINDOW_MS = 60 * 1000;
const OAUTH_ERROR_CODE_PATTERN = /oauth error ([a-z_]+)/i;

class NoopShopifyLogger implements ShopifyLogger {
  debug(_message: string): void {}
  info(_message: string): void {}
  warn(_message: string): void {}
  error(_message: string): void {}
  child(_bindings: Record<string, unknown>): ShopifyLogger {
    return this;
  }
}

interface ParsedResponseBody {
  raw: string;
  json: unknown | null;
  htmlTitle: string | null;
  htmlText: string | null;
}

const extractGraphqlOperationName = (query: string): string | null => {
  const match = query.match(/\b(?:query|mutation)\s+([A-Za-z0-9_]+)/);
  return match?.[1] ?? null;
};

const extractStringExtension = (
  extensions: Record<string, unknown> | undefined,
  key: string,
): string | null => {
  const value = extensions?.[key];
  return typeof value === 'string' && value.length > 0 ? value : null;
};

const extractStringArrayExtension = (
  extensions: Record<string, unknown> | undefined,
  key: string,
): string[] => {
  const value = extensions?.[key];
  if (typeof value === 'string' && value.length > 0) {
    return [value];
  }

  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.length > 0)
    : [];
};

const parseResponseBody = async (response: Response): Promise<ParsedResponseBody> => {
  const raw = await response.text();
  if (!raw) {
    return {
      raw: '',
      json: null,
      htmlTitle: null,
      htmlText: null,
    };
  }

  let json: unknown | null = null;
  try {
    json = JSON.parse(raw) as unknown;
  } catch {
    json = null;
  }

  const titleMatch = raw.match(/<title>(.*?)<\/title>/i);
  const htmlText = raw
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return {
    raw,
    json,
    htmlTitle: titleMatch?.[1]?.trim() ?? null,
    htmlText: htmlText.length > 0 ? htmlText : null,
  };
};

const extractErrorMessageFromBody = (payload: ParsedResponseBody): string | null => {
  if (payload.json && typeof payload.json === 'object') {
    if ('error_description' in payload.json && typeof payload.json.error_description === 'string') {
      return payload.json.error_description;
    }

    if ('error' in payload.json && typeof payload.json.error === 'string') {
      return payload.json.error;
    }

    if ('message' in payload.json && typeof payload.json.message === 'string') {
      return payload.json.message;
    }
  }

  if (payload.htmlText) {
    return payload.htmlText;
  }

  return payload.htmlTitle;
};

const extractOauthCode = (payload: ParsedResponseBody): string | null => {
  if (payload.json && typeof payload.json === 'object') {
    if ('error' in payload.json && typeof payload.json.error === 'string') {
      return payload.json.error.toLowerCase();
    }
  }

  if (payload.htmlTitle) {
    const titleMatch = payload.htmlTitle.match(OAUTH_ERROR_CODE_PATTERN);
    if (titleMatch?.[1]) {
      return titleMatch[1].toLowerCase();
    }
  }

  const rawMatch = payload.raw.match(OAUTH_ERROR_CODE_PATTERN);
  if (rawMatch?.[1]) {
    return rawMatch[1].toLowerCase();
  }

  return null;
};

const classifyTokenError = (
  statusCode: number,
  payload: ParsedResponseBody,
): { code: string; message: string; technicalMessage: string | null } => {
  const oauthCode = extractOauthCode(payload);
  const rawMessage = extractErrorMessageFromBody(payload);
  const rawLower = payload.raw.toLowerCase();

  if (statusCode === 404) {
    return {
      code: 'shop_not_found',
      message: 'Loja Shopify invalida ou inexistente.',
      technicalMessage: rawMessage,
    };
  }

  if (oauthCode === 'shop_not_permitted' || rawLower.includes('shop_not_permitted')) {
    return {
      code: 'app_not_installed',
      message: 'App nao instalado na loja Shopify ou sem permissao para essa loja.',
      technicalMessage: rawMessage,
    };
  }

  if (
    rawLower.includes('not supported') ||
    rawLower.includes('unsupported') ||
    rawLower.includes('not available for this shop') ||
    rawLower.includes('store not supported')
  ) {
    return {
      code: 'store_not_supported',
      message: 'Loja fora do cenario suportado para client_credentials nesta etapa.',
      technicalMessage: rawMessage,
    };
  }

  if (
    rawLower.includes('missing or invalid client secret') ||
    rawLower.includes('invalid client secret')
  ) {
    return {
      code: 'invalid_client_secret',
      message: 'Client secret do app Shopify invalido ou ausente.',
      technicalMessage: rawMessage,
    };
  }

  if (rawLower.includes('missing or invalid client id') || rawLower.includes('invalid client id')) {
    return {
      code: 'invalid_client_id',
      message: 'Client ID do app Shopify invalido ou ausente.',
      technicalMessage: rawMessage,
    };
  }

  if (oauthCode === 'invalid_client' || rawLower.includes('invalid_client')) {
    return {
      code: 'invalid_client',
      message: 'Credenciais do app Shopify invalidas.',
      technicalMessage: rawMessage,
    };
  }

  if (oauthCode === 'invalid_scope' || rawLower.includes('invalid_scope')) {
    return {
      code: 'insufficient_scope',
      message: 'Escopos insuficientes no app Shopify.',
      technicalMessage: rawMessage,
    };
  }

  if (oauthCode === 'invalid_request' || rawLower.includes('invalid_request')) {
    return {
      code: 'incompatible_auth_flow',
      message:
        'Fluxo de autenticacao incompativel com client_credentials (app pode estar configurado como embedded ou sem release/instalacao adequada).',
      technicalMessage: rawMessage,
    };
  }

  return {
    code: 'token_request_failed',
    message: `Falha ao obter token da Shopify (status ${statusCode}).`,
    technicalMessage: rawMessage,
  };
};

const formatMoney = (value: number): string => value.toFixed(2);

const escapeGraphqlSearchValue = (value: string): string => value.replace(/"/g, '\\"');

const parseGrantedScopes = (scope: string | undefined): string[] =>
  typeof scope === 'string'
    ? scope
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
    : [];

const toMenuItemRecord = (node: MenuItemNode): ShopifyMenuItemRecord => ({
  id: node.id,
  title: node.title,
  type: node.type,
  url: node.url,
  resourceId: node.resourceId,
  items: node.items.map(toMenuItemRecord),
});

const toMenuRecord = (node: MenuNode): ShopifyMenuRecord => ({
  id: node.id,
  handle: node.handle,
  title: node.title,
  items: node.items.map(toMenuItemRecord),
});

const toPageRecord = (node: PageNode): ShopifyPageRecord => ({
  id: node.id,
  handle: node.handle,
  title: node.title,
  bodySummary: node.bodySummary,
  isPublished: node.isPublished,
  updatedAt: node.updatedAt,
});

const toProductVariantRecord = (node: ProductVariantNode): ShopifyProductVariantRecord => ({
  id: node.id,
  title: node.title,
  price: node.price,
  sku: node.sku,
  selectedOptions: node.selectedOptions,
});

const toProductRecord = (node: ProductNode): ShopifyProductRecord => ({
  id: node.id,
  handle: node.handle,
  title: node.title,
  descriptionHtml: node.descriptionHtml,
  status: node.status,
  updatedAt: node.updatedAt,
  variants: node.variants.nodes.map(toProductVariantRecord),
});

export interface ShopifyAdminApiAdapterOptions {
  credentialProvider: ShopifyCredentialProvider;
  logger?: ShopifyLogger;
  fetchImplementation?: typeof fetch;
}

interface GraphqlShopInfoResponse {
  shop: ShopifyBasicShopInfo;
}

interface ShopifyUserError {
  field?: string[] | null;
  message: string;
}

interface PageNode {
  id: string;
  handle: string;
  title: string;
  bodySummary: string | null;
  isPublished: boolean;
  updatedAt: string | null;
}

interface MenuItemNode {
  id: string | null;
  title: string;
  type: string;
  url: string | null;
  resourceId: string | null;
  items: MenuItemNode[];
}

interface MenuNode {
  id: string;
  handle: string;
  title: string;
  items: MenuItemNode[];
}

interface ProductVariantNode {
  id: string;
  title: string;
  price: string | null;
  sku: string | null;
  selectedOptions: Array<{
    name: string;
    value: string;
  }>;
}

interface ProductNode {
  id: string;
  handle: string;
  title: string;
  descriptionHtml: string | null;
  status: string;
  updatedAt: string | null;
  variants: {
    nodes: ProductVariantNode[];
  };
}

interface CurrentAppInstallationNode {
  id: string;
  accessScopes: Array<{
    handle: string;
  }>;
}

export class ShopifyAdminApiAdapter implements ShopifyAdapter {
  private readonly credentialProvider: ShopifyCredentialProvider;
  private readonly logger: ShopifyLogger;
  private readonly fetchImpl: typeof fetch;
  private readonly tokenCache = new Map<string, ShopifyTokenCacheEntry>();

  constructor(options: ShopifyAdminApiAdapterOptions) {
    this.credentialProvider = options.credentialProvider;
    this.logger =
      options.logger?.child({ component: 'shopify_adapter' }) ?? new NoopShopifyLogger();
    this.fetchImpl = options.fetchImplementation ?? fetch;
  }

  async getAccessToken(
    options: ShopifyCredentialLookup & { forceRefresh?: boolean } = {},
  ): Promise<string> {
    const credentials = await this.getCredentialsOrThrow(options);
    const cacheKey = credentials.storeId;
    const cachedToken = this.tokenCache.get(cacheKey);
    const now = Date.now();

    if (!options.forceRefresh && cachedToken && cachedToken.expiresAtEpochMs > now) {
      return cachedToken.accessToken;
    }

    const tokenResponse = await this.requestAccessToken(credentials);
    const ttlMs =
      typeof tokenResponse.expires_in === 'number' && tokenResponse.expires_in > 0
        ? tokenResponse.expires_in * 1000
        : DEFAULT_TOKEN_TTL_MS;

    const safeExpiresAt = now + Math.max(ttlMs - TOKEN_REFRESH_SAFETY_WINDOW_MS, 30 * 1000);
    this.tokenCache.set(cacheKey, {
      accessToken: tokenResponse.access_token,
      expiresAtEpochMs: safeExpiresAt,
      grantedScopes: parseGrantedScopes(tokenResponse.scope),
    });

    return tokenResponse.access_token;
  }

  async inspectAccessScopes(
    options: ShopifyCredentialLookup & { forceRefresh?: boolean } = {},
  ): Promise<ShopifyAccessScopeInspection> {
    const credentials = await this.getCredentialsOrThrow(options);
    const cachedToken = this.tokenCache.get(credentials.storeId);
    const usedCachedToken =
      !options.forceRefresh && Boolean(cachedToken && cachedToken.expiresAtEpochMs > Date.now());

    await this.getAccessToken(options);
    const refreshedCache = this.tokenCache.get(credentials.storeId);
    const response = await this.graphqlRequest<{
      currentAppInstallation: CurrentAppInstallationNode | null;
    }>(
      `
      query CurrentAppInstallationAccessScopes {
        currentAppInstallation {
          id
          accessScopes {
            handle
          }
        }
      }
      `,
      {},
      options,
    );

    return {
      checkedAt: new Date().toISOString(),
      storeId: credentials.storeId,
      shop: credentials.shop,
      apiVersion: credentials.apiVersion,
      token: {
        usedCachedToken,
        grantedScopes: refreshedCache?.grantedScopes ?? [],
      },
      installation: {
        appInstallationId: response.currentAppInstallation?.id ?? null,
        accessScopes:
          response.currentAppInstallation?.accessScopes.map((scope) => ({
            handle: scope.handle,
          })) ?? [],
      },
    };
  }

  async graphqlRequest<TData, TVariables extends Record<string, unknown> = Record<string, unknown>>(
    query: string,
    variables: TVariables = {} as TVariables,
    lookup?: ShopifyCredentialLookup,
  ): Promise<TData> {
    const credentials = await this.getCredentialsOrThrow(lookup);
    const cachedToken = this.tokenCache.get(credentials.storeId);
    const hadCachedToken = Boolean(cachedToken && cachedToken.expiresAtEpochMs > Date.now());
    const token = await this.getAccessToken(lookup);

    try {
      return await this.executeGraphqlRequest<TData>(credentials, token, query, variables);
    } catch (error) {
      const shouldRetryAfterAuthFailure = error instanceof ShopifyAuthError;
      const shouldRetryAfterScopeFailure =
        hadCachedToken &&
        error instanceof ShopifyRequestError &&
        error.code === 'insufficient_scope';

      if (!shouldRetryAfterAuthFailure && !shouldRetryAfterScopeFailure) {
        throw error;
      }

      this.logger.warn('Retrying Shopify GraphQL request with refreshed token', {
        storeId: credentials.storeId,
        shop: credentials.shop,
        retryReason: shouldRetryAfterAuthFailure ? 'auth_failure' : 'scope_refresh_after_reinstall',
        errorCode: error.code ?? null,
      });
      this.tokenCache.delete(credentials.storeId);
      const refreshedToken = await this.getAccessToken({
        ...lookup,
        forceRefresh: true,
      });
      return this.executeGraphqlRequest<TData>(credentials, refreshedToken, query, variables);
    }
  }

  async fetchBasicShopInfo(lookup?: ShopifyCredentialLookup): Promise<ShopifyBasicShopInfo> {
    const response = await this.graphqlRequest<GraphqlShopInfoResponse>(
      `
      query ShopifyBasicShopInfo {
        shop {
          name
          myshopifyDomain
        }
      }
      `,
      {},
      lookup,
    );

    if (!response.shop) {
      throw new ShopifyRequestError('Resposta do Shopify sem objeto shop.');
    }

    return response.shop;
  }

  async testConnection(lookup?: ShopifyCredentialLookup): Promise<{
    checkedAt: string;
    storeId: string;
    shop: ShopifyBasicShopInfo;
  }> {
    const credentials = await this.getCredentialsOrThrow(lookup);
    const shop = await this.fetchBasicShopInfo(lookup);

    return {
      checkedAt: new Date().toISOString(),
      storeId: credentials.storeId,
      shop,
    };
  }

  async findPageByHandle(
    handle: string,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyPageRecord | null> {
    const response = await this.graphqlRequest<{ pages: { nodes: PageNode[] } }, { query: string }>(
      `
      query FindPageByHandle($query: String!) {
        pages(first: 1, query: $query) {
          nodes {
            id
            handle
            title
            bodySummary
            isPublished
            updatedAt
          }
        }
      }
      `,
      { query: `handle:${escapeGraphqlSearchValue(handle)}` },
      lookup,
    );

    const page = response.pages.nodes[0] ?? null;
    return page ? toPageRecord(page) : null;
  }

  async createPage(
    input: ShopifyPageInput,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyPageRecord> {
    const response = await this.graphqlRequest<
      { pageCreate: { page: PageNode | null; userErrors: ShopifyUserError[] } },
      { page: ShopifyPageInput }
    >(
      `
      mutation PageCreate($page: PageCreateInput!) {
        pageCreate(page: $page) {
          page {
            id
            handle
            title
            bodySummary
            isPublished
            updatedAt
          }
          userErrors {
            field
            message
          }
        }
      }
      `,
      { page: input },
      lookup,
    );

    this.assertNoUserErrors('pageCreate', response.pageCreate.userErrors);
    if (!response.pageCreate.page) {
      throw new ShopifyRequestError('Shopify nao retornou a pagina criada.', {
        code: 'page_create_missing_payload',
      });
    }

    return toPageRecord(response.pageCreate.page);
  }

  async updatePage(
    pageId: string,
    input: ShopifyPageInput,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyPageRecord> {
    const response = await this.graphqlRequest<
      { pageUpdate: { page: PageNode | null; userErrors: ShopifyUserError[] } },
      { id: string; page: ShopifyPageInput }
    >(
      `
      mutation PageUpdate($id: ID!, $page: PageUpdateInput!) {
        pageUpdate(id: $id, page: $page) {
          page {
            id
            handle
            title
            bodySummary
            isPublished
            updatedAt
          }
          userErrors {
            field
            message
          }
        }
      }
      `,
      { id: pageId, page: input },
      lookup,
    );

    this.assertNoUserErrors('pageUpdate', response.pageUpdate.userErrors);
    if (!response.pageUpdate.page) {
      throw new ShopifyRequestError('Shopify nao retornou a pagina atualizada.', {
        code: 'page_update_missing_payload',
      });
    }

    return toPageRecord(response.pageUpdate.page);
  }

  async findMenuByHandle(
    handle: string,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyMenuRecord | null> {
    const response = await this.graphqlRequest<{ menus: { nodes: MenuNode[] } }>(
      `
      query ListMenus {
        menus(first: 50) {
          nodes {
            id
            handle
            title
            items {
              id
              title
              type
              url
              resourceId
              items {
                id
                title
                type
                url
                resourceId
                items {
                  id
                  title
                  type
                  url
                  resourceId
                }
              }
            }
          }
        }
      }
      `,
      {},
      lookup,
    );

    const menu = response.menus.nodes.find((item) => item.handle === handle) ?? null;
    return menu ? toMenuRecord(menu) : null;
  }

  async createMenu(
    input: ShopifyMenuInput,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyMenuRecord> {
    const response = await this.graphqlRequest<
      { menuCreate: { menu: MenuNode | null; userErrors: ShopifyUserError[] } },
      { title: string; handle: string; items: ShopifyMenuItemInput[] }
    >(
      `
      mutation MenuCreate($title: String!, $handle: String!, $items: [MenuItemCreateInput!]!) {
        menuCreate(title: $title, handle: $handle, items: $items) {
          menu {
            id
            handle
            title
            items {
              id
              title
              type
              url
              resourceId
              items {
                id
                title
                type
                url
                resourceId
              }
            }
          }
          userErrors {
            field
            message
          }
        }
      }
      `,
      {
        title: input.title,
        handle: input.handle,
        items: input.items,
      },
      lookup,
    );

    this.assertNoUserErrors('menuCreate', response.menuCreate.userErrors);
    if (!response.menuCreate.menu) {
      throw new ShopifyRequestError('Shopify nao retornou o menu criado.', {
        code: 'menu_create_missing_payload',
      });
    }

    return toMenuRecord(response.menuCreate.menu);
  }

  async updateMenu(
    menuId: string,
    input: ShopifyMenuInput,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyMenuRecord> {
    const existingMenu = await this.queryMenuById(menuId, lookup);
    const response = await this.graphqlRequest<
      { menuUpdate: { menu: MenuNode | null; userErrors: ShopifyUserError[] } },
      { id: string; title: string; handle: string; items: Array<Record<string, unknown>> }
    >(
      `
      mutation MenuUpdate($id: ID!, $title: String!, $handle: String, $items: [MenuItemUpdateInput!]!) {
        menuUpdate(id: $id, title: $title, handle: $handle, items: $items) {
          menu {
            id
            handle
            title
            items {
              id
              title
              type
              url
              resourceId
              items {
                id
                title
                type
                url
                resourceId
              }
            }
          }
          userErrors {
            field
            message
          }
        }
      }
      `,
      {
        id: menuId,
        title: input.title,
        handle: input.handle,
        items: this.buildMenuItemUpdateInputs(input.items, existingMenu?.items ?? []),
      },
      lookup,
    );

    this.assertNoUserErrors('menuUpdate', response.menuUpdate.userErrors);
    if (!response.menuUpdate.menu) {
      throw new ShopifyRequestError('Shopify nao retornou o menu atualizado.', {
        code: 'menu_update_missing_payload',
      });
    }

    return toMenuRecord(response.menuUpdate.menu);
  }

  async findProductByHandle(
    handle: string,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyProductRecord | null> {
    const response = await this.graphqlRequest<
      { products: { nodes: ProductNode[] } },
      { query: string }
    >(
      `
      query FindProductByHandle($query: String!) {
        products(first: 1, query: $query) {
          nodes {
            id
            handle
            title
            descriptionHtml
            status
            updatedAt
            variants(first: 25) {
              nodes {
                id
                title
                price
                sku
                selectedOptions {
                  name
                  value
                }
              }
            }
          }
        }
      }
      `,
      { query: `handle:${escapeGraphqlSearchValue(handle)}` },
      lookup,
    );

    const product = response.products.nodes[0] ?? null;
    return product ? toProductRecord(product) : null;
  }

  async createProduct(
    input: ShopifyProductInput,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyProductRecord> {
    const response = await this.graphqlRequest<
      { productCreate: { product: ProductNode | null; userErrors: ShopifyUserError[] } },
      { product: Record<string, unknown> }
    >(
      `
      mutation ProductCreate($product: ProductCreateInput) {
        productCreate(product: $product) {
          product {
            id
            handle
            title
            descriptionHtml
            status
            updatedAt
            variants(first: 25) {
              nodes {
                id
                title
                price
                sku
                selectedOptions {
                  name
                  value
                }
              }
            }
          }
          userErrors {
            field
            message
          }
        }
      }
      `,
      {
        product: this.buildProductInput(input),
      },
      lookup,
    );

    this.assertNoUserErrors('productCreate', response.productCreate.userErrors);
    if (!response.productCreate.product) {
      throw new ShopifyRequestError('Shopify nao retornou o produto criado.', {
        code: 'product_create_missing_payload',
      });
    }

    return this.syncProductVariants(response.productCreate.product.id, input.variants, lookup);
  }

  async updateProduct(
    productId: string,
    input: ShopifyProductInput,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyProductRecord> {
    const response = await this.graphqlRequest<
      { productUpdate: { product: ProductNode | null; userErrors: ShopifyUserError[] } },
      { product: Record<string, unknown> }
    >(
      `
      mutation ProductUpdate($product: ProductUpdateInput) {
        productUpdate(product: $product) {
          product {
            id
            handle
            title
            descriptionHtml
            status
            updatedAt
            variants(first: 25) {
              nodes {
                id
                title
                price
                sku
                selectedOptions {
                  name
                  value
                }
              }
            }
          }
          userErrors {
            field
            message
          }
        }
      }
      `,
      {
        product: this.buildProductInput(input, productId),
      },
      lookup,
    );

    this.assertNoUserErrors('productUpdate', response.productUpdate.userErrors);
    if (!response.productUpdate.product) {
      throw new ShopifyRequestError('Shopify nao retornou o produto atualizado.', {
        code: 'product_update_missing_payload',
      });
    }

    return this.syncProductVariants(response.productUpdate.product.id, input.variants, lookup);
  }

  async syncProductVariants(
    productId: string,
    variants: ShopifyProductVariantInput[],
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyProductRecord> {
    const product = await this.getProductById(productId, lookup);
    if (!product) {
      throw new ShopifyRequestError(
        'Produto Shopify nao encontrado para sincronizacao de variantes.',
        {
          code: 'product_not_found',
        },
      );
    }

    const updates = this.buildVariantUpdates(product, variants);
    if (updates.length === 0) {
      return product;
    }

    const response = await this.graphqlRequest<
      {
        productVariantsBulkUpdate: {
          productVariants: ProductVariantNode[];
          userErrors: ShopifyUserError[];
        };
      },
      { productId: string; variants: Array<Record<string, unknown>>; allowPartialUpdates: boolean }
    >(
      `
      mutation ProductVariantsBulkUpdate(
        $productId: ID!
        $variants: [ProductVariantsBulkInput!]!
        $allowPartialUpdates: Boolean
      ) {
        productVariantsBulkUpdate(
          productId: $productId
          variants: $variants
          allowPartialUpdates: $allowPartialUpdates
        ) {
          productVariants {
            id
            title
            price
            sku
            selectedOptions {
              name
              value
            }
          }
          userErrors {
            field
            message
          }
        }
      }
      `,
      {
        productId,
        variants: updates,
        allowPartialUpdates: false,
      },
      lookup,
    );

    this.assertNoUserErrors(
      'productVariantsBulkUpdate',
      response.productVariantsBulkUpdate.userErrors,
    );

    const refreshed = await this.getProductById(productId, lookup);
    if (!refreshed) {
      throw new ShopifyRequestError(
        'Produto Shopify nao encontrado apos sincronizacao de variantes.',
        {
          code: 'product_refresh_failed',
        },
      );
    }

    return refreshed;
  }

  private assertNoUserErrors(scope: string, userErrors: ShopifyUserError[] | undefined): void {
    if (!userErrors || userErrors.length === 0) {
      return;
    }

    const firstError = userErrors[0];
    if (!firstError) {
      return;
    }
    throw new ShopifyRequestError(`Shopify ${scope} falhou: ${firstError.message}`, {
      code: `${scope}_user_error`,
      details: {
        field: firstError.field ?? null,
        issues: userErrors,
      },
    });
  }

  private async queryMenuById(
    menuId: string,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyMenuRecord | null> {
    const response = await this.graphqlRequest<{ menu: MenuNode | null }, { id: string }>(
      `
      query MenuById($id: ID!) {
        menu(id: $id) {
          id
          handle
          title
          items {
            id
            title
            type
            url
            resourceId
            items {
              id
              title
              type
              url
              resourceId
              items {
                id
                title
                type
                url
                resourceId
              }
            }
          }
        }
      }
      `,
      { id: menuId },
      lookup,
    );

    return response.menu ? toMenuRecord(response.menu) : null;
  }

  private async getProductById(
    productId: string,
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyProductRecord | null> {
    const response = await this.graphqlRequest<{ product: ProductNode | null }, { id: string }>(
      `
      query ProductById($id: ID!) {
        product(id: $id) {
          id
          handle
          title
          descriptionHtml
          status
          updatedAt
          variants(first: 25) {
            nodes {
              id
              title
              price
              sku
              selectedOptions {
                name
                value
              }
            }
          }
        }
      }
      `,
      { id: productId },
      lookup,
    );

    return response.product ? toProductRecord(response.product) : null;
  }

  private buildMenuItemUpdateInputs(
    desiredItems: ShopifyMenuItemInput[],
    existingItems: ShopifyMenuItemRecord[],
  ): Array<Record<string, unknown>> {
    return desiredItems.map((item) => {
      const matched = this.matchMenuItem(existingItems, item);
      return {
        ...(matched?.id ? { id: matched.id } : {}),
        title: item.title,
        type: item.type,
        ...(item.resourceId ? { resourceId: item.resourceId } : {}),
        ...(item.url ? { url: item.url } : {}),
        ...(item.items && item.items.length > 0
          ? { items: this.buildMenuItemUpdateInputs(item.items, matched?.items ?? []) }
          : {}),
      };
    });
  }

  private matchMenuItem(
    existingItems: ShopifyMenuItemRecord[],
    desiredItem: ShopifyMenuItemInput,
  ): ShopifyMenuItemRecord | null {
    return (
      existingItems.find((item) => {
        if (desiredItem.resourceId && item.resourceId === desiredItem.resourceId) {
          return true;
        }

        if (desiredItem.url && item.url === desiredItem.url && item.title === desiredItem.title) {
          return true;
        }

        return item.title === desiredItem.title && item.type === desiredItem.type;
      }) ?? null
    );
  }

  private buildProductInput(
    input: ShopifyProductInput,
    productId?: string,
  ): Record<string, unknown> {
    return {
      ...(productId ? { id: productId } : {}),
      title: input.title,
      handle: input.handle,
      descriptionHtml: input.descriptionHtml,
      ...(input.productType ? { productType: input.productType } : {}),
      ...(input.vendor ? { vendor: input.vendor } : {}),
      ...(input.tags && input.tags.length > 0 ? { tags: input.tags } : {}),
      status: input.status ?? 'DRAFT',
      ...(input.variants.length > 1
        ? {
            productOptions: [
              {
                name: 'Formato',
                position: 1,
                values: input.variants.map((variant) => ({
                  name: variant.title,
                })),
              },
            ],
          }
        : {}),
    };
  }

  private buildVariantUpdates(
    product: ShopifyProductRecord,
    desiredVariants: ShopifyProductVariantInput[],
  ): Array<Record<string, unknown>> {
    if (desiredVariants.length === 0) {
      return [];
    }

    if (desiredVariants.length === 1) {
      const firstVariant = product.variants[0];
      const desiredVariant = desiredVariants[0];
      if (!firstVariant) {
        throw new ShopifyRequestError('Produto Shopify sem variante para sincronizacao.', {
          code: 'variant_missing',
        });
      }

      if (!desiredVariant) {
        return [];
      }

      return [this.toVariantUpdateInput(firstVariant.id, desiredVariant)];
    }

    if (product.variants.length !== desiredVariants.length) {
      throw new ShopifyRequestError(
        'Formato de variantes atual na Shopify nao permite sincronizacao automatica segura.',
        {
          code: 'variant_shape_mismatch',
          details: {
            existingVariantCount: product.variants.length,
            desiredVariantCount: desiredVariants.length,
          },
        },
      );
    }

    return desiredVariants.map((desiredVariant) => {
      const matched =
        product.variants.find((variant) => variant.title === desiredVariant.title) ??
        product.variants.find((variant) =>
          variant.selectedOptions.some((option) => option.value === desiredVariant.title),
        );

      if (!matched) {
        throw new ShopifyRequestError(
          `Variante ${desiredVariant.title} nao encontrada para sincronizacao automatica.`,
          {
            code: 'variant_shape_mismatch',
            details: {
              desiredVariantTitle: desiredVariant.title,
              existingVariants: product.variants.map((variant) => variant.title),
            },
          },
        );
      }

      return this.toVariantUpdateInput(matched.id, desiredVariant);
    });
  }

  private toVariantUpdateInput(
    variantId: string,
    desiredVariant: ShopifyProductVariantInput,
  ): Record<string, unknown> {
    return {
      id: variantId,
      price: formatMoney(desiredVariant.price),
      ...(desiredVariant.sku
        ? {
            inventoryItem: {
              sku: desiredVariant.sku,
            },
          }
        : {}),
    };
  }

  private async getCredentialsOrThrow(
    lookup?: ShopifyCredentialLookup,
  ): Promise<ShopifyCredentials> {
    const credentials = await this.credentialProvider.getCredentials(lookup);
    if (!credentials) {
      throw new ShopifyConfigurationError(
        'Credenciais Shopify nao configuradas para a loja solicitada.',
      );
    }

    return credentials;
  }

  private async requestAccessToken(credentials: ShopifyCredentials): Promise<ShopifyTokenResponse> {
    const url = `https://${credentials.shop}/admin/oauth/access_token`;
    const payload = new URLSearchParams();
    payload.set('client_id', credentials.clientId);
    payload.set('client_secret', credentials.clientSecret);
    // Current phase: server-to-server app using client_credentials grant.
    // Future embedded apps must migrate to token exchange + managed installation flow.
    payload.set('grant_type', 'client_credentials');

    const response = await this.fetchImpl(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: payload.toString(),
    });

    const responseBody = await parseResponseBody(response);
    if (!response.ok) {
      const tokenError = classifyTokenError(response.status, responseBody);
      this.logger.warn('Shopify token request failed', {
        storeId: credentials.storeId,
        shop: credentials.shop,
        statusCode: response.status,
        errorCode: tokenError.code,
        technicalMessage: tokenError.technicalMessage,
      });

      throw new ShopifyAuthError(tokenError.message, {
        statusCode: response.status,
        code: tokenError.code,
        ...(tokenError.technicalMessage
          ? {
              details: {
                technicalMessage: tokenError.technicalMessage,
              },
            }
          : {}),
      });
    }

    const tokenPayload = responseBody.json as ShopifyTokenResponse | null;
    if (!tokenPayload?.access_token) {
      throw new ShopifyAuthError('Shopify nao retornou access_token no fluxo client credentials.', {
        code: 'token_missing_access_token',
      });
    }

    this.logger.info('Shopify access token retrieved', {
      storeId: credentials.storeId,
      shop: credentials.shop,
      grantedScope: tokenPayload.scope ?? null,
    });

    return tokenPayload;
  }

  private async executeGraphqlRequest<
    TData,
    TVariables extends Record<string, unknown> = Record<string, unknown>,
  >(
    credentials: ShopifyCredentials,
    token: string,
    query: string,
    variables: TVariables,
  ): Promise<TData> {
    const endpoint = `https://${credentials.shop}/admin/api/${credentials.apiVersion}/graphql.json`;
    const response = await this.fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Shopify-Access-Token': token,
      },
      body: JSON.stringify({
        query,
        variables,
      }),
    });

    const parsedResponse = await parseResponseBody(response);
    const payload = parsedResponse.json as ShopifyGraphqlResponse<TData> | null;
    if (!response.ok) {
      const message = extractErrorMessageFromBody(parsedResponse);
      if (response.status === 401 || response.status === 403) {
        throw new ShopifyAuthError(
          message ?? `Shopify recusou token da GraphQL Admin API (status ${response.status}).`,
          {
            statusCode: response.status,
            code: response.status === 403 ? 'insufficient_scope' : 'token_invalid',
          },
        );
      }

      throw new ShopifyRequestError(
        message ?? `Requisicao GraphQL Shopify falhou (status ${response.status}).`,
        {
          statusCode: response.status,
        },
      );
    }

    if (payload?.errors && payload.errors.length > 0) {
      const firstError = payload.errors[0];
      const graphqlMessage = firstError?.message ?? 'Erro GraphQL desconhecido.';
      const graphqlCode = extractStringExtension(firstError?.extensions, 'code');
      const requiredAccess = extractStringArrayExtension(firstError?.extensions, 'requiredAccess');
      const documentation = extractStringExtension(firstError?.extensions, 'documentation');
      const operationName = extractGraphqlOperationName(query);
      const isAccessDenied =
        graphqlCode === 'ACCESS_DENIED' ||
        graphqlMessage.toLowerCase().includes('access denied') ||
        requiredAccess.length > 0;

      if (isAccessDenied) {
        this.logger.warn('Shopify GraphQL access denied', {
          storeId: credentials.storeId,
          shop: credentials.shop,
          operationName,
          graphqlCode,
          requiredAccess,
          documentation,
          technicalMessage: graphqlMessage,
        });
        throw new ShopifyRequestError('Escopo Shopify insuficiente para este recurso.', {
          code: 'insufficient_scope',
          details: {
            technicalMessage: graphqlMessage,
            graphqlCode,
            requiredAccess,
            documentation,
            operationName,
          },
        });
      }

      throw new ShopifyRequestError(graphqlMessage);
    }

    if (!payload?.data) {
      throw new ShopifyRequestError('Resposta GraphQL do Shopify sem campo data.');
    }

    return payload.data;
  }
}
