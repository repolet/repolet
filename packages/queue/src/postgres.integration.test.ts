import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPostgresQueue, type PostgresQueue } from "./postgres.js";
import type { EventEnvelope } from "@octoforge/core";

const connectionString = process.env["OCTOFORGE_TEST_DATABASE_URL"];
if (connectionString) {
  let databaseName = "";
  try {
    databaseName = decodeURIComponent(new URL(connectionString).pathname.slice(1));
  } catch {
    throw new Error("OCTOFORGE_TEST_DATABASE_URL must be a valid PostgreSQL URL");
  }
  if (!/(^|[_-])test($|[_-])/i.test(databaseName)) {
    throw new Error(
      "OCTOFORGE_TEST_DATABASE_URL must target a disposable database whose name contains 'test'"
    );
  }
}
const integration = describe.skipIf(!connectionString);

integration("PostgresQueue integration (disposable database required)", () => {
  let queue: PostgresQueue | undefined;
  const db = (): PostgresQueue => {
    if (!queue) throw new Error("PostgreSQL integration database was not initialized");
    return queue;
  };

  const makeEnvelope = (id: string): EventEnvelope => ({
    id,
    eventName: "issues.opened",
    installationId: 123,
    repositoryId: 456,
    receivedAt: new Date().toISOString(),
    payload: { action: "opened" }
  });

  beforeAll(async () => {
    queue = createPostgresQueue(connectionString!);
    await queue.pool.query("DROP TABLE IF EXISTS octoforge_deliveries CASCADE");
    await queue.pool.query("DROP TABLE IF EXISTS octoforge_schema_migrations CASCADE");
    await queue.migrate();
  });

  beforeEach(async () => {
    await db().pool.query("TRUNCATE TABLE octoforge_deliveries");
  });

  afterAll(async () => {
    if (!queue) return;
    await queue.pool.query("DROP TABLE IF EXISTS octoforge_deliveries CASCADE");
    await queue.pool.query("DROP TABLE IF EXISTS octoforge_schema_migrations CASCADE");
    await queue.close();
  });

  it("durably accepts a delivery ID once and acknowledges a claimed delivery", async () => {
    const envelope = makeEnvelope("integration-accepted");
    expect(await db().enqueue(envelope)).toBe(true);
    expect(await db().enqueue(envelope)).toBe(false);
    const job = await db().claim("integration-worker", 30_000);
    expect(job?.envelope.id).toBe(envelope.id);
    expect(job?.attempts).toBe(1);
    await db().ack(envelope.id, "integration-worker");
    expect(await db().claim("integration-worker-2", 30_000)).toBeNull();
    expect(await db().getStats()).toMatchObject({
      completed: 1,
      pending: 0,
      processing: 0,
      dead: 0
    });
  });

  it("rejects expired leases and allows another worker to reclaim", async () => {
    const envelope = makeEnvelope("integration-lease");
    await db().enqueue(envelope);
    await db().claim("worker-a", 20);
    await new Promise((resolve) => setTimeout(resolve, 40));
    await expect(db().ack(envelope.id, "worker-a")).rejects.toThrow("lease");
    const reclaimed = await db().claim("worker-b", 30_000);
    expect(reclaimed?.attempts).toBe(2);
    await db().ack(envelope.id, "worker-b");
  });

  it("dead-letters an expired final attempt instead of re-executing after a crash", async () => {
    const envelope = makeEnvelope("integration-expired-final-attempt");
    await db().enqueue(envelope);
    await db().claim("worker-a", 20, 1);
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(await db().claim("worker-b", 30_000, 1)).toBeNull();
    expect(await db().getStats()).toMatchObject({ dead: 1, pending: 0, processing: 0 });
  });

  it("moves exhausted jobs to dead letter and supports deliberate requeue", async () => {
    const envelope = makeEnvelope("integration-dead");
    await db().enqueue(envelope);
    await db().claim("worker-a", 30_000);
    expect(await db().retry(envelope.id, "worker-a", "test failure", 0, 1)).toBe("dead");
    expect(await db().requeueDead(envelope.id)).toBe(true);
    const reclaimed = await db().claim("worker-b", 30_000);
    expect(reclaimed?.attempts).toBe(1);
    await db().ack(envelope.id, "worker-b");
  });

  it("prunes only terminal rows in bounded batches", async () => {
    const envelope = makeEnvelope("integration-prune");
    await db().enqueue(envelope);
    await db().claim("worker-a", 30_000);
    await db().ack(envelope.id, "worker-a");
    const removed = await db().pruneTerminalDeliveries({
      completedBefore: new Date(Date.now() + 60_000),
      deadBefore: new Date(Date.now() + 60_000),
      limit: 10
    });
    expect(removed).toBe(1);
    expect(await db().getStats()).toMatchObject({
      completed: 0,
      pending: 0,
      processing: 0,
      dead: 0
    });
  });

  it("retains dead-letter deliveries based on the time they became terminal", async () => {
    const envelope = makeEnvelope("integration-dead-retention");
    await db().enqueue(envelope);
    await db().claim("worker-a", 30_000);
    expect(await db().retry(envelope.id, "worker-a", "terminal failure", 0, 1)).toBe("dead");
    const removed = await db().pruneTerminalDeliveries({
      completedBefore: new Date(0),
      deadBefore: new Date(Date.now() + 60_000),
      limit: 10
    });
    expect(removed).toBe(1);
  });
});
