import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Pool, type PoolConfig } from "pg";
import type { EventEnvelope } from "@octoforge/core";
import type { DeliveryQueue, QueuedDelivery } from "./types.js";

const migrationFiles = [
  "001_create_deliveries.sql",
  "002_delivery_integrity.sql",
  "003_dead_letter_retention.sql"
] as const;

export interface PostgresQueueOptions {
  /** Receives idle-client errors emitted by pg.Pool. Keep this callback non-blocking. */
  onPoolError?: (error: Error) => void;
}

/** PostgreSQL-backed durable queue. Run migrate() before accepting production webhooks. */
export class PostgresQueue implements DeliveryQueue {
  public readonly pool: Pool;

  constructor(config: PoolConfig | string, options: PostgresQueueOptions = {}) {
    this.pool = new Pool(
      typeof config === "string"
        ? {
            connectionString: config,
            max: 10,
            connectionTimeoutMillis: 5_000,
            idleTimeoutMillis: 30_000
          }
        : { max: 10, connectionTimeoutMillis: 5_000, idleTimeoutMillis: 30_000, ...config }
    );
    this.pool.on("error", (error) => {
      if (options.onPoolError) {
        try {
          options.onPoolError(error);
        } catch {
          process.emitWarning("PostgreSQL pool error handler threw", {
            code: "OCTOFORGE_PG_ERROR_HANDLER"
          });
        }
      } else {
        process.emitWarning(`PostgreSQL idle client error: ${error.name}`, {
          code: "OCTOFORGE_PG_IDLE_CLIENT_ERROR"
        });
      }
    });
  }

