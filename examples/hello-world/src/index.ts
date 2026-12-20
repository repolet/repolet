import { readFile } from "node:fs/promises";
import { Application, createConsoleLogger } from "@octoforge/core";
import { createInstallationClientFactory, type InstallationOctokit } from "@octoforge/github";
import { createWebhookReceiver } from "@octoforge/webhooks";
import { createPostgresQueue, InMemoryQueue, PostgresQueue, createWorker, type DeliveryQueue } from "@octoforge/queue";
import { closeServer, createNodeServer, listen } from "@octoforge/adapter-node";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

const appId = Number(required("GITHUB_APP_ID"));
if (!Number.isSafeInteger(appId) || appId <= 0) throw new Error("GITHUB_APP_ID must be a positive integer");
const privateKeyPath = required("GITHUB_PRIVATE_KEY_PATH");
const privateKey = await readFile(privateKeyPath, "utf8");
const webhookSecret = required("GITHUB_WEBHOOK_SECRET");
const logger = createConsoleLogger((process.env["LOG_LEVEL"] as "debug" | "info" | "warn" | "error" | undefined) ?? "info");

const app = new Application<InstallationOctokit>({
  octokitFactory: createInstallationClientFactory({ appId, privateKey }),
  logger
});

app.on("issues.opened", async (context) => {
  const payload = context.payload;
  await context.octokit.rest.issues.createComment({
    owner: payload.repository.owner.login,
    repo: payload.repository.name,
    issue_number: payload.issue.number,
    body: "Thanks for opening this issue! The OctoForge app has received it."
  });
  context.log.info("Welcome comment posted", { issueNumber: payload.issue.number });
});

let queue: DeliveryQueue;
if (process.env["DATABASE_URL"]) {
  const postgres = createPostgresQueue(process.env["DATABASE_URL"]);
  await postgres.migrate();
  queue = postgres;
} else {
  if (process.env["NODE_ENV"] === "production") {
    throw new Error("DATABASE_URL is required in production; InMemoryQueue is not durable or multi-process safe");
  }
  logger.warn("Using an in-memory queue. This is for local development only.");
  queue = new InMemoryQueue();
}

const receiver = createWebhookReceiver({ secret: webhookSecret, queue });
const server = createNodeServer({
  receiver,
  webhookPath: process.env["WEBHOOK_PATH"] ?? "/webhooks/github",
  logger,
  readinessCheck: async () => {
    if (queue instanceof PostgresQueue) await queue.pool.query("SELECT 1");
    return true;
  }
});
const port = Number(process.env["PORT"] ?? 3000);
const host = process.env["HOST"] ?? "127.0.0.1";
if (!Number.isSafeInteger(port) || port < 1 || port > 65_535) throw new Error("PORT must be between 1 and 65535");

await listen(server, port, host);
logger.info("OctoForge GitHub App is listening", { host, port, webhookPath: process.env["WEBHOOK_PATH"] ?? "/webhooks/github" });

const controller = new AbortController();
let shuttingDown = false;
let serverClose: Promise<void> | undefined;
const shutdown = (): void => {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("Graceful shutdown requested");
  controller.abort();
  serverClose = closeServer(server);
};
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

const worker = createWorker({ queue, receive: (envelope) => app.receive(envelope), logger, concurrency: 2 });
try {
  await worker.run(controller.signal);
} finally {
  await serverClose;
  await queue.close?.();
  logger.info("OctoForge shutdown complete");
}
