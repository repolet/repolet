import { describe, expect, it } from "vitest";
import { InMemoryQueue } from "./memory.js";
import type { EventEnvelope } from "@octoforge/core";

const envelope: EventEnvelope = { id: "delivery-1", eventName: "push", receivedAt: new Date().toISOString(), payload: {} };

describe("InMemoryQueue", () => {
  it("deduplicates delivery IDs", async () => {
    const queue = new InMemoryQueue();
    expect(await queue.enqueue(envelope)).toBe(true);
    expect(await queue.enqueue(envelope)).toBe(false);
  });
  it("claims, acknowledges and prevents a second claim", async () => {
    const queue = new InMemoryQueue();
    await queue.enqueue(envelope);
    const job = await queue.claim("worker-a", 30_000);
    expect(job?.envelope.id).toBe("delivery-1");
    expect(await queue.renewLease("delivery-1", "worker-a", 30_000)).toBe(true);
    expect(await queue.renewLease("delivery-1", "other-worker", 30_000)).toBe(false);
    await queue.ack("delivery-1", "worker-a");
    expect(await queue.claim("worker-b", 30_000)).toBeNull();
    expect(queue.getStatus("delivery-1")).toBe("completed");
  });
  it("moves a delivery to the dead-letter state at the retry limit", async () => {
    const queue = new InMemoryQueue();
    await queue.enqueue(envelope);
    await queue.claim("worker-a", 30_000);
    expect(await queue.retry("delivery-1", "worker-a", "failure", 0, 1)).toBe("dead");
    expect(await queue.enqueue(envelope)).toBe(true);
    expect(queue.getStatus("delivery-1")).toBe("pending");
  });
});
