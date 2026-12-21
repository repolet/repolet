import { randomUUID } from "node:crypto";
import type { EventEnvelope } from "@octoforge/core";
import { nextCronTime } from "./cron.js";
import type { SchedulerOptions } from "./store.js";

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    }
    signal.addEventListener("abort", done, { once: true });
  });
}

/** Multiple instances can share PostgresScheduleStore; row locks lease each due occurrence to one scheduler. */
export function createScheduler(options: SchedulerOptions) {
  const workerId = options.workerId ?? `scheduler-${randomUUID()}`;
  const poll = options.pollIntervalMs ?? 1000;
  const lease = options.leaseMs ?? 30_000;
  const batch = options.batchSize ?? 10;
  if (
    !Number.isSafeInteger(poll) ||
    poll < 50 ||
    !Number.isSafeInteger(lease) ||
    lease < 1000 ||
    !Number.isSafeInteger(batch) ||
    batch < 1 ||
    batch > 500
  )
    throw new TypeError("Invalid scheduler polling, lease or batch configuration");
  return {
    async run(signal: AbortSignal): Promise<void> {
      while (!signal.aborted) {
        let processed = 0;
        let hadError = false;
        while (processed < batch && !signal.aborted) {
          let claimed;
          try {
            claimed = await options.store.claimDue(workerId, lease);
          } catch (error) {
            hadError = true;
            options.onError?.(error);
            break;
          }
          if (!claimed) break;
          processed++;
          try {
            const at = claimed.scheduledAt;
            const envelope: EventEnvelope = {
              id: `schedule:${claimed.definition.id}:${at.toISOString()}`,
              eventName: claimed.definition.eventName,
              receivedAt: at.toISOString(),
              payload: {
                schedule: {
                  id: claimed.definition.id,
                  scheduledAt: at.toISOString(),
                  cron: claimed.definition.cron
                },
                data: claimed.definition.payload ?? {}
              },
              ...(claimed.definition.installationId !== undefined
                ? { installationId: claimed.definition.installationId }
                : {}),
              ...(claimed.definition.repositoryId !== undefined
                ? { repositoryId: claimed.definition.repositoryId }
                : {})
            };
            await options.queue.enqueue(envelope);
            const next = nextCronTime(claimed.definition.cron, at);
            await options.store.acknowledge(claimed.definition.id, workerId, next);
          } catch (error) {
            hadError = true;
            options.onError?.(error);
            await options.store
              .release(claimed.definition.id, workerId)
              .catch((releaseError) => options.onError?.(releaseError));
            break;
          }
        }
        if (processed === 0 || hadError) await delay(poll, signal);
      }
    }
  };
}
