export class AIProviderError extends Error {
  constructor(
    public readonly code:
      | 'not_configured'
      | 'timeout'
      | 'http_error'
      | 'provider_rejected'
      | 'invalid_response'
      | 'schema_validation_failed'
      | 'prompt_not_found',
    message: string,
    public readonly retryable = false,
  ) {
    super(message);
    this.name = 'AIProviderError';
  }
}
