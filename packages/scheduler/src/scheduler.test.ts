import { describe, expect, it } from "vitest";
import { InMemoryQueue } from "@octoforge/queue";
import { InMemoryScheduleStore } from "./memory.js";
import { createScheduler } from "./scheduler.js";

describe("scheduler", () => {
  it("enqueues a due schedule and advances its next occurrence", async () => {
    const store = new InMemoryScheduleStore();
    const queue = new InMemoryQueue();
    const now = new Date();
    const scheduled = new Date(Math.floor(now.getTime() / 60_000) * 60_000 - 60_000);
    await store.upsert(
      {
        id: "daily-build",
        eventName: "schedule.daily_build",
        cron: "* * * * *",
        payload: { branch: "main" }
      },
      scheduled
    );
    const scheduler = createScheduler({
      store,
      queue,
      workerId: "test-scheduler",
      pollIntervalMs: 50
    });
    const controller = new AbortController();
    const running = scheduler.run(controller.signal);
    await new Promise((resolve) => setTimeout(resolve, 25));
    controller.abort();
    await running;
    const listed = await store.list();
    expect(listed[0]?.nextRunAt.getTime()).toBeGreaterThan(scheduled.getTime());
    const claimed = await queue.claim("test-worker", 1000);
    expect(claimed?.envelope.eventName).toBe("schedule.daily_build");
  });
});
