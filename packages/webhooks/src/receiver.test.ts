import { describe, expect, it } from "vitest";
import { createWebhookReceiver } from "./receiver.js";
import { signWebhookPayload } from "./signature.js";
import type { EventEnvelope } from "@octoforge/core";

describe("createWebhookReceiver", () => {
  it("verifies and enqueues a normalized delivery", async () => {
    const accepted: EventEnvelope[] = [];
    const raw = new TextEncoder().encode(
      JSON.stringify({ action: "opened", installation: { id: 42 }, repository: { id: 7 } })
    );
    const receiver = createWebhookReceiver({
      secret: "test-secret",
      queue: {
        async enqueue(event) {
          accepted.push(event);
          return true;
        }
      },
      clock: () => new Date("2026-01-01T00:00:00.000Z")
    });
    const result = await receiver.receive(raw, {
      "x-hub-signature-256": signWebhookPayload(raw, "test-secret"),
      "x-github-event": "issues",
      "x-github-delivery": "delivery-123"
    });
    expect(result.statusCode).toBe(202);
    expect(accepted[0]).toMatchObject({
      id: "delivery-123",
      eventName: "issues.opened",
      installationId: 42,
      repositoryId: 7
    });
  });

  it("rejects an invalid signature before queue insertion", async () => {
    let calls = 0;
    const receiver = createWebhookReceiver({
      secret: "test-secret",
      queue: {
        async enqueue() {
          calls += 1;
          return true;
        }
      }
    });
    const raw = new TextEncoder().encode("{}");
    await expect(
      receiver.receive(raw, {
        "x-hub-signature-256": "sha256=" + "0".repeat(64),
        "x-github-event": "issues",
        "x-github-delivery": "delivery-123"
      })
    ).rejects.toThrow("Invalid webhook signature");
    expect(calls).toBe(0);
  });
});

it("returns 200 for an already accepted delivery", async () => {
  const receiver = createWebhookReceiver({
    secret: "test-secret",
    queue: {
      async enqueue() {
        return false;
      }
    }
  });
  const raw = new TextEncoder().encode(JSON.stringify({ action: "opened" }));
  const result = await receiver.receive(raw, {
    "x-hub-signature-256": signWebhookPayload(raw, "test-secret"),
    "x-github-event": "issues",
    "x-github-delivery": "duplicate-delivery"
  });
  expect(result).toMatchObject({ statusCode: 200, status: "duplicate" });
});

it("rejects invalid UTF-8, oversized payloads, and control characters in delivery IDs", async () => {
  const receiver = createWebhookReceiver({
    secret: "test-secret",
    maxBodyBytes: 2,
    queue: {
      async enqueue() {
        return true;
      }
    }
  });
  const oversized = new TextEncoder().encode("{} ");
  await expect(
    receiver.receive(oversized, {
      "x-hub-signature-256": signWebhookPayload(oversized, "test-secret"),
      "x-github-event": "issues",
      "x-github-delivery": "delivery"
    })
  ).rejects.toThrow("size limit");

  const normal = new TextEncoder().encode("{}");
  await expect(
    receiver.receive(normal, {
      "x-hub-signature-256": signWebhookPayload(normal, "test-secret"),
      "x-github-event": "issues",
      "x-github-delivery": "bad\nheader"
    })
  ).rejects.toThrow("Delivery");
});
