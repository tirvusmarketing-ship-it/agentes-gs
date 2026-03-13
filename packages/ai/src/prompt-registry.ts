import type { AgentPromptDefinition } from './types';

export class AgentPromptRegistry {
  private readonly definitions = new Map<string, AgentPromptDefinition<unknown, unknown>>();

  register<TInput, TOutput>(definition: AgentPromptDefinition<TInput, TOutput>): this {
    this.definitions.set(definition.key, definition as AgentPromptDefinition<unknown, unknown>);
    return this;
  }

  has(key: string): boolean {
    return this.definitions.has(key);
  }

  get<TInput, TOutput>(key: string): AgentPromptDefinition<TInput, TOutput> {
    const definition = this.definitions.get(key);
    if (!definition) {
      throw new Error(`AI prompt ${key} not found.`);
    }

    return definition as AgentPromptDefinition<TInput, TOutput>;
  }
}
