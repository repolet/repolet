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
}

/** Single-process queue intended for development, examples and tests only. */
export class InMemoryQueue implements DeliveryQueue {
  private readonly rows = new Map<string, MemoryRow>();

  async enqueue(envelope: EventEnvelope): Promise<boolean> {
    const existing = this.rows.get(envelope.id);
    if (existing) {
      if (existing.status !== "dead") return false;
      existing.status = "pending";
      existing.attempts = 0;
      existing.availableAt = Date.now();
      existing.lastError = undefined;
      return true;
    }
    this.rows.set(envelope.id, { envelope, status: "pending", attempts: 0, availableAt: Date.now() });
    return true;
  }

  async claim(workerId: string, leaseMs: number): Promise<QueuedDelivery | null> {
    const now = Date.now();
    const candidate = [...this.rows.values()]
      .filter((row) => (row.status === "pending" && row.availableAt <= now) || (row.status === "processing" && (row.lockedUntil ?? 0) <= now))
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
    if (!row || row.status !== "processing" || row.lockedBy !== workerId) {
      throw new Error(`Cannot acknowledge delivery ${deliveryId}: worker lease is not owned`);
    }
    row.status = "completed";
    row.lockedBy = undefined;
    row.lockedUntil = undefined;
  }

  async renewLease(deliveryId: string, workerId: string, leaseMs: number): Promise<boolean> {
    const row = this.rows.get(deliveryId);
    if (!row || row.status !== "processing" || row.lockedBy !== workerId) return false;
    row.lockedUntil = Date.now() + leaseMs;
    return true;
  }

  async retry(deliveryId: string, workerId: string, error: string, delayMs: number, maxAttempts: number): Promise<"retrying" | "dead"> {
    const row = this.rows.get(deliveryId);
    if (!row || row.status !== "processing" || row.lockedBy !== workerId) {
      throw new Error(`Cannot retry delivery ${deliveryId}: worker lease is not owned`);
    }
    row.lastError = error.slice(0, 4_000);
    row.lockedBy = undefined;
    row.lockedUntil = undefined;
    if (row.attempts >= maxAttempts) {
      row.status = "dead";
      return "dead";
    }
    row.status = "pending";
    row.availableAt = Date.now() + Math.max(0, delayMs);
    return "retrying";
  }

  async requeueDead(deliveryId: string): Promise<boolean> {
    const row = this.rows.get(deliveryId);
    if (!row || row.status !== "dead") return false;
    row.status = "pending";
    row.attempts = 0;
    row.availableAt = Date.now();
    row.lastError = undefined;
    return true;
  }

  get size(): number { return this.rows.size; }

  getStatus(deliveryId: string): string | undefined { return this.rows.get(deliveryId)?.status; }
}
