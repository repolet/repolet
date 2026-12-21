import type { ClaimedSchedule, ScheduleDefinition, ScheduleStore } from "./store.js";
import { parseCron } from "./cron.js";
interface Row {
  definition: ScheduleDefinition;
  nextRunAt: Date;
  lastRunAt?: Date;
  lockedBy?: string;
  lockedUntil?: number;
}

/** Single-process schedule store for development and tests only. */
export class InMemoryScheduleStore implements ScheduleStore {
  private readonly rows = new Map<string, Row>();
  async upsert(definition: ScheduleDefinition, nextRunAt: Date): Promise<void> {
    if (
      !definition.id ||
      definition.id.length > 200 ||
      !/^[a-z][a-z0-9_]*(?:\.[a-z0-9_]+)?$/.test(definition.eventName)
    )
      throw new TypeError("Schedule id or event name is invalid");
    parseCron(definition.cron);
    if (!Number.isFinite(nextRunAt.getTime())) throw new TypeError("nextRunAt must be valid");
    const old = this.rows.get(definition.id);
    this.rows.set(definition.id, {
      definition: structuredClone(definition),
      nextRunAt: new Date(nextRunAt),
      ...(old?.lastRunAt ? { lastRunAt: old.lastRunAt } : {})
    });
  }
  async remove(id: string): Promise<boolean> {
    return this.rows.delete(id);
  }
  async list() {
    return [...this.rows.values()].map((row) => ({
      ...structuredClone(row.definition),
      nextRunAt: new Date(row.nextRunAt),
      ...(row.lastRunAt ? { lastRunAt: new Date(row.lastRunAt) } : {})
    }));
  }
  async claimDue(workerId: string, leaseMs: number): Promise<ClaimedSchedule | null> {
    if (!workerId || workerId.length > 200 || !Number.isSafeInteger(leaseMs) || leaseMs < 1000)
      throw new TypeError("Invalid worker id or lease duration");
    const now = Date.now();
    const row = [...this.rows.values()]
      .filter(
        (item) =>
          item.definition.enabled !== false &&
          item.nextRunAt.getTime() <= now &&
          (!item.lockedUntil || item.lockedUntil <= now)
      )
      .sort((a, b) => a.nextRunAt.getTime() - b.nextRunAt.getTime())[0];
    if (!row) return null;
    row.lockedBy = workerId;
    row.lockedUntil = now + leaseMs;
    return {
      definition: structuredClone(row.definition) as ClaimedSchedule["definition"],
      scheduledAt: new Date(row.nextRunAt)
    };
  }
  async acknowledge(id: string, workerId: string, nextRunAt: Date): Promise<void> {
    const row = this.rows.get(id);
    if (!row || row.lockedBy !== workerId || (row.lockedUntil ?? 0) <= Date.now())
      throw new Error("Schedule lease is not owned or has expired");
    row.lastRunAt = new Date(row.nextRunAt);
    row.nextRunAt = new Date(nextRunAt);
    delete row.lockedBy;
    delete row.lockedUntil;
  }
  async release(id: string, workerId: string): Promise<void> {
    const row = this.rows.get(id);
    if (row?.lockedBy === workerId) {
      delete row.lockedBy;
      delete row.lockedUntil;
    }
  }
}
