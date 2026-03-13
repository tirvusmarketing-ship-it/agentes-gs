import { NoopLogger, type StructuredLogger } from '@gsgroup/core';
import { AIProviderError } from './errors';
import type { AIProvider } from './provider';
import type {
  AgentReasoningAttempt,
  AITraceSummary,
  AIPromptMessage,
  AIModelProfile,
  StructuredOutputSchema,
} from './types';

const safeJsonParse = (value: string): unknown => {
  try {
    return JSON.parse(value) as unknown;
  } catch (error) {
    throw new AIProviderError(
      'invalid_response',
      error instanceof Error ? error.message : 'Structured output was not valid JSON.',
    );
  }
};

const normalizeError = (error: unknown): AIProviderError => {
  if (error instanceof AIProviderError) {
    return error;
  }

  if (error instanceof DOMException && error.name === 'AbortError') {
    return new AIProviderError('timeout', 'AI request timed out.', true);
  }

  return new AIProviderError(
    'invalid_response',
    error instanceof Error ? error.message : 'Unknown AI execution error.',
  );
};

const buildTrace = (input: {
  provider: AIProvider['name'];
  modelProfileUsed: string;
  model: string;
  promptKey: string;
  agentCode: string;
  aiReasoningVersion: string;
  status: AITraceSummary['status'];
  attemptCount: number;
  durationMs: number;
  responseId?: string | null;
  finishReason?: string | null;
  rationaleSummary?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  totalTokens?: number | null;
  errorCode?: string | null;
  errorMessage?: string | null;
}): AITraceSummary => ({
  provider: input.provider,
  model: input.model,
  modelProfileUsed: input.modelProfileUsed,
  promptKey: input.promptKey,
  agentCode: input.agentCode,
  aiReasoningVersion: input.aiReasoningVersion,
  status: input.status,
  attemptCount: input.attemptCount,
  retryCount: Math.max(0, input.attemptCount - 1),
  durationMs: Math.max(0, Math.round(input.durationMs)),
  responseId: input.responseId ?? null,
  finishReason: input.finishReason ?? null,
  rationaleSummary: input.rationaleSummary ?? null,
  inputTokens: input.inputTokens ?? null,
  outputTokens: input.outputTokens ?? null,
  totalTokens: input.totalTokens ?? null,
  errorCode: input.errorCode ?? null,
  errorMessage: input.errorMessage ?? null,
});

export interface StructuredOutputRunnerDependencies {
  provider: AIProvider;
  logger?: StructuredLogger;
}

export interface StructuredOutputRunInput<TOutput> {
  agentCode: string;
  promptKey: string;
  aiReasoningVersion: string;
  modelProfile: AIModelProfile;
  messages: AIPromptMessage[];
  schema: StructuredOutputSchema<TOutput>;
  signal?: AbortSignal;
}

export class StructuredOutputRunner {
  private readonly provider: AIProvider;
  private readonly logger: StructuredLogger;

  constructor(dependencies: StructuredOutputRunnerDependencies) {
    this.provider = dependencies.provider;
    this.logger = dependencies.logger ?? new NoopLogger();
  }

  async run<TOutput>(
    input: StructuredOutputRunInput<TOutput>,
  ): Promise<AgentReasoningAttempt<TOutput>> {
    const startedAt = Date.now();
    const maxAttempts = Math.max(1, input.modelProfile.maxRetries + 1);
    let attempts = 0;
    let lastError: AIProviderError | null = null;

    while (attempts < maxAttempts) {
      attempts += 1;

      try {
        const providerResult = await this.provider.generateStructuredOutput({
          agentCode: input.agentCode,
          promptKey: input.promptKey,
          aiReasoningVersion: input.aiReasoningVersion,
          modelProfile: input.modelProfile,
          messages: input.messages,
          schema: input.schema,
          ...(input.signal ? { signal: input.signal } : {}),
        });
        const candidate = providerResult.parsedOutput ?? safeJsonParse(providerResult.rawText);
        let parsedOutput: TOutput;

        try {
          parsedOutput = input.schema.parse(candidate);
        } catch (error) {
          throw new AIProviderError(
            'schema_validation_failed',
            error instanceof Error ? error.message : 'Structured output did not match schema.',
          );
        }

        return {
          status: 'completed',
          output: parsedOutput,
          trace: buildTrace({
            provider: this.provider.name,
            modelProfileUsed: input.modelProfile.id,
            model: input.modelProfile.model,
            promptKey: input.promptKey,
            agentCode: input.agentCode,
            aiReasoningVersion: input.aiReasoningVersion,
            status: 'completed',
            attemptCount: attempts,
            durationMs: Date.now() - startedAt,
            responseId: providerResult.responseId,
            finishReason: providerResult.finishReason,
            rationaleSummary: providerResult.rationaleSummary,
            inputTokens: providerResult.inputTokens,
            outputTokens: providerResult.outputTokens,
            totalTokens: providerResult.totalTokens,
          }),
        };
      } catch (error) {
        const normalized = normalizeError(error);
        lastError = normalized;

        if (normalized.retryable && attempts < maxAttempts) {
          this.logger.warn('Retrying AI structured output prompt', {
            promptKey: input.promptKey,
            agentCode: input.agentCode,
            modelProfile: input.modelProfile.id,
            attempt: attempts,
            errorCode: normalized.code,
          });
          continue;
        }
      }
    }

    return {
      status: 'failed',
      trace: buildTrace({
        provider: this.provider.name,
        modelProfileUsed: input.modelProfile.id,
        model: input.modelProfile.model,
        promptKey: input.promptKey,
        agentCode: input.agentCode,
        aiReasoningVersion: input.aiReasoningVersion,
        status: 'failed',
        attemptCount: attempts,
        durationMs: Date.now() - startedAt,
        errorCode: lastError?.code ?? 'invalid_response',
        errorMessage: lastError?.message ?? 'AI execution failed.',
      }),
    };
  }
}
