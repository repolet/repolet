import type { EventEnvelope } from "@octoforge/core";
import type { DeliveryQueue, QueuedDelivery } from "./types.js";

interface MemoryRow {
  envelope: EventEnvelope;
  status: "pending" | "processing" | "completed" | "dead";
  attempts: number;
  availableAt: number;
  lockedBy?: string;
  lockedUntil?: number;
  lastError?: string;
  terminalAt?: number;
}

export interface InMemoryQueueOptions {
  /** Maximum retained delivery records; protects development processes from unbounded growth. */
  maxEntries?: number;
  /** Completed/dead record retention window in milliseconds. */
  retentionMs?: number;
}

/** Single-process queue intended for development, examples and tests only. */
export class InMemoryQueue implements DeliveryQueue {
  private readonly rows = new Map<string, MemoryRow>();
  private readonly maxEntries: number;
  private readonly retentionMs: number;

  constructor(options: InMemoryQueueOptions = {}) {
    this.maxEntries = options.maxEntries ?? 10_000;
    this.retentionMs = options.retentionMs ?? 60 * 60 * 1_000;
    if (!Number.isSafeInteger(this.maxEntries) || this.maxEntries <= 0)
      throw new TypeError("maxEntries must be a positive integer");
    if (!Number.isSafeInteger(this.retentionMs) || this.retentionMs <= 0)
      throw new TypeError("retentionMs must be a positive integer");
  }

  async enqueue(envelope: EventEnvelope): Promise<boolean> {
    const stableEnvelope = cloneEnvelope(envelope);
    const existing = this.rows.get(envelope.id);
    if (existing) {
      if (existing.status !== "dead") return false;
      existing.status = "pending";
      existing.attempts = 0;
      existing.availableAt = Date.now();
      delete existing.lastError;
      delete existing.terminalAt;
      return true;
    }
    this.prune();
    if (this.rows.size >= this.maxEntries)
      throw new Error("In-memory queue is full; use a durable queue for production");
    this.rows.set(stableEnvelope.id, {
      envelope: stableEnvelope,
      status: "pending",
      attempts: 0,
      availableAt: Date.now()
    });
    return true;
  }

  async claim(workerId: string, leaseMs: number, maxAttempts = 8): Promise<QueuedDelivery | null> {
    if (!workerId || workerId.length > 200)
      throw new TypeError("workerId must contain 1-200 characters");
    if (!Number.isSafeInteger(leaseMs) || leaseMs <= 0 || leaseMs > 2_147_483_647)
      throw new TypeError("leaseMs must be a positive integer");
    if (!Number.isSafeInteger(maxAttempts) || maxAttempts <= 0 || maxAttempts > 2_147_483_647)
      throw new TypeError("maxAttempts must be a positive integer");
    const now = Date.now();
    const eligible = [...this.rows.values()].filter(
      (row) =>
        (row.status === "pending" && row.availableAt <= now) ||
        (row.status === "processing" && (row.lockedUntil ?? 0) <= now)
    );
    for (const row of eligible) {
      if (row.attempts >= maxAttempts) {
        row.status = "dead";
        row.terminalAt = now;
        row.lastError ??= "Processing lease expired after the maximum attempt count";
        delete row.lockedBy;
        delete row.lockedUntil;
      }
    }
    const candidate = eligible
      .filter((row) => row.status !== "dead")
      .sort((a, b) => Date.parse(a.envelope.receivedAt) - Date.parse(b.envelope.receivedAt))[0];
    if (!candidate) return null;
    candidate.status = "processing";
    candidate.attempts += 1;
    candidate.lockedBy = workerId;
    candidate.lockedUntil = now + leaseMs;
    return { envelope: candidate.envelope, attempts: candidate.attempts };
  }

  async ack(deliveryId: string, workerId: string): Promise<void> {
    const row = this.rows.get(deliveryId);
    if (
      !row ||
      row.status !== "processing" ||
      row.lockedBy !== workerId ||
      (row.lockedUntil ?? 0) <= Date.now()
    ) {
      throw new Error(
        `Cannot acknowledge delivery ${deliveryId}: worker lease is not owned or has expired`
      );
    }
    row.status = "completed";
    row.terminalAt = Date.now();
    delete row.lockedBy;
    delete row.lockedUntil;
  }

