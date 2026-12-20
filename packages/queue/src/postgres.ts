import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Pool, type PoolConfig } from "pg";
import type { EventEnvelope } from "@octoforge/core";
import type { DeliveryQueue, QueuedDelivery } from "./types.js";

const migrationUrl = new URL("../sql/001_create_deliveries.sql", import.meta.url);

/** PostgreSQL-backed durable queue. Run migrate() before accepting production webhooks. */
export class PostgresQueue implements DeliveryQueue {
  public readonly pool: Pool;

  constructor(config: PoolConfig | string) {
    this.pool = new Pool(typeof config === "string" ? { connectionString: config } : config);
  }

  async migrate(): Promise<void> {
    const sql = await readFile(fileURLToPath(migrationUrl), "utf8");
    await this.pool.query(sql);
  }

  async enqueue(envelope: EventEnvelope): Promise<boolean> {
    const result = await this.pool.query(
      `INSERT INTO octoforge_deliveries
       (delivery_id, event_name, installation_id, repository_id, envelope, received_at)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6::timestamptz)
       ON CONFLICT (delivery_id) DO UPDATE
       SET status = 'pending', attempts = 0, available_at = NOW(), locked_by = NULL,
           locked_until = NULL, last_error = NULL, processed_at = NULL
       WHERE octoforge_deliveries.status = 'dead'`,
      [envelope.id, envelope.eventName, envelope.installationId ?? null, envelope.repositoryId ?? null, JSON.stringify(envelope), envelope.receivedAt]
    );
    return result.rowCount === 1;
  }

  async claim(workerId: string, leaseMs: number): Promise<QueuedDelivery | null> {
    const result = await this.pool.query<{ envelope: EventEnvelope; attempts: number }>(
      `WITH candidate AS (
         SELECT delivery_id
         FROM octoforge_deliveries
         WHERE (status = 'pending' AND available_at <= NOW())
            OR (status = 'processing' AND locked_until <= NOW())
         ORDER BY received_at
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
    const result = await this.pool.query(
      `UPDATE octoforge_deliveries
       SET status = 'completed', processed_at = NOW(), locked_by = NULL, locked_until = NULL, last_error = NULL
       WHERE delivery_id = $1 AND status = 'processing' AND locked_by = $2`,
      [deliveryId, workerId]
    );
    if (result.rowCount !== 1) throw new Error(`Cannot acknowledge delivery ${deliveryId}: worker lease is not owned`);
  }

  async renewLease(deliveryId: string, workerId: string, leaseMs: number): Promise<boolean> {
    const result = await this.pool.query(
      `UPDATE octoforge_deliveries
       SET locked_until = NOW() + ($3 * INTERVAL '1 millisecond')
       WHERE delivery_id = $1 AND status = 'processing' AND locked_by = $2`,
      [deliveryId, workerId, leaseMs]
    );
    return result.rowCount === 1;
  }

  async retry(deliveryId: string, workerId: string, error: string, delayMs: number, maxAttempts: number): Promise<"retrying" | "dead"> {
    const result = await this.pool.query<{ status: "pending" | "dead" }>(
      `UPDATE octoforge_deliveries
       SET status = CASE WHEN attempts >= $5 THEN 'dead' ELSE 'pending' END,
           available_at = NOW() + ($4 * INTERVAL '1 millisecond'),
           locked_by = NULL, locked_until = NULL, last_error = $3
       WHERE delivery_id = $1 AND status = 'processing' AND locked_by = $2
       RETURNING status`,
      [deliveryId, workerId, error.slice(0, 4_000), Math.max(0, delayMs), maxAttempts]
    );
    const row = result.rows[0];
    if (!row) throw new Error(`Cannot retry delivery ${deliveryId}: worker lease is not owned`);
    return row.status === "dead" ? "dead" : "retrying";
  }

  async requeueDead(deliveryId: string): Promise<boolean> {
    const result = await this.pool.query(
      `UPDATE octoforge_deliveries
       SET status = 'pending', attempts = 0, available_at = NOW(), locked_by = NULL,
           locked_until = NULL, last_error = NULL, processed_at = NULL
       WHERE delivery_id = $1 AND status = 'dead'`,
      [deliveryId]
    );
    return result.rowCount === 1;
  }

  async close(): Promise<void> { await this.pool.end(); }
}

export function createPostgresQueue(connectionString: string): PostgresQueue {
  return new PostgresQueue(connectionString);
}
