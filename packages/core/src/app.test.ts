import { describe, expect, it, vi } from "vitest";
import { Application, definePlugin } from "./index.js";
import type { EventEnvelope } from "./events.js";

describe("Application", () => {
  it("dispatches a typed event to its handler", async () => {
    const handler = vi.fn();
    const app = new Application();
    app.on("issues.opened", handler);
    const envelope: EventEnvelope = {
      id: "delivery-1", eventName: "issues.opened", action: "opened", installationId: 1,
      receivedAt: new Date().toISOString(), payload: { action: "opened", issue: { number: 1 } }
    };
    await app.receive(envelope);
    expect(handler).toHaveBeenCalledOnce();
    expect(handler.mock.calls[0]?.[0].id).toBe("delivery-1");
  });

  it("runs middleware around handlers", async () => {
    const order: string[] = [];
    const app = new Application();
    app.use(async (_context, next) => { order.push("before"); await next(); order.push("after"); });
    app.on("push", () => { order.push("handler"); });
    await app.receive({ id: "d", eventName: "push", receivedAt: new Date().toISOString(), payload: {} });
    expect(order).toEqual(["before", "handler", "after"]);
  });

  it("rejects duplicate plugin registration", async () => {
    const app = new Application();
    const plugin = definePlugin({ manifest: { name: "sample", events: ["push"] }, setup() {} });
    await app.register(plugin);
    await expect(app.register(plugin)).rejects.toThrow("already registered");
  });

  it("enforces declared plugin events and rolls back failed setup", async () => {
    const app = new Application();
    const plugin = definePlugin({
      manifest: { name: "invalid-sample", events: ["push"] },
      setup(target) { target.on("issues.opened", () => undefined); }
    });
    await expect(app.register(plugin)).rejects.toThrow("undeclared event");
    expect(app.registeredPlugins).toEqual([]);
  });

  it("aggregates plugin permissions and webhook subscriptions", async () => {
    const app = new Application();
    await app.register(definePlugin({
      manifest: { name: "read-only", events: ["issues.opened", "pull_request.opened"], permissions: { issues: "read", contents: "read" } },
      setup() {}
    }));
    await app.register(definePlugin({
      manifest: { name: "writer", events: ["issues.edited"], permissions: { issues: "write" } },
      setup() {}
    }));
    expect(app.requiredWebhookEvents).toEqual(["issues", "pull_request"]);
    expect(app.requiredPermissions).toEqual({ issues: "write", contents: "read" });
  });
});
