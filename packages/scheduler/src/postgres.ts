import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Pool, type PoolConfig } from "pg";
import type { ClaimedSchedule, ScheduleDefinition, ScheduleStore } from "./store.js";
import { parseCron } from "./cron.js";

export class PostgresScheduleStore implements ScheduleStore {
  readonly pool: Pool;
  constructor(config: PoolConfig | string, options: { onPoolError?: (error: Error) => void } = {}) {
    this.pool = new Pool(
      typeof config === "string"
        ? { connectionString: config, max: 5, connectionTimeoutMillis: 5000 }
        : { max: 5, connectionTimeoutMillis: 5000, ...config }
    );
    this.pool.on("error", (error: Error) => {
      if (options.onPoolError) {
        try {
          options.onPoolError(error);
        } catch {
          process.emitWarning("Scheduler pool error handler threw", {
            code: "OCTOFORGE_SCHEDULER_POOL_HANDLER"
          });
        }
      } else {
        process.emitWarning(`PostgreSQL scheduler pool error: ${error.name}`, {
          code: "OCTOFORGE_SCHEDULER_POOL_ERROR"
        });
      }
    });
  }
  async migrate(): Promise<void> {
    const sql = await readFile(
      fileURLToPath(new URL("../sql/001_schedules.sql", import.meta.url)),
      "utf8"
    );
    await this.pool.query(sql);
  }
  async upsert(definition: ScheduleDefinition, nextRunAt: Date): Promise<void> {
    if (
      !definition.id ||
      definition.id.length > 200 ||
      !/^[a-z][a-z0-9_]*(?:\.[a-z0-9_]+)?$/.test(definition.eventName)
    )
      throw new TypeError("Invalid schedule identity or event name");
    parseCron(definition.cron);
    if (!Number.isFinite(nextRunAt.getTime()))
      throw new TypeError("nextRunAt must be a valid date");
    await this.pool.query(
      `INSERT INTO octoforge_schedules (schedule_id,event_name,cron_expression,payload,installation_id,repository_id,enabled,next_run_at)
      VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8)
      ON CONFLICT (schedule_id) DO UPDATE SET event_name=EXCLUDED.event_name,cron_expression=EXCLUDED.cron_expression,payload=EXCLUDED.payload,installation_id=EXCLUDED.installation_id,repository_id=EXCLUDED.repository_id,enabled=EXCLUDED.enabled,next_run_at=EXCLUDED.next_run_at,locked_by=NULL,locked_until=NULL,updated_at=NOW()`,
      [
        definition.id,
        definition.eventName,
        definition.cron,
        JSON.stringify(definition.payload ?? {}),
        definition.installationId ?? null,
        definition.repositoryId ?? null,
        definition.enabled !== false,
        nextRunAt.toISOString()
      ]
    );
  }
  async remove(id: string): Promise<boolean> {
    const result = await this.pool.query("DELETE FROM octoforge_schedules WHERE schedule_id=$1", [
      id
    ]);
    return result.rowCount === 1;
  }
  async list() {
    const result = await this.pool.query<{
      schedule_id: string;
      event_name: string;
      cron_expression: string;
      payload: unknown;
      installation_id: string | null;
      repository_id: string | null;
      enabled: boolean;
      next_run_at: Date;
      last_run_at: Date | null;
    }>("SELECT * FROM octoforge_schedules ORDER BY schedule_id");
    return result.rows.map((r) => ({
      id: r.schedule_id,
      eventName: r.event_name,
      cron: r.cron_expression,
      payload: r.payload,
      enabled: r.enabled,
      nextRunAt: new Date(r.next_run_at),
      ...(r.installation_id ? { installationId: Number(r.installation_id) } : {}),
      ...(r.repository_id ? { repositoryId: Number(r.repository_id) } : {}),
      ...(r.last_run_at ? { lastRunAt: new Date(r.last_run_at) } : {})
    }));
  }
  async claimDue(workerId: string, leaseMs: number): Promise<ClaimedSchedule | null> {
    if (
      !workerId ||
      workerId.length > 200 ||
      !Number.isSafeInteger(leaseMs) ||
      leaseMs < 1000 ||
      leaseMs > 2_147_483_647
    )
      throw new TypeError("Invalid worker id or lease duration");
    const result = await this.pool.query<{
      schedule_id: string;
      event_name: string;
      cron_expression: string;
      payload: unknown;
      installation_id: string | null;
      repository_id: string | null;
      next_run_at: Date;
      enabled: boolean;
    }>(
      `WITH candidate AS (
      SELECT schedule_id FROM octoforge_schedules WHERE enabled=TRUE AND next_run_at<=NOW() AND (locked_until IS NULL OR locked_until<=NOW())
      ORDER BY next_run_at,schedule_id FOR UPDATE SKIP LOCKED LIMIT 1
    ) UPDATE octoforge_schedules s SET locked_by=$1,locked_until=NOW()+($2 * INTERVAL '1 millisecond') FROM candidate c
      WHERE s.schedule_id=c.schedule_id RETURNING s.*`,
      [workerId, leaseMs]
    );
    const r = result.rows[0];
    if (!r) return null;
    return {
      scheduledAt: new Date(r.next_run_at),
      definition: {
        id: r.schedule_id,
        eventName: r.event_name,
        cron: r.cron_expression,
        payload: r.payload,
        enabled: r.enabled,
        ...(r.installation_id ? { installationId: Number(r.installation_id) } : {}),
        ...(r.repository_id ? { repositoryId: Number(r.repository_id) } : {})
      }
    };
  }
  async acknowledge(id: string, workerId: string, nextRunAt: Date): Promise<void> {
    const result = await this.pool.query(
      "UPDATE octoforge_schedules SET last_run_at=next_run_at,next_run_at=$3,locked_by=NULL,locked_until=NULL,updated_at=NOW() WHERE schedule_id=$1 AND locked_by=$2 AND locked_until>NOW()",
      [id, workerId, nextRunAt.toISOString()]
    );
    if (result.rowCount !== 1) throw new Error("Schedule lease is not owned or has expired");
  }
  async release(id: string, workerId: string): Promise<void> {
    await this.pool.query(
      "UPDATE octoforge_schedules SET locked_by=NULL,locked_until=NULL WHERE schedule_id=$1 AND locked_by=$2",
      [id, workerId]
    );
  }
  async close(): Promise<void> {
    await this.pool.end();
  }
}
