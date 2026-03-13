import type { AgentCode } from '@gsgroup/schemas';
import { HierarchicalAgent, type AgentExecutionContext, type AgentResult } from './base-agent';

export interface SpecialistExecutionOutput {
  specialistCode: AgentCode;
  specialty: string;
  summary: string;
  nextAction: string;
  confidenceScore?: number;
  qualityScore?: number;
  strengths?: string[];
  risks?: string[];
  handoffNotes?: string[];
}

export abstract class SpecialistAgent<TInput> extends HierarchicalAgent<
  TInput,
  SpecialistExecutionOutput
> {
  protected abstract readonly specialty: string;

  protected abstract buildSummary(input: TInput): {
    summary: string;
    nextAction: string;
    confidenceScore?: number;
    qualityScore?: number;
    strengths?: string[];
    risks?: string[];
    handoffNotes?: string[];
  };

  async execute(
    input: TInput,
    context: AgentExecutionContext,
  ): Promise<AgentResult<SpecialistExecutionOutput>> {
    const logger = context.logger.child({
      agent: this.name,
      runId: context.runId
    });
    const output = this.buildSummary(input);

    logger.info('Specialist execution completed', {
      specialty: this.specialty,
      nextAction: output.nextAction
    });

    return {
      status: 'completed',
      output: {
        specialistCode: this.profile.code,
        specialty: this.specialty,
        summary: output.summary,
        nextAction: output.nextAction,
        ...(typeof output.confidenceScore === 'number'
          ? { confidenceScore: output.confidenceScore }
          : {}),
        ...(typeof output.qualityScore === 'number' ? { qualityScore: output.qualityScore } : {}),
        ...(output.strengths ? { strengths: output.strengths } : {}),
        ...(output.risks ? { risks: output.risks } : {}),
        ...(output.handoffNotes ? { handoffNotes: output.handoffNotes } : {})
      }
    };
  }
}
