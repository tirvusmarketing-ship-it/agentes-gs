import { Queue, type JobsOptions } from 'bullmq';
import {
  caioQueuePayloadSchema,
  workflowJobPayloadSchema,
  type CaioQueuePayload,
  type WorkflowJobPayload
} from '@gsgroup/schemas';
import type { RedisConnectionConfig } from '@gsgroup/core';

export const CAIO_QUEUE_NAME = 'caio-store-jobs';
export const CAIO_JOB_NAME = 'caio.execute.v1';
export const RAFAEL_QUEUE_NAME = 'rafael-opportunity-jobs';
export const RAFAEL_JOB_NAME = 'rafael.execute.v1';

export type QueueConnectionConfig = RedisConnectionConfig;

export const createCaioQueue = (connection: QueueConnectionConfig): Queue<CaioQueuePayload> => {
  return new Queue<CaioQueuePayload>(CAIO_QUEUE_NAME, { connection });
};

export const createRafaelQueue = (
  connection: QueueConnectionConfig,
): Queue<WorkflowJobPayload> => {
  return new Queue<WorkflowJobPayload>(RAFAEL_QUEUE_NAME, { connection });
};

export const enqueueCaioJob = async (
  queue: Queue<CaioQueuePayload>,
  payload: CaioQueuePayload,
  options?: JobsOptions,
): Promise<string> => {
  const validatedPayload = caioQueuePayloadSchema.parse(payload);
  const job = await queue.add(CAIO_JOB_NAME, validatedPayload, options);
  return String(job.id);
};

export const enqueueRafaelJob = async (
  queue: Queue<WorkflowJobPayload>,
  payload: WorkflowJobPayload,
  options?: JobsOptions,
): Promise<string> => {
  const validatedPayload = workflowJobPayloadSchema.parse(payload);
  const job = await queue.add(RAFAEL_JOB_NAME, validatedPayload, options);
  return String(job.id);
};
