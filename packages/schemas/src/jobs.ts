import { z } from 'zod';

export const jobStatusSchema = z.enum([
  'queued',
  'running',
  'waiting_review',
  'completed',
  'failed',
  'cancelled',
]);

export const jobStepStatusSchema = z.enum(['pending', 'running', 'completed', 'failed', 'skipped']);

export const workflowJobPayloadSchema = z.object({
  jobId: z.string().min(1),
});

export type JobStatus = z.infer<typeof jobStatusSchema>;
export type JobStepStatus = z.infer<typeof jobStepStatusSchema>;
export type WorkflowJobPayload = z.infer<typeof workflowJobPayloadSchema>;
