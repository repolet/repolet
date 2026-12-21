import { describe, expect, it, vi } from "vitest";
import type { EventEnvelope } from "@octoforge/core";
import { InMemoryWorkflowExecutionStore, WorkflowEngine } from "./index.js";
const envelope: EventEnvelope = {
  id: "delivery-1",
  eventName: "issues.opened",
  receivedAt: new Date().toISOString(),
  payload: {}
};

describe("workflow engine", () => {
  it("runs matching workflows in order and records outputs", async () => {
    const engine = new WorkflowEngine({
      "issue.tag": { run: async (input) => ({ ok: true, input }) },
      "issue.notify": { run: async () => "sent" }
    });
    engine.register({
      id: "triage",
      version: "1.0.0",
      trigger: "issues",
      steps: [
        { id: "tag", action: "issue.tag", input: { label: "bug" } },
        {
          id: "notify",
          action: "issue.notify",
          when: async (_ctx, outputs) => Boolean(outputs["tag"])
        }
      ]
    });
    const [result] = await engine.run(envelope);
    expect(result?.status).toBe("succeeded");
    expect(result?.outputs["notify"]).toBe("sent");
  });
  it("deduplicates execution IDs", async () => {
    const store = new InMemoryWorkflowExecutionStore();
    const run = vi.fn(async () => true);
    const engine = new WorkflowEngine({ "test.action": { run } }, store);
    engine.register({
      id: "once",
      version: "1.0.0",
      trigger: "issues.opened",
      steps: [{ id: "one", action: "test.action" }]
    });
    await engine.run(envelope);
    await engine.run(envelope);
    expect(run).toHaveBeenCalledTimes(1);
  });
  it("supports continue-on-error", async () => {
    const engine = new WorkflowEngine({
      "test.fail": {
        run: async () => {
          throw new Error("expected");
        }
      },
      "test.ok": { run: async () => "ok" }
    });
    engine.register({
      id: "resilient",
      version: "1.0.0",
      trigger: "issues.opened",
      steps: [
        { id: "first", action: "test.fail", onError: "continue" },
        { id: "second", action: "test.ok" }
      ]
    });
    const [result] = await engine.run(envelope);
    expect(result?.status).toBe("succeeded");
    expect(result?.errors).toHaveLength(1);
    expect(result?.outputs["second"]).toBe("ok");
  });
  it("rejects unknown actions", () => {
    const engine = new WorkflowEngine({});
    expect(() =>
      engine.register({
        id: "broken",
        version: "1.0.0",
        trigger: "push",
        steps: [{ id: "x", action: "not.registered" }]
      })
    ).toThrow(/Unknown workflow action/);
  });
});
