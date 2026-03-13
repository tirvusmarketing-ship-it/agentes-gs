import type {
  ProviderStructuredGenerationRequest,
  ProviderStructuredGenerationResult,
  AIProviderName,
} from './types';

export interface AIProvider {
  readonly name: AIProviderName;
  isConfigured(): boolean;
  generateStructuredOutput<TOutput>(
    request: ProviderStructuredGenerationRequest<TOutput>,
  ): Promise<ProviderStructuredGenerationResult>;
}
