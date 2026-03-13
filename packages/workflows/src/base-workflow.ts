import type { StructuredLogger } from '@gsgroup/core';

export type WorkflowStatus = 'completed' | 'failed';
export type WorkflowStepStatus = 'running' | 'completed' | 'failed';

export interface WorkflowContext {
  logger: StructuredLogger;
}

export interface WorkflowStepRecord {
  key: string;
  status: WorkflowStepStatus;
  startedAt: string;
  finishedAt?: string;
  error?: string;
}

export interface WorkflowRunResult<TOutput> {
  status: WorkflowStatus;
  output?: TOutput;
  steps: WorkflowStepRecord[];
  error?: string;
}

export interface WorkflowStep<TInput, TState> {
  key: string;
  run(args: {
    input: TInput;
    state: TState;
    logger: StructuredLogger;
  }): Promise<TState>;
}

export abstract class Workflow<TInput, TState, TOutput> {
  protected abstract readonly workflowName: string;
  protected abstract initializeState(input: TInput): TState;
  protected abstract steps(): Array<WorkflowStep<TInput, TState>>;
  protected abstract buildOutput(state: TState): TOutput;

  async run(input: TInput, context: WorkflowContext): Promise<WorkflowRunResult<TOutput>> {
    const stepRecords: WorkflowStepRecord[] = [];
    let state = this.initializeState(input);

    for (const step of this.steps()) {
      const startedAt = new Date().toISOString();
      stepRecords.push({
        key: step.key,
        status: 'running',
        startedAt
      });

      try {
        state = await step.run({
          input,
          state,
          logger: context.logger.child({
            workflow: this.workflowName,
            step: step.key
          })
        });

        const record = stepRecords[stepRecords.length - 1];
        if (record) {
          record.status = 'completed';
          record.finishedAt = new Date().toISOString();
        }
      } catch (error) {
        const record = stepRecords[stepRecords.length - 1];
        if (record) {
          record.status = 'failed';
          record.error = error instanceof Error ? error.message : 'Unknown workflow step error';
          record.finishedAt = new Date().toISOString();
        }

        return {
          status: 'failed',
          steps: stepRecords,
          error: error instanceof Error ? error.message : 'Unknown workflow error'
        };
      }
    }

    return {
      status: 'completed',
      output: this.buildOutput(state),
      steps: stepRecords
    };
  }
}
