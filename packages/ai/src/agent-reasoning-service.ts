import { NoopLogger, type StructuredLogger } from '@gsgroup/core';
import { AIProviderError } from './errors';
import { AIModelProfileRegistry } from './model-registry';
import { AgentPromptRegistry } from './prompt-registry';
import type {
  AgentReasoningAttempt,
  AIReasoningRecord,
  AITraceSummary,
} from './types';
import { StructuredOutputRunner } from './structured-output-runner';
import type { AIProvider } from './provider';

export interface AgentReasoningServiceDependencies {
  provider: AIProvider;
  promptRegistry: AgentPromptRegistry;
  modelRegistry: AIModelProfileRegistry;
  logger?: StructuredLogger;
  aiReasoningVersion?: string;
}

const toFallbackTrace = (trace: AITraceSummary): AITraceSummary => ({
  ...trace,
  status: 'fallback',
});

export class AgentReasoningService {
  readonly aiReasoningVersion: string;
  private readonly provider: AIProvider;
  private readonly promptRegistry: AgentPromptRegistry;
  private readonly modelRegistry: AIModelProfileRegistry;
  private readonly logger: StructuredLogger;
  private readonly runner: StructuredOutputRunner;

  constructor(dependencies: AgentReasoningServiceDependencies) {
    this.provider = dependencies.provider;
    this.promptRegistry = dependencies.promptRegistry;
    this.modelRegistry = dependencies.modelRegistry;
    this.logger = dependencies.logger ?? new NoopLogger();
    this.aiReasoningVersion = dependencies.aiReasoningVersion ?? 'ai-core.v1';
    this.runner = new StructuredOutputRunner({
      provider: this.provider,
      logger: this.logger.child({ component: 'structured_output_runner' }),
    });
  }

  isEnabled(promptKey: string): boolean {
    return this.provider.isConfigured() && this.promptRegistry.has(promptKey);
  }

  async tryRunPrompt<TInput, TOutput>(input: {
    promptKey: string;
    input: TInput;
    signal?: AbortSignal;
  }): Promise<AgentReasoningAttempt<TOutput>> {
    if (!this.provider.isConfigured()) {
      return {
        status: 'failed',
        trace: {
          provider: this.provider.name,
          model: 'not_configured',
          modelProfileUsed: 'not_configured',
          promptKey: input.promptKey,
          agentCode: 'unknown',
          aiReasoningVersion: this.aiReasoningVersion,
          status: 'failed',
          attemptCount: 1,
          retryCount: 0,
          durationMs: 0,
          responseId: null,
          finishReason: null,
          rationaleSummary: null,
          inputTokens: null,
          outputTokens: null,
          totalTokens: null,
          errorCode: 'not_configured',
          errorMessage: 'AI provider not configured.',
        },
      };
    }

    if (!this.promptRegistry.has(input.promptKey)) {
      return {
        status: 'failed',
        trace: {
          provider: this.provider.name,
          model: 'prompt_not_found',
          modelProfileUsed: 'prompt_not_found',
          promptKey: input.promptKey,
          agentCode: 'unknown',
          aiReasoningVersion: this.aiReasoningVersion,
          status: 'failed',
          attemptCount: 1,
          retryCount: 0,
          durationMs: 0,
          responseId: null,
          finishReason: null,
          rationaleSummary: null,
          inputTokens: null,
          outputTokens: null,
          totalTokens: null,
          errorCode: 'prompt_not_found',
          errorMessage: `AI prompt ${input.promptKey} not registered.`,
        },
      };
    }

    try {
      const definition = this.promptRegistry.get<TInput, TOutput>(input.promptKey);
      const profile = this.modelRegistry.get(definition.modelProfileId);

      return this.runner.run({
        agentCode: definition.agentCode,
        promptKey: definition.key,
        aiReasoningVersion: this.aiReasoningVersion,
        modelProfile: profile,
        messages: definition.buildMessages(input.input),
        schema: definition.schema,
        ...(input.signal ? { signal: input.signal } : {}),
      });
    } catch (error) {
      const normalized =
        error instanceof AIProviderError
          ? error
          : new AIProviderError(
              'invalid_response',
              error instanceof Error ? error.message : 'Unknown AI reasoning error.',
            );

      return {
        status: 'failed',
        trace: {
          provider: this.provider.name,
          model: 'reasoning_error',
          modelProfileUsed: 'reasoning_error',
          promptKey: input.promptKey,
          agentCode: 'unknown',
          aiReasoningVersion: this.aiReasoningVersion,
          status: 'failed',
          attemptCount: 1,
          retryCount: 0,
          durationMs: 0,
          responseId: null,
          finishReason: null,
          rationaleSummary: null,
          inputTokens: null,
          outputTokens: null,
          totalTokens: null,
          errorCode: normalized.code,
          errorMessage: normalized.message,
        },
      };
    }
  }

  buildRecord<TOutput>(
    promptKey: string,
    attempt: AgentReasoningAttempt<TOutput> | null,
    options: {
      fallbackUsed?: boolean;
    } = {},
  ): AIReasoningRecord<TOutput> {
    if (!attempt) {
      return {
        used: false,
        modelProfileUsed: null,
        aiReasoningVersion: this.aiReasoningVersion,
        promptKey,
        rationaleSummary: null,
        structuredOutput: null,
        trace: null,
        errorCode: null,
        errorMessage: null,
      };
    }

    const trace = options.fallbackUsed ? toFallbackTrace(attempt.trace) : attempt.trace;

    return {
      used: attempt.status === 'completed' && !options.fallbackUsed,
      modelProfileUsed: trace.modelProfileUsed,
      aiReasoningVersion: this.aiReasoningVersion,
      promptKey,
      rationaleSummary: trace.rationaleSummary,
      structuredOutput: attempt.status === 'completed' ? attempt.output : null,
      trace,
      errorCode: trace.errorCode,
      errorMessage: trace.errorMessage,
    };
  }
}
