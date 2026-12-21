import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { Logger } from "@octoforge/core";
import { noopLogger } from "@octoforge/core";
import type { WebhookHeaders } from "@octoforge/webhooks";
import { WebhookError } from "@octoforge/webhooks";

export interface WebhookReceiver {
  receive(
    rawBody: Uint8Array,
    headers: WebhookHeaders
  ): Promise<{ statusCode: number; status: string; deliveryId: string }>;
}

export interface NodeAdapterOptions {
  receiver: WebhookReceiver;
  webhookPath?: string;
  maxBodyBytes?: number;
  logger?: Logger;
  readinessCheck?: () => boolean | Promise<boolean>;
  requestTimeoutMs?: number;
  headersTimeoutMs?: number;
  keepAliveTimeoutMs?: number;
}

function header(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value.length === 1 ? value[0] : undefined;
  return value;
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

function sendJson(
  response: ServerResponse,
  statusCode: number,
  body: Record<string, unknown>
): void {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  response.end(JSON.stringify(body));
}

export function createNodeServer(options: NodeAdapterOptions): Server {
  const webhookPath = options.webhookPath ?? "/webhooks/github";
  const maxBodyBytes = options.maxBodyBytes ?? 25_000_000;
  const logger = options.logger ?? noopLogger;
  const requestTimeoutMs = options.requestTimeoutMs ?? 30_000;
  const headersTimeoutMs = options.headersTimeoutMs ?? 10_000;
  const keepAliveTimeoutMs = options.keepAliveTimeoutMs ?? 5_000;
  for (const [name, value] of Object.entries({
    requestTimeoutMs,
    headersTimeoutMs,
    keepAliveTimeoutMs
  })) {
    if (!Number.isSafeInteger(value) || value <= 0)
      throw new TypeError(`${name} must be a positive integer`);
  }
  if (headersTimeoutMs > requestTimeoutMs)
    throw new TypeError("headersTimeoutMs must not exceed requestTimeoutMs");
  if (!webhookPath.startsWith("/")) throw new TypeError("webhookPath must be an absolute URL path");
  if (!Number.isSafeInteger(maxBodyBytes) || maxBodyBytes <= 0)
    throw new TypeError("maxBodyBytes must be a positive integer");

  const server = createServer(async (request, response) => {
    let pathname: string;
    try {
      pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    } catch {
      sendJson(response, 400, { error: "invalid_request_target" });
      return;
    }
    if (request.method === "GET" && pathname === "/healthz") {
      sendJson(response, 200, { status: "ok" });
      return;
    }
    if (request.method === "GET" && pathname === "/readyz") {
      try {
        const ready = await (options.readinessCheck?.() ?? true);
        sendJson(response, ready ? 200 : 503, { status: ready ? "ready" : "not_ready" });
      } catch (error) {
        logger.warn("Readiness check failed", {
          errorName: error instanceof Error ? error.name : "UnknownError"
        });
        sendJson(response, 503, { status: "not_ready" });
      }
      return;
    }
    if (pathname !== webhookPath) {
      sendJson(response, 404, { error: "not_found" });
      return;
    }
    if (request.method !== "POST") {
      response.setHeader("allow", "POST");
      sendJson(response, 405, { error: "method_not_allowed" });
      return;
    }
    try {
      const contentType = header(request.headers["content-type"]);
      if (!contentType || !/^application\/json(?:\s*;|\s*$)/i.test(contentType)) {
        throw new WebhookError("Content-Type must be application/json", 415);
      }
      const rawBody = await readBody(request, maxBodyBytes);
      const signature = header(request.headers["x-hub-signature-256"]);
      const event = header(request.headers["x-github-event"]);
      const delivery = header(request.headers["x-github-delivery"]);
      const result = await options.receiver.receive(rawBody, {
        ...(signature ? { "x-hub-signature-256": signature } : {}),
        ...(event ? { "x-github-event": event } : {}),
        ...(delivery ? { "x-github-delivery": delivery } : {})
      });
      sendJson(response, result.statusCode, {
        status: result.status,
        deliveryId: result.deliveryId
      });
    } catch (error) {
      if (response.destroyed) return;
      const statusCode = error instanceof WebhookError ? error.statusCode : 500;
      const message = error instanceof Error ? error.message : "Internal server error";
      if (statusCode >= 500) {
        logger.error("Webhook request failed", {
          errorName: error instanceof Error ? error.name : "UnknownError"
        });
      }
      sendJson(response, statusCode, { error: statusCode >= 500 ? "internal_error" : message });
    }
  });
  server.requestTimeout = requestTimeoutMs;
  server.headersTimeout = headersTimeoutMs;
  server.keepAliveTimeout = keepAliveTimeoutMs;
  server.maxHeadersCount = 100;
  return server;
}

export function listen(server: Server, port: number, host = "127.0.0.1"): Promise<void> {
  if (!Number.isSafeInteger(port) || port < 0 || port > 65_535)
    throw new TypeError("port must be an integer between 0 and 65535");
  if (typeof host !== "string" || host.length === 0)
    throw new TypeError("host must be a non-empty string");
  return new Promise((resolve, reject) => {
    const onError = (error: Error): void => {
      server.off("listening", onListening);
      reject(error);
    };
    const onListening = (): void => {
      server.off("error", onError);
      resolve();
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, host);
  });
}

export function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!server.listening) {
      resolve();
      return;
    }
    server.close((error) => (error ? reject(error) : resolve()));
  });
}
