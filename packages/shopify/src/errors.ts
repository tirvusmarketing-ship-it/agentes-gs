export interface ShopifyAdapterErrorOptions {
  statusCode?: number;
  code?: string;
  details?: Record<string, unknown>;
  cause?: unknown;
}

export class ShopifyAdapterError extends Error {
  readonly statusCode: number | undefined;
  readonly code: string | undefined;
  readonly details: Record<string, unknown> | undefined;

  constructor(message: string, options: ShopifyAdapterErrorOptions = {}) {
    super(message, options.cause ? { cause: options.cause } : undefined);
    this.name = 'ShopifyAdapterError';
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.details = options.details;
  }
}

export class ShopifyConfigurationError extends ShopifyAdapterError {
  constructor(message: string, options: ShopifyAdapterErrorOptions = {}) {
    super(message, options);
    this.name = 'ShopifyConfigurationError';
  }
}

export class ShopifyAuthError extends ShopifyAdapterError {
  constructor(message: string, options: ShopifyAdapterErrorOptions = {}) {
    super(message, options);
    this.name = 'ShopifyAuthError';
  }
}

export class ShopifyRequestError extends ShopifyAdapterError {
  constructor(message: string, options: ShopifyAdapterErrorOptions = {}) {
    super(message, options);
    this.name = 'ShopifyRequestError';
  }
}