  async migrate(): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext('octoforge_schema_migrations'))");
      await client.query(`CREATE TABLE IF NOT EXISTS octoforge_schema_migrations (
        migration_name TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);
      for (const migrationName of migrationFiles) {
        const existing = await client.query(
          "SELECT 1 FROM octoforge_schema_migrations WHERE migration_name = $1",
          [migrationName]
        );
        if (existing.rowCount) continue;
        const migrationUrl = new URL(`../sql/${migrationName}`, import.meta.url);
        const sql = await readFile(fileURLToPath(migrationUrl), "utf8");
        await client.query(sql);
        await client.query("INSERT INTO octoforge_schema_migrations (migration_name) VALUES ($1)", [
          migrationName
        ]);
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async enqueue(envelope: EventEnvelope): Promise<boolean> {
    validateEnvelope(envelope);
    const result = await this.pool.query(
      `INSERT INTO octoforge_deliveries
       (delivery_id, event_name, installation_id, repository_id, envelope, received_at)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6::timestamptz)
       ON CONFLICT (delivery_id) DO UPDATE
       SET status = 'pending', attempts = 0, available_at = NOW(), locked_by = NULL,
           locked_until = NULL, last_error = NULL, processed_at = NULL
       WHERE octoforge_deliveries.status = 'dead'`,
      [
        envelope.id,
        envelope.eventName,
        envelope.installationId ?? null,
        envelope.repositoryId ?? null,
        JSON.stringify(envelope),
        envelope.receivedAt
      ]
    );
    return result.rowCount === 1;
  }

  async claim(workerId: string, leaseMs: number, maxAttempts = 8): Promise<QueuedDelivery | null> {
    if (!workerId || workerId.length > 200)
      throw new TypeError("workerId must contain 1-200 characters");
    if (!Number.isSafeInteger(leaseMs) || leaseMs <= 0 || leaseMs > 2_147_483_647)
      throw new TypeError("leaseMs must be a positive integer");
    if (!Number.isSafeInteger(maxAttempts) || maxAttempts <= 0 || maxAttempts > 2_147_483_647)
      throw new TypeError("maxAttempts must be a positive integer");
    await this.pool.query(
      `UPDATE octoforge_deliveries
       SET status = 'dead', processed_at = NOW(), locked_by = NULL, locked_until = NULL,
           last_error = COALESCE(last_error, 'Processing lease expired after the maximum attempt count')
       WHERE attempts >= $1
         AND ((status = 'pending' AND available_at <= NOW())
           OR (status = 'processing' AND locked_until <= NOW()))`,
      [maxAttempts]
    );
    const result = await this.pool.query<{ envelope: EventEnvelope; attempts: number }>(
      `WITH candidate AS (
         SELECT delivery_id
         FROM octoforge_deliveries
         WHERE (status = 'pending' AND available_at <= NOW())
            OR (status = 'processing' AND locked_until <= NOW())
         ORDER BY received_at, delivery_id
         FOR UPDATE SKIP LOCKED
         LIMIT 1
       )
       UPDATE octoforge_deliveries AS d
       SET status = 'processing', attempts = d.attempts + 1,
           locked_by = $1, locked_until = NOW() + ($2 * INTERVAL '1 millisecond')
       FROM candidate
       WHERE d.delivery_id = candidate.delivery_id
       RETURNING d.envelope, d.attempts`,
      [workerId, leaseMs]
    );
    const row = result.rows[0];
    return row ? { envelope: row.envelope, attempts: Number(row.attempts) } : null;
  }

  async ack(deliveryId: string, workerId: string): Promise<void> {
    if (!deliveryId || !workerId) throw new TypeError("deliveryId and workerId are required");
    const result = await this.pool.query(
      `UPDATE octoforge_deliveries
       SET status = 'completed', processed_at = NOW(), locked_by = NULL, locked_until = NULL, last_error = NULL
       WHERE delivery_id = $1 AND status = 'processing' AND locked_by = $2 AND locked_until > NOW()`,
      [deliveryId, workerId]
    );
    if (result.rowCount !== 1)
      throw new Error(
        `Cannot acknowledge delivery ${deliveryId}: worker lease is not owned or has expired`
      );
  }

  async renewLease(deliveryId: string, workerId: string, leaseMs: number): Promise<boolean> {
    if (!Number.isSafeInteger(leaseMs) || leaseMs <= 0 || leaseMs > 2_147_483_647)
      throw new TypeError("leaseMs must be a positive integer");
    if (!deliveryId || !workerId) throw new TypeError("deliveryId and workerId are required");
    const result = await this.pool.query(
      `UPDATE octoforge_deliveries
       SET locked_until = NOW() + ($3 * INTERVAL '1 millisecond')
       WHERE delivery_id = $1 AND status = 'processing' AND locked_by = $2 AND locked_until > NOW()`,
      [deliveryId, workerId, leaseMs]
    );
    return result.rowCount === 1;
  }

  async retry(
    deliveryId: string,
    workerId: string,
    error: string,
    delayMs: number,
    maxAttempts: number
  ): Promise<"retrying" | "dead"> {
    if (!deliveryId || !workerId) throw new TypeError("deliveryId and workerId are required");
    if (typeof error !== "string") throw new TypeError("error must be a string");
    if (!Number.isSafeInteger(delayMs) || delayMs < 0 || delayMs > 2_147_483_647)
      throw new TypeError("delayMs must be a non-negative integer");
    if (!Number.isSafeInteger(maxAttempts) || maxAttempts <= 0)
      throw new TypeError("maxAttempts must be a positive integer");
    const result = await this.pool.query<{ status: "pending" | "dead" }>(
      `UPDATE octoforge_deliveries
       SET status = CASE WHEN attempts >= $5 THEN 'dead' ELSE 'pending' END,
           processed_at = CASE WHEN attempts >= $5 THEN NOW() ELSE NULL END,
           available_at = CASE WHEN attempts >= $5 THEN NOW() ELSE NOW() + ($4 * INTERVAL '1 millisecond') END,
           locked_by = NULL, locked_until = NULL, last_error = $3
       WHERE delivery_id = $1 AND status = 'processing' AND locked_by = $2 AND locked_until > NOW()
       RETURNING status`,
      [deliveryId, workerId, error.slice(0, 4_000), Math.max(0, delayMs), maxAttempts]
    );
    const row = result.rows[0];
    if (!row)
      throw new Error(
        `Cannot retry delivery ${deliveryId}: worker lease is not owned or has expired`
      );
    return row.status === "dead" ? "dead" : "retrying";
  }

  async requeueDead(deliveryId: string): Promise<boolean> {
    if (!deliveryId) throw new TypeError("deliveryId is required");
    const result = await this.pool.query(
      `UPDATE octoforge_deliveries
       SET status = 'pending', attempts = 0, available_at = NOW(), locked_by = NULL,
           locked_until = NULL, last_error = NULL, processed_at = NULL
       WHERE delivery_id = $1 AND status = 'dead'`,
      [deliveryId]
    );
    return result.rowCount === 1;
  }

  async listDeliveries(options: {
    status?: "pending" | "processing" | "completed" | "dead";
    limit: number;
  }): Promise<
    Array<{
      deliveryId: string;
      eventName: string;
      status: "pending" | "processing" | "completed" | "dead";
      attempts: number;
      receivedAt: string;
      processedAt?: string | null;
      lastError?: string | null;
    }>
  > {
    if (!Number.isSafeInteger(options.limit) || options.limit < 1 || options.limit > 200)
      throw new TypeError("limit must be between 1 and 200");
    const result = await this.pool.query<{
      delivery_id: string;
      event_name: string;
      status: "pending" | "processing" | "completed" | "dead";
      attempts: number;
      received_at: Date;
      processed_at: Date | null;
      last_error: string | null;
    }>(
      `SELECT delivery_id,event_name,status,attempts,received_at,processed_at,last_error FROM octoforge_deliveries
       WHERE ($1::text IS NULL OR status=$1) ORDER BY received_at DESC,delivery_id DESC LIMIT $2`,
      [options.status ?? null, options.limit]
    );
    return result.rows.map((row) => ({
      deliveryId: row.delivery_id,
      eventName: row.event_name,
      status: row.status,
      attempts: Number(row.attempts),
      receivedAt: new Date(row.received_at).toISOString(),
      processedAt: row.processed_at ? new Date(row.processed_at).toISOString() : null,
      lastError: row.last_error
    }));
  }

  async getDelivery(deliveryId: string): Promise<{
    deliveryId: string;
    eventName: string;
    status: "pending" | "processing" | "completed" | "dead";
    attempts: number;
    receivedAt: string;
    processedAt?: string | null;
    lastError?: string | null;
  } | null> {
    const result = await this.pool.query<{
      delivery_id: string;
      event_name: string;
      status: "pending" | "processing" | "completed" | "dead";
      attempts: number;
      received_at: Date;
      processed_at: Date | null;
      last_error: string | null;
    }>(
      `SELECT delivery_id,event_name,status,attempts,received_at,processed_at,last_error FROM octoforge_deliveries WHERE delivery_id=$1`,
      [deliveryId]
    );
    const row = result.rows[0];
    return row
      ? {
          deliveryId: row.delivery_id,
          eventName: row.event_name,
          status: row.status,
          attempts: Number(row.attempts),
          receivedAt: new Date(row.received_at).toISOString(),
          processedAt: row.processed_at ? new Date(row.processed_at).toISOString() : null,
          lastError: row.last_error
        }
      : null;
  }

  async getStats(): Promise<Record<"pending" | "processing" | "completed" | "dead", number>> {
    const result = await this.pool.query<{
      status: "pending" | "processing" | "completed" | "dead";
      count: string;
    }>(`SELECT status, COUNT(*)::text AS count FROM octoforge_deliveries GROUP BY status`);
    const stats = { pending: 0, processing: 0, completed: 0, dead: 0 };
    for (const row of result.rows) stats[row.status] = Number(row.count);
    return stats;
  }

  /** Deletes old completed/dead rows in bounded batches; never removes active or pending work. */
  async pruneTerminalDeliveries(options: {
    completedBefore: Date;
    deadBefore?: Date;
    limit?: number;
  }): Promise<number> {
    if (
      !(options.completedBefore instanceof Date) ||
      !Number.isFinite(options.completedBefore.getTime())
    ) {
      throw new TypeError("completedBefore must be a valid Date");
    }
    const deadBefore = options.deadBefore ?? options.completedBefore;
    if (!(deadBefore instanceof Date) || !Number.isFinite(deadBefore.getTime()))
      throw new TypeError("deadBefore must be a valid Date");
    const limit = options.limit ?? 1_000;
    if (!Number.isSafeInteger(limit) || limit <= 0 || limit > 10_000)
      throw new TypeError("limit must be an integer between 1 and 10000");
    const result = await this.pool.query(
      `WITH candidates AS (
         SELECT delivery_id FROM octoforge_deliveries
         WHERE (status = 'completed' AND processed_at < $1)
            OR (status = 'dead' AND processed_at < $2)
         ORDER BY received_at
         FOR UPDATE SKIP LOCKED
         LIMIT $3
       )
       DELETE FROM octoforge_deliveries AS d
       USING candidates
       WHERE d.delivery_id = candidates.delivery_id`,
      [options.completedBefore.toISOString(), deadBefore.toISOString(), limit]
    );
    return result.rowCount ?? 0;
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export function createPostgresQueue(
  config: PoolConfig | string,
  options: PostgresQueueOptions = {}
): PostgresQueue {
  return new PostgresQueue(config, options);
}

function validateEnvelope(envelope: EventEnvelope): void {
  if (!envelope || typeof envelope !== "object") throw new TypeError("envelope must be an object");
  if (
    typeof envelope.id !== "string" ||
    envelope.id.length < 1 ||
    envelope.id.length > 200 ||
    /[\u0000-\u001f\u007f]/.test(envelope.id)
  ) {
    throw new TypeError("delivery ID must contain 1-200 printable characters");
  }
  if (
    typeof envelope.eventName !== "string" ||
    !/^[a-z][a-z0-9_]*(?:\.[a-z0-9_]+)?$/.test(envelope.eventName)
  ) {
    throw new TypeError("eventName is invalid");
  }
  if (
    typeof envelope.receivedAt !== "string" ||
    !Number.isFinite(Date.parse(envelope.receivedAt))
  ) {
    throw new TypeError("receivedAt must be a valid timestamp");
  }
  for (const [name, value] of [
    ["installationId", envelope.installationId],
    ["repositoryId", envelope.repositoryId]
  ] as const) {
    if (value !== undefined && (!Number.isSafeInteger(value) || value <= 0))
      throw new TypeError(`${name} must be a positive safe integer`);
  }
  try {
    JSON.stringify(envelope);
  } catch (error) {
    throw new TypeError("envelope must be JSON serializable", { cause: error });
  }
}
