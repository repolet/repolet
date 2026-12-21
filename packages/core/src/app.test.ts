import { describe, expect, it, vi } from "vitest";
import { Application, definePlugin } from "./index.js";
import type { EventEnvelope } from "./events.js";

describe("Application", () => {
  it("dispatches a typed event to its handler", async () => {
    const handler = vi.fn();
    const app = new Application();
    app.on("issues.opened", handler);
    const envelope: EventEnvelope = {
      id: "delivery-1",
      eventName: "issues.opened",
      action: "opened",
      installationId: 1,
      receivedAt: new Date().toISOString(),
      payload: { action: "opened", issue: { number: 1 } }
    };
    await app.receive(envelope);
    expect(handler).toHaveBeenCalledOnce();
    expect(handler.mock.calls[0]?.[0].id).toBe("delivery-1");
  });

  it("runs middleware around handlers", async () => {
    const order: string[] = [];
    const app = new Application();
    app.use(async (_context, next) => {
      order.push("before");
      await next();
      order.push("after");
    });
    app.on("push", () => {
      order.push("handler");
    });
    await app.receive({
      id: "d",
      eventName: "push",
      receivedAt: new Date().toISOString(),
      payload: {}
    });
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
      setup(target) {
        target.on("issues.opened", () => undefined);
      }
    });
    await expect(app.register(plugin)).rejects.toThrow("undeclared event");
    expect(app.registeredPlugins).toEqual([]);
  });

  it("aggregates plugin permissions and webhook subscriptions", async () => {
    const app = new Application();
    await app.register(
      definePlugin({
        manifest: {
          name: "read-only",
          events: ["issues.opened", "pull_request.opened"],
          permissions: { issues: "read", contents: "read" }
        },
        setup() {}
      })
    );
    await app.register(
      definePlugin({
        manifest: { name: "writer", events: ["issues.edited"], permissions: { issues: "write" } },
        setup() {}
      })
    );
    expect(app.requiredWebhookEvents).toEqual(["issues", "pull_request"]);
    expect(app.requiredPermissions).toEqual({ issues: "write", contents: "read" });
  });
});

describe("Application v1.0 contracts", () => {
  it("includes direct handlers and explicit permissions in the required App manifest", () => {
    const app = new Application({ requiredPermissions: { issues: "write" } });
    app.on("issues.opened", () => undefined);
    app.on("pull_request.opened", () => undefined);
    expect(app.requiredWebhookEvents).toEqual(["issues", "pull_request"]);
    expect(app.requiredPermissions).toEqual({ issues: "write" });
  });

  it("scopes plugin middleware to the plugin's declared events", async () => {
    const seen: string[] = [];
    const app = new Application();
    await app.register(
      definePlugin({
        manifest: { name: "scoped-middleware", events: ["issues.opened"] },
        setup(target) {
          target.use(async (_context, next) => {
            seen.push("plugin-before");
            await next();
          });
          target.on("issues.opened", () => {
            seen.push("issue-handler");
          });
        }
      })
    );
    app.on("push", () => {
      seen.push("push-handler");
    });
    await app.receive({
      id: "push-1",
      eventName: "push",
      receivedAt: new Date().toISOString(),
      payload: {}
    });
    expect(seen).toEqual(["push-handler"]);
    await app.receive({
      id: "issue-1",
      eventName: "issues.opened",
      receivedAt: new Date().toISOString(),
      payload: {}
    });
    expect(seen).toEqual(["push-handler", "plugin-before", "issue-handler"]);
  });

  it("makes installation API availability explicit for non-installation events", async () => {
    const app = new Application<{ marker: true }>({ octokitFactory: () => ({ marker: true }) });
    let received: unknown;
    app.on("ping", (context) => {
      received = context.octokit;
    });
    await app.receive({
      id: "ping-1",
      eventName: "ping",
      receivedAt: new Date().toISOString(),
      payload: {}
    });
    expect(received).toBeUndefined();
  });

  it("rejects malformed event envelopes before dispatch", async () => {
    const app = new Application();
    await expect(
      app.receive({ id: "", eventName: "issues.opened", receivedAt: "nowhere", payload: {} })
    ).rejects.toThrow("delivery ID");
    await expect(
      app.receive({
        id: "ok",
        eventName: "bad event",
        receivedAt: new Date().toISOString(),
        payload: {}
      })
    ).rejects.toThrow("event name");
  });
});

