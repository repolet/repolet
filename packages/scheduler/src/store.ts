import type { EventEnvelope } from "@octoforge/core";

export interface ScheduleDefinition {
  id: string;
  eventName: string;
  cron: string;
  payload?: unknown;
  installationId?: number;
  repositoryId?: number;
  enabled?: boolean;
}
export interface ClaimedSchedule {
  definition: Required<Pick<ScheduleDefinition, "id" | "eventName" | "cron">> & ScheduleDefinition;
  scheduledAt: Date;
}
export interface ScheduleStore {
  upsert(definition: ScheduleDefinition, nextRunAt: Date): Promise<void>;
  remove(id: string): Promise<boolean>;
  list(): Promise<Array<ScheduleDefinition & { nextRunAt: Date; lastRunAt?: Date }>>;
  claimDue(workerId: string, leaseMs: number): Promise<ClaimedSchedule | null>;
  acknowledge(id: string, workerId: string, nextRunAt: Date): Promise<void>;
  release(id: string, workerId: string): Promise<void>;
}
export interface SchedulerOptions {
  store: ScheduleStore;
  queue: { enqueue(envelope: EventEnvelope): Promise<boolean> };
  workerId?: string;
  pollIntervalMs?: number;
  leaseMs?: number;
  batchSize?: number;
  onError?: (error: unknown) => void;
}
