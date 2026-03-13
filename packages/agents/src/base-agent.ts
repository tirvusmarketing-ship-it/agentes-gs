import type { AgentReasoningService } from '@gsgroup/ai';
import type { StructuredLogger } from '@gsgroup/core';
import type { AgentCode, AgentDepartment, AgentRole, TeamCode } from '@gsgroup/schemas';

export type AgentResultStatus = 'completed' | 'needs_approval' | 'failed';

export interface AgentExecutionContext {
  runId: string;
  logger: StructuredLogger;
  now: Date;
  signal?: AbortSignal;
  reasoningService?: AgentReasoningService;
}

export interface AgentProfile {
  code: AgentCode;
  displayName: string;
  role: AgentRole;
  department: AgentDepartment;
  teamCode: TeamCode;
  description: string;
  reportsTo?: AgentCode;
  capabilities: string[];
  supportedMissionTypes: string[];
}

export interface AgentResult<TOutput> {
  status: AgentResultStatus;
  output?: TOutput;
  reason?: string;
  errorCode?: string;
  metadata?: Record<string, unknown>;
}

export interface Agent<TInput, TOutput> {
  readonly name: string;
  readonly version: string;
  readonly profile: AgentProfile;
  execute(input: TInput, context: AgentExecutionContext): Promise<AgentResult<TOutput>>;
}

export abstract class HierarchicalAgent<TInput, TOutput> implements Agent<TInput, TOutput> {
  abstract readonly version: string;
  abstract readonly profile: AgentProfile;

  get name(): string {
    return this.profile.code;
  }

  abstract execute(input: TInput, context: AgentExecutionContext): Promise<AgentResult<TOutput>>;
}
