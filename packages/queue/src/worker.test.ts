import { describe, expect, it } from "vitest";
import { InMemoryQueue } from "./memory.js";
import { createWorker } from "./worker.js";
import type { EventEnvelope } from "@octoforge/core";

const envelope: EventEnvelope = {
  id: "worker-delivery",
  eventName: "issues.opened",
  receivedAt: new Date().toISOString(),
  payload: {}
};

async function waitFor(predicate: () => boolean, timeoutMs = 2_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error("Timed out waiting for worker state");
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

describe("queue worker", () => {
  it("moves permanently failed jobs to the dead-letter state", async () => {
    const queue = new InMemoryQueue();
    await queue.enqueue(envelope);
    const controller = new AbortController();
    const worker = createWorker({
      queue,
      receive: async () => {
        throw new Error("permanent failure");
      },
      pollIntervalMs: 5,
      leaseMs: 100,
      maxAttempts: 1,
      retryJitter: 0
    });
    const running = worker.run(controller.signal);
    await waitFor(() => queue.getStatus(envelope.id) === "dead");
    controller.abort();
    await running;
    expect(queue.getStatus(envelope.id)).toBe("dead");
  });

  it("renews leases while long-running handlers execute", async () => {
    const queue = new InMemoryQueue();
    await queue.enqueue(envelope);
    const controller = new AbortController();
    const worker = createWorker({
      queue,
      receive: async () => {
        await new Promise((resolve) => setTimeout(resolve, 150));
      },
      pollIntervalMs: 5,
      leaseMs: 90,
      maxAttempts: 2
    });
    const running = worker.run(controller.signal);
    await waitFor(() => queue.getStatus(envelope.id) === "completed");
    controller.abort();
    await running;
    expect(queue.getStatus(envelope.id)).toBe("completed");
  });
});

it("redacts GitHub credentials before persisting handler failure text", async () => {
  let capturedError = "";
  let claimed = false;
  const controller = new AbortController();
  const queue = {
    async enqueue() {
      return true;
    },
    async claim() {
      if (claimed) return null;
      claimed = true;
      return { envelope, attempts: 1 };
    },
    async ack() {
      throw new Error("ack should not run");
    },
    async renewLease() {
      return true;
    },
    async retry(_id: string, _worker: string, error: string) {
      capturedError = error;
      controller.abort();
      return "dead" as const;
    },
    async requeueDead() {
      return false;
    }
  };
  await createWorker({
    queue,
    receive: async () => {
      throw new Error("request failed with ghp_123456789012345678901234567890123456");
    },
    leaseMs: 30_000,
    pollIntervalMs: 1,
    retryJitter: 0
  }).run(controller.signal);
  expect(capturedError).toContain("[REDACTED]");
  expect(capturedError).not.toContain("ghp_");
});
