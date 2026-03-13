import type { StructuredLogger } from '@gsgroup/core';
import type { ApiEnv } from '../env';
import {
  EnvShopifyCredentialProvider,
  ShopifyAdminApiAdapter,
  ShopifyAuthError,
  ShopifyConfigurationError,
  ShopifyRequestError,
  type ShopifyAdapter,
  type ShopifyCredentials,
  type ShopifyCredentialProvider,
} from '@gsgroup/shopify';

export type ShopifyConnectionStatus =
  | 'connected'
  | 'not_configured'
  | 'authentication_failed'
  | 'request_failed';

export interface ShopifyConnectionResponse {
  connected: boolean;
  status: ShopifyConnectionStatus;
  errorCode: string | null;
  checkedAt: string;
  message: string;
  apiVersion: string | null;
  shop: {
    storeId: string | null;
    configuredShop: string | null;
    name: string | null;
    myshopifyDomain: string | null;
  };
}

export interface ShopifyAccessScopesResponse {
  checkedAt: string;
  apiVersion: string | null;
  shop: {
    storeId: string | null;
    configuredShop: string | null;
  };
  token: {
    usedCachedToken: boolean;
    grantedScopes: string[];
  };
  installation: {
    appInstallationId: string | null;
    grantedScopes: string[];
  };
  expected: {
    menuScopes: Array<{
      handle: string;
      granted: boolean;
    }>;
    themeScopes: Array<{
      handle: string;
      granted: boolean;
    }>;
    missingMenuScopes: string[];
    missingThemeScopes: string[];
    allMenuScopesGranted: boolean;
    allThemeScopesGranted: boolean;
  };
}

const EXPECTED_MENU_SCOPES = [
  'read_online_store_navigation',
  'write_online_store_navigation',
] as const;
const EXPECTED_THEME_SCOPES = ['read_themes', 'write_themes'] as const;

interface ShopifyConnectionServiceDependencies {
  env: ApiEnv;
  logger: StructuredLogger;
  credentialProvider?: ShopifyCredentialProvider;
  adapter?: ShopifyAdapter;
}

const nowIso = (): string => new Date().toISOString();

export class ShopifyConnectionService {
  private readonly logger: StructuredLogger;
  private readonly credentialProvider: ShopifyCredentialProvider;
  private readonly adapter: ShopifyAdapter;

  constructor(dependencies: ShopifyConnectionServiceDependencies) {
    this.logger = dependencies.logger.child({ component: 'shopify_connection' });
    this.credentialProvider =
      dependencies.credentialProvider ??
      new EnvShopifyCredentialProvider({
        shop: dependencies.env.SHOPIFY_SHOP,
        clientId: dependencies.env.SHOPIFY_CLIENT_ID,
        clientSecret: dependencies.env.SHOPIFY_CLIENT_SECRET,
        apiVersion: dependencies.env.SHOPIFY_ADMIN_API_VERSION,
        logger: this.logger,
      });

    this.adapter =
      dependencies.adapter ??
      new ShopifyAdminApiAdapter({
        credentialProvider: this.credentialProvider,
        logger: this.logger,
      });
  }

  async testConnection(): Promise<ShopifyConnectionResponse> {
    const checkedAt = nowIso();
    let credentials: ShopifyCredentials | null = null;

    try {
      credentials = await this.credentialProvider.getCredentials();
      if (!credentials) {
        return {
          connected: false,
          status: 'not_configured',
          errorCode: null,
          checkedAt,
          message: 'Credenciais Shopify nao configuradas no ambiente.',
          apiVersion: null,
          shop: {
            storeId: null,
            configuredShop: null,
            name: null,
            myshopifyDomain: null,
          },
        };
      }

      const basicShopInfo = await this.adapter.fetchBasicShopInfo({
        storeId: credentials.storeId,
      });

      return {
        connected: true,
        status: 'connected',
        errorCode: null,
        checkedAt,
        message: 'Conexao Shopify validada com sucesso.',
        apiVersion: credentials.apiVersion,
        shop: {
          storeId: credentials.storeId,
          configuredShop: credentials.shop,
          name: basicShopInfo.name,
          myshopifyDomain: basicShopInfo.myshopifyDomain,
        },
      };
    } catch (error) {
      const classified = this.classifyConnectionError(error);
      this.logger.warn('Shopify test connection failed', {
        status: classified.status,
        message: classified.message,
        errorCode: classified.errorCode,
        storeId: credentials?.storeId ?? null,
        shop: credentials?.shop ?? null,
      });

      return {
        connected: false,
        status: classified.status,
        errorCode: classified.errorCode,
        checkedAt,
        message: classified.message,
        apiVersion: credentials?.apiVersion ?? null,
        shop: {
          storeId: credentials?.storeId ?? null,
          configuredShop: credentials?.shop ?? null,
          name: null,
          myshopifyDomain: null,
        },
      };
    }
  }