  async renewLease(deliveryId: string, workerId: string, leaseMs: number): Promise<boolean> {
    const row = this.rows.get(deliveryId);
    if (
      !row ||
      row.status !== "processing" ||
      row.lockedBy !== workerId ||
      (row.lockedUntil ?? 0) <= Date.now()
    )
      return false;
    if (!Number.isSafeInteger(leaseMs) || leaseMs <= 0 || leaseMs > 2_147_483_647)
      throw new TypeError("leaseMs must be a positive integer");
    row.lockedUntil = Date.now() + leaseMs;
    return true;
  }

  async retry(
    deliveryId: string,
    workerId: string,
    error: string,
    delayMs: number,
    maxAttempts: number
  ): Promise<"retrying" | "dead"> {
    const row = this.rows.get(deliveryId);
    if (
      !row ||
      row.status !== "processing" ||
      row.lockedBy !== workerId ||
      (row.lockedUntil ?? 0) <= Date.now()
    ) {
      throw new Error(
        `Cannot retry delivery ${deliveryId}: worker lease is not owned or has expired`
      );
    }
    if (!Number.isSafeInteger(delayMs) || delayMs < 0 || delayMs > 2_147_483_647)
      throw new TypeError("delayMs must be a non-negative integer");
    if (!Number.isSafeInteger(maxAttempts) || maxAttempts <= 0)
      throw new TypeError("maxAttempts must be a positive integer");
    if (typeof error !== "string") throw new TypeError("error must be a string");
    row.lastError = error.slice(0, 4_000);
    delete row.lockedBy;
    delete row.lockedUntil;
    if (row.attempts >= maxAttempts) {
      row.status = "dead";
      row.terminalAt = Date.now();
      return "dead";
    }
    row.status = "pending";
    delete row.terminalAt;
    row.availableAt = Date.now() + delayMs;
    return "retrying";
  }

  async requeueDead(deliveryId: string): Promise<boolean> {
    const row = this.rows.get(deliveryId);
    if (!row || row.status !== "dead") return false;
    row.status = "pending";
    delete row.terminalAt;
    row.attempts = 0;
    row.availableAt = Date.now();
    delete row.lastError;
    return true;
  }

  async listDeliveries(options: {
    status?: "pending" | "processing" | "completed" | "dead";
    limit: number;
  }) {
    if (!Number.isSafeInteger(options.limit) || options.limit < 1 || options.limit > 200)
      throw new TypeError("limit must be between 1 and 200");
    return [...this.rows.entries()]
      .filter(([, row]) => !options.status || row.status === options.status)
      .sort((a, b) => Date.parse(b[1].envelope.receivedAt) - Date.parse(a[1].envelope.receivedAt))
      .slice(0, options.limit)
      .map(([deliveryId, row]) => ({
        deliveryId,
        eventName: row.envelope.eventName,
        status: row.status,
        attempts: row.attempts,
        receivedAt: row.envelope.receivedAt,
        processedAt: row.terminalAt ? new Date(row.terminalAt).toISOString() : null,
        lastError: row.lastError ?? null
      }));
  }

  async getDelivery(deliveryId: string) {
    const row = this.rows.get(deliveryId);
    return row
      ? {
          deliveryId,
          eventName: row.envelope.eventName,
          status: row.status,
          attempts: row.attempts,
          receivedAt: row.envelope.receivedAt,
          processedAt: row.terminalAt ? new Date(row.terminalAt).toISOString() : null,
          lastError: row.lastError ?? null
        }
      : null;
  }

  get size(): number {
    return this.rows.size;
  }
  getStatus(deliveryId: string): string | undefined {
    return this.rows.get(deliveryId)?.status;
  }

  private prune(): void {
    const cutoff = Date.now() - this.retentionMs;
    for (const [id, row] of this.rows) {
      if ((row.status === "completed" || row.status === "dead") && (row.terminalAt ?? 0) < cutoff) {
        this.rows.delete(id);
      }
    }
  }
}

function cloneEnvelope(envelope: EventEnvelope): EventEnvelope {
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
  let serialized: string | undefined;
  try {
    serialized = JSON.stringify(envelope);
  } catch (error) {
    throw new TypeError("envelope must be JSON serializable", { cause: error });
  }
  if (!serialized) throw new TypeError("envelope must be JSON serializable");
  return JSON.parse(serialized) as EventEnvelope;
}
