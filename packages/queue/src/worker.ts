import { randomUUID } from "node:crypto";
import { noopLogger } from "@octoforge/core";
import type { WorkerHandle, WorkerOptions } from "./types.js";

function wait(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms);
    function done(): void {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    }
    signal.addEventListener("abort", done, { once: true });
  });
}

export function createWorker(options: WorkerOptions): WorkerHandle {
  const concurrency = options.concurrency ?? 1;
  const pollIntervalMs = options.pollIntervalMs ?? 500;
  const leaseMs = options.leaseMs ?? 30_000;
  const maxAttempts = options.maxAttempts ?? 8;
  const baseRetryMs = options.baseRetryMs ?? 1_000;
  const maxRetryMs = options.maxRetryMs ?? 300_000;
  const retryJitter = options.retryJitter ?? 0.2;
  const logger = options.logger ?? noopLogger;
  for (const [name, value] of Object.entries({ concurrency, pollIntervalMs, leaseMs, maxAttempts, baseRetryMs, maxRetryMs })) {
    if (!Number.isSafeInteger(value) || value <= 0) throw new TypeError(`${name} must be a positive integer`);
  }
  if (!Number.isFinite(retryJitter) || retryJitter < 0 || retryJitter > 1) throw new TypeError("retryJitter must be between 0 and 1");

  return {
    async run(signal: AbortSignal): Promise<void> {
      const loops = Array.from({ length: concurrency }, (_, index) => runLoop(`octoforge-${index}-${randomUUID()}`, signal));
      await Promise.all(loops);
    }
  };

  async function runLoop(workerId: string, signal: AbortSignal): Promise<void> {
    while (!signal.aborted) {
      let job;
      try {
        job = await options.queue.claim(workerId, leaseMs);
      } catch (error) {
        logger.error("Queue claim failed", { workerId, error: error instanceof Error ? error.message : String(error) });
        await wait(pollIntervalMs, signal);
        continue;
      }
      if (!job) {
        await wait(pollIntervalMs, signal);
        continue;
      }
      let leaseLost = false;
      let heartbeatTask: Promise<void> | undefined;
      const heartbeat = setInterval(() => {
        if (heartbeatTask) return;
        heartbeatTask = options.queue.renewLease(job.envelope.id, workerId, leaseMs)
          .then((renewed) => {
            if (!renewed) {
              leaseLost = true;
              logger.warn("Webhook delivery lease was lost", { deliveryId: job.envelope.id, workerId });
            }
          })
          .catch((error: unknown) => {
            logger.warn("Webhook delivery lease renewal failed", {
              deliveryId: job.envelope.id,
              error: error instanceof Error ? error.message : String(error)
            });
          })
          .finally(() => { heartbeatTask = undefined; });
      }, Math.max(1, Math.floor(leaseMs / 3)));

      try {
        await options.receive(job.envelope);
        clearInterval(heartbeat);
        if (heartbeatTask) await heartbeatTask;
        if (leaseLost) throw new Error(`Lost processing lease for delivery ${job.envelope.id}`);
        await options.queue.ack(job.envelope.id, workerId);
        logger.info("Webhook delivery processed", { deliveryId: job.envelope.id, event: job.envelope.eventName, attempts: job.attempts });
      } catch (error) {
        clearInterval(heartbeat);
        if (heartbeatTask) await heartbeatTask;
        const message = error instanceof Error ? error.message : String(error);
        const unjitteredDelay = Math.min(maxRetryMs, baseRetryMs * (2 ** Math.min(job.attempts - 1, 20)));
        const jitterFactor = 1 + ((Math.random() * 2) - 1) * retryJitter;
        const delay = Math.min(maxRetryMs, Math.max(0, Math.round(unjitteredDelay * jitterFactor)));
        try {
          const outcome = await options.queue.retry(job.envelope.id, workerId, message, delay, maxAttempts);
          logger[outcome === "dead" ? "error" : "warn"]("Webhook delivery failed", {
            deliveryId: job.envelope.id, event: job.envelope.eventName, attempts: job.attempts,
            outcome, retryInMs: outcome === "retrying" ? delay : undefined, error: message
          });
        } catch (queueError) {
          logger.error("Failed to record webhook processing failure", {
            deliveryId: job.envelope.id,
            error: queueError instanceof Error ? queueError.message : String(queueError)
          });
        }
      }
    }
  }
}
