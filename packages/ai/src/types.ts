export type AIProviderName = 'openai';

export type AIMessageRole = 'system' | 'user' | 'assistant';

export interface AITextContentPart {
  type: 'text';
  text: string;
}

export interface AIImageUrlContentPart {
  type: 'image_url';
  imageUrl: string;
}

export type AIMessageContentPart = AITextContentPart | AIImageUrlContentPart;

export interface AIPromptMessage {
  role: AIMessageRole;
  content: string | AIMessageContentPart[];
}

export interface StructuredOutputSchema<TOutput> {
  name: string;
  description?: string;
  jsonSchema: Record<string, unknown>;
  parse(value: unknown): TOutput;
}

export interface AIModelProfile {
  id: string;
  provider: AIProviderName;
  model: string;
  timeoutMs: number;
  maxRetries: number;
  temperature?: number;
  maxOutputTokens?: number;
}

export interface AIUsageSummary {
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
}

export interface AITraceSummary extends AIUsageSummary {
  provider: AIProviderName;
  model: string;
  modelProfileUsed: string;
  promptKey: string;
  agentCode: string;
  aiReasoningVersion: string;
  status: 'completed' | 'failed' | 'fallback';
  attemptCount: number;
  retryCount: number;
  durationMs: number;
  responseId: string | null;
  finishReason: string | null;
  rationaleSummary: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface AIReasoningRecord<TStructuredOutput = unknown> {
  used: boolean;
  modelProfileUsed: string | null;
  aiReasoningVersion: string;
  promptKey: string;
  rationaleSummary: string | null;
  structuredOutput: TStructuredOutput | null;
  trace: AITraceSummary | null;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface ProviderStructuredGenerationRequest<TOutput> {
  agentCode: string;
  promptKey: string;
  aiReasoningVersion: string;
  modelProfile: AIModelProfile;
  messages: AIPromptMessage[];
  schema: StructuredOutputSchema<TOutput>;
  signal?: AbortSignal;
}

export interface ProviderStructuredGenerationResult extends AIUsageSummary {
  responseId: string | null;
  finishReason: string | null;
  rationaleSummary: string | null;
  rawText: string;
  parsedOutput?: unknown;
}

export type AgentReasoningAttempt<TOutput> =
  | {
      status: 'completed';
      output: TOutput;
      trace: AITraceSummary;
    }
  | {
      status: 'failed';
      trace: AITraceSummary;
    };

export interface AgentPromptDefinition<TInput, TOutput> {
  key: string;
  agentCode: string;
  modelProfileId: string;
  schema: StructuredOutputSchema<TOutput>;
  buildMessages(input: TInput): AIPromptMessage[];
}
