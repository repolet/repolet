import { afterEach, describe, expect, it } from "vitest";
import { createNodeServer, listen, closeServer } from "./index.js";
import { createWebhookReceiver } from "@octoforge/webhooks";
import { signWebhookPayload } from "@octoforge/webhooks";
import type { EventEnvelope } from "@octoforge/core";
import type { Server } from "node:http";

describe("Node HTTP adapter", () => {
  let server: Server | undefined;
  afterEach(async () => {
    if (server?.listening) await closeServer(server);
    server = undefined;
  });

  async function start(options: Parameters<typeof createNodeServer>[0]): Promise<string> {
    server = createNodeServer(options);
    await listen(server, 0, "127.0.0.1");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Expected a TCP server address");
    return `http://127.0.0.1:${address.port}`;
  }

  it("accepts signed JSON and acknowledges only after queue acceptance", async () => {
    const accepted: EventEnvelope[] = [];
    const secret = "unit-test-secret";
    const receiver = createWebhookReceiver({
      secret,
      queue: {
        async enqueue(envelope) {
          accepted.push(envelope);
          return true;
        }
      }
    });
    const baseUrl = await start({ receiver });
    const body = JSON.stringify({
      action: "opened",
      installation: { id: 42 },
      repository: { id: 7 }
    });
    const response = await fetch(`${baseUrl}/webhooks/github`, {
      method: "POST",
      headers: {
        "content-type": "application/json; charset=utf-8",
        "x-hub-signature-256": signWebhookPayload(new TextEncoder().encode(body), secret),
        "x-github-event": "issues",
        "x-github-delivery": "delivery-test-1"
      },
      body
    });
    expect(response.status).toBe(202);
    expect(await response.json()).toMatchObject({
      status: "accepted",
      deliveryId: "delivery-test-1"
    });
    expect(accepted).toHaveLength(1);
    expect(accepted[0]?.eventName).toBe("issues.opened");
  });

  it("rejects non-JSON content types", async () => {
    const receiver = createWebhookReceiver({
      secret: "secret",
      queue: {
        async enqueue() {
          return true;
        }
      }
    });
    const baseUrl = await start({ receiver });
    const response = await fetch(`${baseUrl}/webhooks/github`, {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: "{}"
    });
    expect(response.status).toBe(415);
  });

  it("exposes liveness and dependency-backed readiness", async () => {
    const receiver = createWebhookReceiver({
      secret: "secret",
      queue: {
        async enqueue() {
          return true;
        }
      }
    });
    const baseUrl = await start({ receiver, readinessCheck: () => false });
    expect((await fetch(`${baseUrl}/healthz`)).status).toBe(200);
    expect((await fetch(`${baseUrl}/readyz`)).status).toBe(503);
    expect((await fetch(`${baseUrl}/unknown`)).status).toBe(404);
  });
});