  async inspectAccessScopes(options?: {
    forceRefresh?: boolean;
  }): Promise<ShopifyAccessScopesResponse> {
    const credentials = await this.credentialProvider.getCredentials();
    if (!credentials) {
      throw new ShopifyConfigurationError('Credenciais Shopify nao configuradas no ambiente.');
    }

    const inspection = await this.adapter.inspectAccessScopes({
      storeId: credentials.storeId,
      ...(typeof options?.forceRefresh === 'boolean'
        ? { forceRefresh: options.forceRefresh }
        : {}),
    });
    const grantedScopeSet = new Set(
      inspection.installation.accessScopes.map((scope) => scope.handle),
    );
    const menuScopes = EXPECTED_MENU_SCOPES.map((handle) => ({
      handle,
      granted: grantedScopeSet.has(handle),
    }));
    const themeScopes = EXPECTED_THEME_SCOPES.map((handle) => ({
      handle,
      granted: grantedScopeSet.has(handle),
    }));
    const missingMenuScopes = menuScopes
      .filter((scope) => !scope.granted)
      .map((scope) => scope.handle);
    const missingThemeScopes = themeScopes
      .filter((scope) => !scope.granted)
      .map((scope) => scope.handle);

    return {
      checkedAt: inspection.checkedAt,
      apiVersion: inspection.apiVersion,
      shop: {
        storeId: inspection.storeId,
        configuredShop: inspection.shop,
      },
      token: inspection.token,
      installation: {
        appInstallationId: inspection.installation.appInstallationId,
        grantedScopes: inspection.installation.accessScopes.map((scope) => scope.handle),
      },
      expected: {
        menuScopes,
        themeScopes,
        missingMenuScopes,
        missingThemeScopes,
        allMenuScopesGranted: missingMenuScopes.length === 0,
        allThemeScopesGranted: missingThemeScopes.length === 0,
      },
    };
  }

  private classifyConnectionError(error: unknown): {
    status: Exclude<ShopifyConnectionStatus, 'connected'>;
    message: string;
    errorCode: string | null;
  } {
    if (error instanceof ShopifyConfigurationError) {
      if (error.code === 'shop_invalid_format') {
        return {
          status: 'not_configured',
          message: 'Loja Shopify configurada em formato invalido.',
          errorCode: 'shop_invalid_format',
        };
      }

      return {
        status: 'not_configured',
        message: 'Integracao Shopify nao configurada.',
        errorCode: error.code ?? 'shopify_not_configured',
      };
    }

    if (error instanceof ShopifyAuthError) {
      if (error.code === 'invalid_client_secret') {
        return {
          status: 'authentication_failed',
          message: 'Client secret do app Shopify invalido ou desatualizado.',
          errorCode: error.code,
        };
      }

      if (error.code === 'invalid_client_id') {
        return {
          status: 'authentication_failed',
          message: 'Client ID do app Shopify invalido ou ausente.',
          errorCode: error.code,
        };
      }

      if (error.code === 'app_not_installed') {
        return {
          status: 'authentication_failed',
          message: 'App nao instalado na loja Shopify.',
          errorCode: error.code,
        };
      }

      if (error.code === 'invalid_client') {
        return {
          status: 'authentication_failed',
          message: 'Credenciais do app Shopify invalidas.',
          errorCode: error.code,
        };
      }

      if (error.code === 'shop_not_found') {
        return {
          status: 'authentication_failed',
          message: 'Loja Shopify invalida ou inexistente.',
          errorCode: error.code,
        };
      }

      if (error.code === 'insufficient_scope') {
        return {
          status: 'authentication_failed',
          message: 'Escopos insuficientes para acessar a Admin API.',
          errorCode: error.code,
        };
      }

      if (error.code === 'store_not_supported') {
        return {
          status: 'authentication_failed',
          message: 'Loja fora do cenario suportado para client_credentials nesta etapa.',
          errorCode: error.code,
        };
      }

      if (error.code === 'incompatible_auth_flow') {
        return {
          status: 'authentication_failed',
          message:
            'Fluxo de autenticacao Shopify incompativel com esta etapa. Configure app backend (nao embedded), publique versao e instale na loja.',
          errorCode: error.code,
        };
      }

      return {
        status: 'authentication_failed',
        message: 'Falha de autenticacao no Shopify. Verifique app, credenciais e instalacao.',
        errorCode: error.code ?? 'shopify_auth_failed',
      };
    }

    if (error instanceof ShopifyRequestError) {
      if (error.code === 'insufficient_scope') {
        return {
          status: 'request_failed',
          message: 'Escopos insuficientes para a query da Shopify.',
          errorCode: error.code,
        };
      }

      return {
        status: 'request_failed',
        message: error.message,
        errorCode: error.code ?? 'shopify_request_failed',
      };
    }

    return {
      status: 'request_failed',
      message: error instanceof Error ? error.message : 'Erro desconhecido ao consultar Shopify.',
      errorCode: null,
    };
  }
}
