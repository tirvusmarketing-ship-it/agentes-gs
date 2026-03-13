import { AgentRunStatus, JobStatus, MissionStatus, StepStatus } from '@gsgroup/db';

export type PublicJobStatus =
  | 'queued'
  | 'running'
  | 'waiting_review'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type PublicMissionStatus = PublicJobStatus;
export type PublicStepStatus = 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
export type PublicAgentRunStatus = 'started' | 'completed' | 'failed';

const MISSION_STATUS_TO_PUBLIC: Record<MissionStatus, PublicMissionStatus> = {
  QUEUED: 'queued',
  RUNNING: 'running',
  WAITING_REVIEW: 'waiting_review',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELLED: 'cancelled'
};

const PUBLIC_TO_MISSION_STATUS: Record<PublicMissionStatus, MissionStatus> = {
  queued: MissionStatus.QUEUED,
  running: MissionStatus.RUNNING,
  waiting_review: MissionStatus.WAITING_REVIEW,
  completed: MissionStatus.COMPLETED,
  failed: MissionStatus.FAILED,
  cancelled: MissionStatus.CANCELLED
};

const JOB_STATUS_TO_PUBLIC: Record<JobStatus, PublicJobStatus> = {
  QUEUED: 'queued',
  RUNNING: 'running',
  WAITING_REVIEW: 'waiting_review',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELLED: 'cancelled'
};

const PUBLIC_TO_JOB_STATUS: Record<PublicJobStatus, JobStatus> = {
  queued: JobStatus.QUEUED,
  running: JobStatus.RUNNING,
  waiting_review: JobStatus.WAITING_REVIEW,
  completed: JobStatus.COMPLETED,
  failed: JobStatus.FAILED,
  cancelled: JobStatus.CANCELLED
};

const STEP_STATUS_TO_PUBLIC: Record<StepStatus, PublicStepStatus> = {
  PENDING: 'pending',
  RUNNING: 'running',
  COMPLETED: 'completed',
  FAILED: 'failed',
  SKIPPED: 'skipped'
};

const AGENT_RUN_STATUS_TO_PUBLIC: Record<AgentRunStatus, PublicAgentRunStatus> = {
  STARTED: 'started',
  COMPLETED: 'completed',
  FAILED: 'failed'
};

export const dbJobStatusToPublic = (status: JobStatus): PublicJobStatus => JOB_STATUS_TO_PUBLIC[status];
export const publicJobStatusToDb = (status: PublicJobStatus): JobStatus => PUBLIC_TO_JOB_STATUS[status];
export const dbMissionStatusToPublic = (status: MissionStatus): PublicMissionStatus =>
  MISSION_STATUS_TO_PUBLIC[status];
export const publicMissionStatusToDb = (status: PublicMissionStatus): MissionStatus =>
  PUBLIC_TO_MISSION_STATUS[status];
export const dbStepStatusToPublic = (status: StepStatus): PublicStepStatus =>
  STEP_STATUS_TO_PUBLIC[status];
export const dbAgentRunStatusToPublic = (status: AgentRunStatus): PublicAgentRunStatus =>
  AGENT_RUN_STATUS_TO_PUBLIC[status];
