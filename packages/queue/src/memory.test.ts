import { describe, expect, it } from "vitest";
import { InMemoryQueue } from "./memory.js";
import type { EventEnvelope } from "@octoforge/core";

const envelope: EventEnvelope = {
  id: "delivery-1",
  eventName: "push",
  receivedAt: new Date().toISOString(),
  payload: {}
};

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

it("does not let an expired worker lease acknowledge a delivery", async () => {
  const queue = new InMemoryQueue();
  await queue.enqueue(envelope);
  await queue.claim("worker-a", 5);
  await new Promise((resolve) => setTimeout(resolve, 10));
  await expect(queue.ack("delivery-1", "worker-a")).rejects.toThrow("expired");
  const reclaimed = await queue.claim("worker-b", 30_000);
  expect(reclaimed?.attempts).toBe(2);
});

it("bounds retained records in the in-memory development queue", async () => {
  const queue = new InMemoryQueue({ maxEntries: 1 });
  await queue.enqueue(envelope);
  await expect(queue.enqueue({ ...envelope, id: "delivery-2" })).rejects.toThrow("queue is full");
});

it("retains completed rows for the configured window from completion time", async () => {
  const queue = new InMemoryQueue({ maxEntries: 1, retentionMs: 60_000 });
  await queue.enqueue({ ...envelope, receivedAt: "2000-01-01T00:00:00.000Z" });
  await queue.claim("worker-a", 30_000);
  await queue.ack("delivery-1", "worker-a");
  await expect(queue.enqueue({ ...envelope, id: "delivery-2" })).rejects.toThrow("queue is full");
});

it("rejects invalid delivery IDs and snapshots accepted event envelopes", async () => {
  const queue = new InMemoryQueue();
  await expect(queue.enqueue({ ...envelope, id: "bad\nheader" })).rejects.toThrow("printable");
  const mutable = { ...envelope, payload: { action: "opened" } };
  await queue.enqueue(mutable);
  mutable.payload.action = "deleted";
  const claimed = await queue.claim("worker-a", 30_000);
  expect(claimed?.envelope.payload).toEqual({ action: "opened" });
});

it("dead-letters an expired final attempt instead of executing after a crash", async () => {
  const queue = new InMemoryQueue();
  await queue.enqueue(envelope);
  await queue.claim("worker-a", 5, 1);
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(await queue.claim("worker-b", 30_000, 1)).toBeNull();
  expect(queue.getStatus("delivery-1")).toBe("dead");
});
