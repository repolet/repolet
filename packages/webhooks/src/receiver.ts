import {
  extractInstallationId,
  extractRepositoryId,
  normalizeEventName,
  type EventEnvelope
} from "@octoforge/core";
import { verifyWebhookSignature } from "./signature.js";

export interface WebhookQueue {
  enqueue(envelope: EventEnvelope): Promise<boolean>;
}

export interface WebhookHeaders {
  "x-hub-signature-256"?: string;
  "x-github-event"?: string;
  "x-github-delivery"?: string;
}

export interface WebhookReceiverOptions {
  secret: string;
  queue: WebhookQueue;
  maxBodyBytes?: number;
  clock?: () => Date;
}

export interface WebhookReceiveResult {
  statusCode: 200 | 202;
  status: "accepted" | "duplicate";
  deliveryId: string;
}

export class WebhookError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = "WebhookError";
  }
}

function asObject(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new WebhookError("Webhook payload must be a JSON object", 400);
  }
  return value as Record<string, unknown>;
}

export function createWebhookReceiver(options: WebhookReceiverOptions) {
  const maxBodyBytes = options.maxBodyBytes ?? 25_000_000;
  if (!options.secret) throw new TypeError("Webhook secret is required");
  if (!Number.isSafeInteger(maxBodyBytes) || maxBodyBytes <= 0)
    throw new TypeError("maxBodyBytes must be a positive integer");

  return {
    async receive(rawBody: Uint8Array, headers: WebhookHeaders): Promise<WebhookReceiveResult> {
      if (rawBody.byteLength > maxBodyBytes)
        throw new WebhookError("Webhook payload exceeds configured size limit", 413);
      if (!verifyWebhookSignature(rawBody, headers["x-hub-signature-256"], options.secret)) {
        throw new WebhookError("Invalid webhook signature", 401);
      }
      const deliveryId = headers["x-github-delivery"];
      const eventHeader = headers["x-github-event"];
      if (!deliveryId || deliveryId.length > 200 || /[\u0000-\u001f\u007f]/.test(deliveryId))
        throw new WebhookError("Missing or invalid X-GitHub-Delivery header", 400);
      if (!eventHeader || !/^[a-z_]+$/i.test(eventHeader))
        throw new WebhookError("Missing or invalid X-GitHub-Event header", 400);

      let parsed: unknown;
      try {
        parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(rawBody));
      } catch (error) {
        throw new WebhookError(
          `Invalid JSON payload: ${error instanceof Error ? error.message : "decode failed"}`,
          400
        );
      }
      const payload = asObject(parsed);
      const normalizedHeader = eventHeader.toLowerCase();
      const eventName = normalizeEventName(normalizedHeader, payload);
      if (!/^[a-z][a-z0-9_]*(?:\.[a-z0-9_]+)?$/.test(eventName)) {
        throw new WebhookError("Invalid GitHub event/action name", 400);
      }
      const receivedAt = options.clock?.() ?? new Date();
      if (!(receivedAt instanceof Date) || !Number.isFinite(receivedAt.getTime())) {
        throw new WebhookError("Webhook receiver clock returned an invalid date", 500);
      }
      const installationId = extractInstallationId(payload);
      const repositoryId = extractRepositoryId(payload);
      const envelope: EventEnvelope = {
        id: deliveryId,
        eventName,
        ...(typeof payload["action"] === "string" ? { action: payload["action"] } : {}),
        ...(installationId !== undefined ? { installationId } : {}),
        ...(repositoryId !== undefined ? { repositoryId } : {}),
        receivedAt: receivedAt.toISOString(),
        payload
      };
      const accepted = await options.queue.enqueue(envelope);
      return {
        statusCode: accepted ? 202 : 200,
        status: accepted ? "accepted" : "duplicate",
        deliveryId
      };
    }
  };
}
