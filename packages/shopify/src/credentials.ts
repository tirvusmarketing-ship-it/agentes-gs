import type {
  ShopifyCredentialLookup,
  ShopifyCredentialProvider,
  ShopifyCredentials,
  ShopifyLogger,
} from './types';
import { ShopifyConfigurationError } from './errors';

const DEFAULT_SHOPIFY_API_VERSION = '2025-10';
const DEFAULT_ENV_STORE_ID = 'env-shopify-store';
const SHOP_PREFIX_PATTERN = /^[a-z0-9][a-z0-9-]*$/i;
const SHOP_DOMAIN_PATTERN = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i;

class NoopShopifyLogger implements ShopifyLogger {
  debug(_message: string): void {}
  info(_message: string): void {}
  warn(_message: string): void {}
  error(_message: string): void {}
  child(_bindings: Record<string, unknown>): ShopifyLogger {
    return this;
  }
}

export const normalizeShopDomain = (input: string): string | null => {
  const withoutProtocol = input.replace(/^https?:\/\//i, '');
  const shopValue = withoutProtocol.replace(/\/.*$/, '').trim().toLowerCase();

  if (SHOP_DOMAIN_PATTERN.test(shopValue)) {
    return shopValue;
  }

  if (SHOP_PREFIX_PATTERN.test(shopValue)) {
    return `${shopValue}.myshopify.com`;
  }

  return null;
};

export interface EnvShopifyCredentialProviderOptions {
  shop?: string | undefined;
  clientId?: string | undefined;
  clientSecret?: string | undefined;
  apiVersion?: string | undefined;
  storeId?: string | undefined;
  logger?: ShopifyLogger | undefined;
}

export class EnvShopifyCredentialProvider implements ShopifyCredentialProvider {
  private readonly logger: ShopifyLogger;
  private readonly options: EnvShopifyCredentialProviderOptions;

  constructor(options: EnvShopifyCredentialProviderOptions) {
    this.options = options;
    this.logger = options.logger ?? new NoopShopifyLogger();
  }

  async getCredentials(lookup?: ShopifyCredentialLookup): Promise<ShopifyCredentials | null> {
    const storeId = this.options.storeId ?? DEFAULT_ENV_STORE_ID;
    if (lookup?.storeId && lookup.storeId !== storeId) {
      this.logger.debug('Env Shopify credentials not found for requested store', {
        requestedStoreId: lookup.storeId,
        availableStoreId: storeId,
      });
      return null;
    }

    if (!this.options.shop || !this.options.clientId || !this.options.clientSecret) {
      this.logger.debug('Env Shopify credentials are not fully configured');
      return null;
    }

    const normalizedShop = normalizeShopDomain(this.options.shop);
    if (!normalizedShop) {
      throw new ShopifyConfigurationError(
        'Loja Shopify configurada em formato invalido.',
        {
          code: 'shop_invalid_format'
        },
      );
    }

    return {
      storeId,
      shop: normalizedShop,
      clientId: this.options.clientId,
      clientSecret: this.options.clientSecret,
      apiVersion: this.options.apiVersion ?? DEFAULT_SHOPIFY_API_VERSION,
    };
  }
}
