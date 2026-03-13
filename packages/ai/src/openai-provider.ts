import { NoopLogger, type StructuredLogger } from '@gsgroup/core';
import { AIProviderError } from './errors';
import type { AIProvider } from './provider';
import type {
  AIMessageContentPart,
  ProviderStructuredGenerationRequest,
  ProviderStructuredGenerationResult,
} from './types';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const getString = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null;

const getNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const formatContentForInstructions = (content: string | AIMessageContentPart[]): string => {
  if (typeof content === 'string') {
    return content;
  }

  return content
    .map((part) =>
      part.type === 'text' ? part.text : `Imagem de referencia: ${part.imageUrl}`,
    )
    .join('\n');
};

const toOpenAIContent = (
  content: string | AIMessageContentPart[],
): Array<Record<string, unknown>> => {
  if (typeof content === 'string') {
    return [{ type: 'input_text', text: content }];
  }

  return content.map((part) =>
    part.type === 'text'
      ? { type: 'input_text', text: part.text }
      : { type: 'input_image', image_url: part.imageUrl },
  );
};

const extractOutputText = (payload: Record<string, unknown>): string | null => {
  const direct = getString(payload.output_text);
  if (direct) {
    return direct;
  }

  const output = Array.isArray(payload.output) ? payload.output : [];
  const texts: string[] = [];

  for (const item of output) {
    if (!isRecord(item)) {
      continue;
    }

    const content = Array.isArray(item.content) ? item.content : [];
    for (const part of content) {
      if (!isRecord(part)) {
        continue;
      }

      if (getString(part.type) !== 'output_text') {
        continue;
      }

      const directText = getString(part.text);
      if (directText) {
        texts.push(directText);
        continue;
      }

      if (isRecord(part.text)) {
        const nestedText = getString(part.text.value);
        if (nestedText) {
          texts.push(nestedText);
        }
      }
    }
  }

  return texts.length > 0 ? texts.join('\n') : null;
};

const extractReasoningSummary = (payload: Record<string, unknown>): string | null => {
  const output = Array.isArray(payload.output) ? payload.output : [];
  const fragments: string[] = [];

  for (const item of output) {
    if (!isRecord(item) || getString(item.type) !== 'reasoning') {
      continue;
    }

    const summary = Array.isArray(item.summary) ? item.summary : [];
    for (const part of summary) {
      if (!isRecord(part)) {
        continue;
      }

      const text = getString(part.text);
      if (text) {
        fragments.push(text);
      }
    }
  }

  return fragments.length > 0 ? fragments.join(' ') : null;
};

const extractUsage = (payload: Record<string, unknown>) => {
  const usage = isRecord(payload.usage) ? payload.usage : {};

  return {
    inputTokens: getNumber(usage.input_tokens),
    outputTokens: getNumber(usage.output_tokens),
    totalTokens: getNumber(usage.total_tokens),
  };
};

const parseErrorMessage = (body: string): string => {
  try {
    const payload = JSON.parse(body) as unknown;
    if (isRecord(payload)) {
      const error = isRecord(payload.error) ? payload.error : payload;
      return (
        getString(error.message) ??
        getString(payload.message) ??
        'OpenAI request failed without a detailed message.'
      );
    }
  } catch {
    return body || 'OpenAI request failed without a detailed message.';
  }

  return 'OpenAI request failed without a detailed message.';
};

export interface OpenAIResponsesProviderDependencies {
  apiKey?: string;
  baseUrl?: string;
  logger?: StructuredLogger;
}

export class OpenAIResponsesProvider implements AIProvider {
  readonly name = 'openai' as const;
  private readonly apiKey: string | undefined;
  private readonly baseUrl: string;
  private readonly logger: StructuredLogger;

  constructor(dependencies: OpenAIResponsesProviderDependencies) {
    this.apiKey = dependencies.apiKey?.trim() || undefined;
    this.baseUrl = (dependencies.baseUrl ?? 'https://api.openai.com/v1').replace(/\/$/, '');
    this.logger = dependencies.logger ?? new NoopLogger();
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  async generateStructuredOutput<TOutput>(
    request: ProviderStructuredGenerationRequest<TOutput>,
  ): Promise<ProviderStructuredGenerationResult> {
    if (!this.apiKey) {
      throw new AIProviderError(
        'not_configured',
        'OpenAI provider is not configured for this environment.',
      );
    }

    const systemMessages = request.messages.filter((message) => message.role === 'system');
    const inputMessages = request.messages.filter((message) => message.role !== 'system');
    const response = await fetch(`${this.baseUrl}/responses`, {
      method: 'POST',
      ...(request.signal ? { signal: request.signal } : {}),
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: request.modelProfile.model,
        ...(systemMessages.length > 0
          ? {
              instructions: systemMessages
                .map((message) => formatContentForInstructions(message.content))
                .join('\n\n'),
            }
          : {}),
        input: inputMessages.map((message) => ({
          role: message.role,
          content: toOpenAIContent(message.content),
        })),
        text: {
          format: {
            type: 'json_schema',
            name: request.schema.name,
            ...(request.schema.description ? { description: request.schema.description } : {}),
            schema: request.schema.jsonSchema,
            strict: true,
          },
        },
        ...(typeof request.modelProfile.temperature === 'number'
          ? { temperature: request.modelProfile.temperature }
          : {}),
        ...(typeof request.modelProfile.maxOutputTokens === 'number'
          ? { max_output_tokens: request.modelProfile.maxOutputTokens }
          : {}),
        metadata: {
          agent_code: request.agentCode,
          prompt_key: request.promptKey,
          model_profile: request.modelProfile.id,
        },
        store: false,
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      const statusMessage = parseErrorMessage(body);
      const retryable = response.status === 408 || response.status === 429 || response.status >= 500;

      this.logger.warn('OpenAI structured output request failed', {
        promptKey: request.promptKey,
        agentCode: request.agentCode,
        model: request.modelProfile.model,
        statusCode: response.status,
        retryable,
      });

      throw new AIProviderError(
        response.status === 401 || response.status === 403 ? 'provider_rejected' : 'http_error',
        statusMessage,
        retryable,
      );
    }

    const payload = (await response.json()) as unknown;
    if (!isRecord(payload)) {
      throw new AIProviderError(
        'invalid_response',
        'OpenAI returned a non-object payload for a structured output request.',
      );
    }

    const rawText = extractOutputText(payload);
    if (!rawText) {
      throw new AIProviderError(
        'invalid_response',
        'OpenAI did not return structured output text.',
      );
    }

    return {
      responseId: getString(payload.id),
      finishReason: getString(payload.status),
      rationaleSummary: extractReasoningSummary(payload),
      rawText,
      ...extractUsage(payload),
    };
  }
}
