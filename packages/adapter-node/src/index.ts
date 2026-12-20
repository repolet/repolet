import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { Logger } from "@octoforge/core";
import { noopLogger } from "@octoforge/core";
import type { WebhookHeaders } from "@octoforge/webhooks";
import { WebhookError } from "@octoforge/webhooks";

export interface WebhookReceiver {
  receive(rawBody: Uint8Array, headers: WebhookHeaders): Promise<{ statusCode: number; status: string; deliveryId: string }>;
}

export interface NodeAdapterOptions {
  receiver: WebhookReceiver;
  webhookPath?: string;
  maxBodyBytes?: number;
  logger?: Logger;
  readinessCheck?: () => boolean | Promise<boolean>;
}

function header(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function readBody(request: IncomingMessage, limit: number): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    size += buffer.byteLength;
    if (size > limit) {
      request.resume();
      throw new WebhookError("Webhook payload exceeds configured size limit", 413);
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks, size);
}

function sendJson(response: ServerResponse, statusCode: number, body: Record<string, unknown>): void {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  response.end(JSON.stringify(body));
}

export function createNodeServer(options: NodeAdapterOptions): Server {
  const webhookPath = options.webhookPath ?? "/webhooks/github";
  const maxBodyBytes = options.maxBodyBytes ?? 1_000_000;
  const logger = options.logger ?? noopLogger;
  if (!webhookPath.startsWith("/")) throw new TypeError("webhookPath must be an absolute URL path");
  if (!Number.isSafeInteger(maxBodyBytes) || maxBodyBytes <= 0) throw new TypeError("maxBodyBytes must be a positive integer");

  return createServer(async (request, response) => {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    if (request.method === "GET" && pathname === "/healthz") {
      sendJson(response, 200, { status: "ok" });
      return;
    }
    if (request.method === "GET" && pathname === "/readyz") {
      try {
        const ready = await (options.readinessCheck?.() ?? true);
        sendJson(response, ready ? 200 : 503, { status: ready ? "ready" : "not_ready" });
      } catch {
        sendJson(response, 503, { status: "not_ready" });
      }
      return;
    }
    if (pathname !== webhookPath || request.method !== "POST") {
      sendJson(response, 404, { error: "not_found" });
      return;
    }
    try {
      const rawBody = await readBody(request, maxBodyBytes);
      const result = await options.receiver.receive(rawBody, {
        "x-hub-signature-256": header(request.headers["x-hub-signature-256"]),
        "x-github-event": header(request.headers["x-github-event"]),
        "x-github-delivery": header(request.headers["x-github-delivery"])
      });
      sendJson(response, result.statusCode, { status: result.status, deliveryId: result.deliveryId });
    } catch (error) {
      const statusCode = error instanceof WebhookError ? error.statusCode : 500;
      const message = error instanceof Error ? error.message : "Internal server error";
      if (statusCode >= 500) logger.error("Webhook request failed", { message });
      sendJson(response, statusCode, { error: statusCode >= 500 ? "internal_error" : message });
    }
  });
}

export function listen(server: Server, port: number, host = "127.0.0.1"): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (error: Error): void => { server.off("listening", onListening); reject(error); };
    const onListening = (): void => { server.off("error", onError); resolve(); };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, host);
  });
}

export function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}
