import type { EventEnvelope, Logger } from "@octoforge/core";

export interface QueuedDelivery {
  envelope: EventEnvelope;
  attempts: number;
}

export interface DeliveryQueue {
  /** Returns false when the delivery ID has already been accepted. */
  enqueue(envelope: EventEnvelope): Promise<boolean>;
  /** Atomically claims one available delivery; returns null when the queue is empty. */
  claim(workerId: string, leaseMs: number, maxAttempts?: number): Promise<QueuedDelivery | null>;
  ack(deliveryId: string, workerId: string): Promise<void>;
  renewLease(deliveryId: string, workerId: string, leaseMs: number): Promise<boolean>;
  retry(
    deliveryId: string,
    workerId: string,
    error: string,
    delayMs: number,
    maxAttempts: number
  ): Promise<"retrying" | "dead">;
  requeueDead(deliveryId: string): Promise<boolean>;
  close?(): Promise<void>;
}

export interface WorkerOptions {
  queue: DeliveryQueue;
  receive(envelope: EventEnvelope): Promise<void>;
  concurrency?: number;
  pollIntervalMs?: number;
  leaseMs?: number;
  maxAttempts?: number;
  baseRetryMs?: number;
  maxRetryMs?: number;
  retryJitter?: number;
  logger?: Logger;
}

export interface WorkerHandle {
  run(signal: AbortSignal): Promise<void>;
}
