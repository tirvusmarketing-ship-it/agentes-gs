import type { FastifyInstance } from 'fastify';
import type { ShopifyConnectionService } from '../services/shopify-connection-service';

interface RegisterShopifyRoutesDependencies {
  shopifyConnectionService: ShopifyConnectionService;
}

export const registerShopifyRoutes = async (
  app: FastifyInstance,
  dependencies: RegisterShopifyRoutesDependencies,
): Promise<void> => {
  app.get('/shopify/test-connection', async () => {
    return dependencies.shopifyConnectionService.testConnection();
  });

  app.get('/shopify/access-scopes', async (request) => {
    const { forceRefresh } = (request.query as { forceRefresh?: string }) ?? {};
    return dependencies.shopifyConnectionService.inspectAccessScopes({
      forceRefresh: forceRefresh === 'true',
    });
  });
};
