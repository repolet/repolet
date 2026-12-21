import { createServer } from "node:http";
import { describe, expect, it } from "vitest";
import { createReplayDashboardHandler } from "./index.js";

describe("replay dashboard", () => {
  it("authenticates reads and only replays with same-origin authorization", async () => {
    let replayed = false;
    const inspector = {
      listDeliveries: async () => [],
      getDelivery: async () => null,
      requeueDead: async () => {
        replayed = true;
        return true;
      }
    };
    const server = createServer();
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("No test server address");
    const origin = `http://127.0.0.1:${address.port}`;
    const handler = createReplayDashboardHandler({
      allowedOrigin: origin,
      authenticate: () => true,
      authorizeReplay: () => true,
      inspector
    });
    server.on("request", (request, response) => {
      void handler(request, response);
    });
    try {
      expect((await fetch(`${origin}/__octoforge`)).status).toBe(200);
      expect((await fetch(`${origin}/__octoforge/api/deliveries`)).status).toBe(200);
      const replay = await fetch(`${origin}/__octoforge/api/deliveries/dead-1/replay`, {
        method: "POST",
        headers: { origin }
      });
      expect(replay.status).toBe(202);
      expect(replayed).toBe(true);
      const crossOrigin = await fetch(`${origin}/__octoforge/api/deliveries/dead-2/replay`, {
        method: "POST",
        headers: { origin: "https://evil.example" }
      });
      expect(crossOrigin.status).toBe(403);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve()))
      );
    }
  });

  it("rejects unauthenticated callers", async () => {
    const handler = createReplayDashboardHandler({
      allowedOrigin: "http://127.0.0.1",
      authenticate: () => false,
      authorizeReplay: () => false,
      inspector: {
        listDeliveries: async () => [],
        getDelivery: async () => null,
        requeueDead: async () => false
      }
    });
    const server = createServer((request, response) => {
      void handler(request, response);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("No test server address");
    try {
      expect(
        (await fetch(`http://127.0.0.1:${address.port}/__octoforge/api/deliveries`)).status
      ).toBe(401);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