it("rolls back explicit permission changes when plugin setup fails", async () => {
  const app = new Application({ requiredPermissions: { metadata: "read" } });
  const plugin = definePlugin({
    manifest: { name: "broken-permission-plugin", events: ["issues.opened"] },
    setup(target) {
      target.requirePermissions({ issues: "write" });
      throw new Error("setup failed");
    }
  });
  await expect(app.register(plugin)).rejects.toThrow("failed during setup");
  expect(app.requiredPermissions).toEqual({ metadata: "read" });
});

describe("Application v1.1 event subscriptions and filters", () => {
  const repositoryPayload = (action: string, fullName = "acme/api") => ({
    action,
    repository: {
      id: 7,
      name: fullName.split("/")[1],
      full_name: fullName,
      owner: { id: 3, login: fullName.split("/")[0] }
    },
    issue: { id: 9, number: 12, title: "Example", body: null, state: "open" as const }
  });

  it("supports base event subscriptions for every action", async () => {
    const seen: string[] = [];
    const app = new Application();
    app.on("issues", (context) => {
      seen.push(context.action ?? "none");
    });
    for (const action of ["opened", "edited", "closed"]) {
      await app.receive({
        id: `issues-${action}`,
        eventName: `issues.${action}`,
        action,
        receivedAt: new Date().toISOString(),
        payload: repositoryPayload(action)
      });
    }
    expect(seen).toEqual(["opened", "edited", "closed"]);
    expect(app.requiredWebhookEvents).toEqual(["issues"]);
  });

  it("preserves handler registration order across base and action-specific subscriptions", async () => {
    const order: string[] = [];
    const app = new Application();
    app.on("issues", () => {
      order.push("base-first");
    });
    app.on("issues.opened", () => {
      order.push("specific");
    });
    app.on("issues", () => {
      order.push("base-second");
    });
    await app.receive({
      id: "ordered",
      eventName: "issues.opened",
      action: "opened",
      receivedAt: new Date().toISOString(),
      payload: {}
    });
    expect(order).toEqual(["base-first", "specific", "base-second"]);
  });

  it("filters by action and repository", async () => {
    const handler = vi.fn();
    const app = new Application();
    app.on("issues", handler, { actions: ["opened"], repositories: ["Acme/API"] });
    const receive = (id: string, action: string, repo: string) =>
      app.receive({
        id,
        eventName: `issues.${action}`,
        action,
        receivedAt: new Date().toISOString(),
        payload: repositoryPayload(action, repo)
      });
    await receive("one", "opened", "acme/api");
    await receive("two", "edited", "acme/api");
    await receive("three", "opened", "acme/web");
    expect(handler).toHaveBeenCalledOnce();
  });

  it("supports asynchronous predicates and skips false results", async () => {
    const handler = vi.fn();
    const app = new Application();
    app.on("issues.opened", handler, { predicate: async (context) => context.repositoryId === 9 });
    await app.receive({
      id: "no",
      eventName: "issues.opened",
      receivedAt: new Date().toISOString(),
      repositoryId: 8,
      payload: {}
    });
    await app.receive({
      id: "yes",
      eventName: "issues.opened",
      receivedAt: new Date().toISOString(),
      repositoryId: 9,
      payload: {}
    });
    expect(handler).toHaveBeenCalledOnce();
  });

  it("allows a plugin to register a specific action under a base event declaration", async () => {
    const app = new Application();
    await app.register(
      definePlugin({
        manifest: { name: "all-issues-plugin", events: ["issues"] },
        setup(target) {
          target.on("issues.opened", () => undefined);
        }
      })
    );
    expect(app.requiredWebhookEvents).toEqual(["issues"]);
  });

  it("rejects a plugin handler broader than its declared event scope", async () => {
    const app = new Application();
    await expect(
      app.register(
        definePlugin({
          manifest: { name: "narrow-plugin", events: ["issues.opened"] },
          setup(target) {
            target.on("issues", () => undefined);
          }
        })
      )
    ).rejects.toThrow("undeclared event");
  });

  it("rejects unsafe or malformed repository filters", () => {
    const app = new Application();
    expect(() => app.on("issues", () => undefined, { repositories: ["../outside"] })).toThrow(
      "invalid repository filters"
    );
    expect(() => app.on("issues", () => undefined, { actions: [] })).toThrow(
      "invalid action filters"
    );
  });
});
