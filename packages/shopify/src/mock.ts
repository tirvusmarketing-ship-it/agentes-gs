import type {
  ShopifyAdapter,
  ShopifyBasicShopInfo,
  ShopifyCredentialLookup,
  ShopifyAccessScopeInspection,
  ShopifyMenuInput,
  ShopifyMenuRecord,
  ShopifyPageInput,
  ShopifyPageRecord,
  ShopifyProductInput,
  ShopifyProductRecord,
  ShopifyProductVariantInput,
} from './types';

export class MockShopifyAdapter implements ShopifyAdapter {
  async getAccessToken(
    _options?: ShopifyCredentialLookup & { forceRefresh?: boolean },
  ): Promise<string> {
    return 'mock-shopify-token';
  }

  async inspectAccessScopes(
    options?: ShopifyCredentialLookup & { forceRefresh?: boolean },
  ): Promise<ShopifyAccessScopeInspection> {
    return {
      checkedAt: new Date().toISOString(),
      storeId: options?.storeId ?? 'mock-store',
      shop: 'mock-store.myshopify.com',
      apiVersion: 'mock',
      token: {
        usedCachedToken: !options?.forceRefresh,
        grantedScopes: [
          'read_online_store_navigation',
          'write_online_store_navigation',
          'read_products',
          'write_products',
        ],
      },
      installation: {
        appInstallationId: 'gid://shopify/AppInstallation/mock',
        accessScopes: [
          { handle: 'read_online_store_navigation' },
          { handle: 'write_online_store_navigation' },
          { handle: 'read_products' },
          { handle: 'write_products' },
        ],
      },
    };
  }

  async graphqlRequest<TData, TVariables extends Record<string, unknown> = Record<string, unknown>>(
    _query: string,
    _variables?: TVariables,
    _lookup?: ShopifyCredentialLookup,
  ): Promise<TData> {
    return {} as TData;
  }

  async fetchBasicShopInfo(_lookup?: ShopifyCredentialLookup): Promise<ShopifyBasicShopInfo> {
    return {
      name: 'Mock Shopify Store',
      myshopifyDomain: 'mock-store.myshopify.com',
    };
  }

  async testConnection(lookup?: ShopifyCredentialLookup): Promise<{
    checkedAt: string;
    storeId: string;
    shop: ShopifyBasicShopInfo;
  }> {
    return {
      checkedAt: new Date().toISOString(),
      storeId: lookup?.storeId ?? 'mock-store',
      shop: await this.fetchBasicShopInfo(lookup),
    };
  }

  async findPageByHandle(_handle: string): Promise<ShopifyPageRecord | null> {
    return null;
  }

  async createPage(input: ShopifyPageInput): Promise<ShopifyPageRecord> {
    return {
      id: `gid://shopify/Page/mock-${input.handle}`,
      handle: input.handle,
      title: input.title,
      bodySummary: input.body,
      isPublished: Boolean(input.isPublished),
      updatedAt: new Date().toISOString(),
    };
  }

  async updatePage(pageId: string, input: ShopifyPageInput): Promise<ShopifyPageRecord> {
    return {
      id: pageId,
      handle: input.handle,
      title: input.title,
      bodySummary: input.body,
      isPublished: Boolean(input.isPublished),
      updatedAt: new Date().toISOString(),
    };
  }

  async findMenuByHandle(_handle: string): Promise<ShopifyMenuRecord | null> {
    return null;
  }

  async createMenu(input: ShopifyMenuInput): Promise<ShopifyMenuRecord> {
    return {
      id: `gid://shopify/Menu/mock-${input.handle}`,
      handle: input.handle,
      title: input.title,
      items: input.items.map((item, index) => ({
        id: `gid://shopify/MenuItem/mock-${index}`,
        title: item.title,
        type: item.type,
        url: item.url ?? null,
        resourceId: item.resourceId ?? null,
        items: [],
      })),
    };
  }

  async updateMenu(menuId: string, input: ShopifyMenuInput): Promise<ShopifyMenuRecord> {
    return {
      id: menuId,
      handle: input.handle,
      title: input.title,
      items: input.items.map((item, index) => ({
        id: `gid://shopify/MenuItem/mock-${index}`,
        title: item.title,
        type: item.type,
        url: item.url ?? null,
        resourceId: item.resourceId ?? null,
        items: [],
      })),
    };
  }

  async findProductByHandle(_handle: string): Promise<ShopifyProductRecord | null> {
    return null;
  }

  async createProduct(input: ShopifyProductInput): Promise<ShopifyProductRecord> {
    return {
      id: `gid://shopify/Product/mock-${input.handle}`,
      handle: input.handle,
      title: input.title,
      descriptionHtml: input.descriptionHtml,
      status: input.status ?? 'DRAFT',
      updatedAt: new Date().toISOString(),
      variants: input.variants.map((variant, index) => ({
        id: `gid://shopify/ProductVariant/mock-${index}`,
        title: variant.title,
        price: variant.price.toFixed(2),
        sku: variant.sku ?? null,
        selectedOptions: [],
      })),
    };
  }

  async updateProduct(
    productId: string,
    input: ShopifyProductInput,
  ): Promise<ShopifyProductRecord> {
    return {
      id: productId,
      handle: input.handle,
      title: input.title,
      descriptionHtml: input.descriptionHtml,
      status: input.status ?? 'DRAFT',
      updatedAt: new Date().toISOString(),
      variants: input.variants.map((variant, index) => ({
        id: `gid://shopify/ProductVariant/mock-${index}`,
        title: variant.title,
        price: variant.price.toFixed(2),
        sku: variant.sku ?? null,
        selectedOptions: [],
      })),
    };
  }

  async syncProductVariants(
    productId: string,
    variants: ShopifyProductVariantInput[],
  ): Promise<ShopifyProductRecord> {
    return {
      id: productId,
      handle: 'mock-handle',
      title: 'Mock product',
      descriptionHtml: null,
      status: 'DRAFT',
      updatedAt: new Date().toISOString(),
      variants: variants.map((variant, index) => ({
        id: `gid://shopify/ProductVariant/mock-${index}`,
        title: variant.title,
        price: variant.price.toFixed(2),
        sku: variant.sku ?? null,
        selectedOptions: [],
      })),
    };
  }
}
