import { readFile } from "node:fs/promises";
import { Application, createConsoleLogger } from "@octoforge/core";
import { loadConfig } from "@octoforge/config";
import { createInstallationClientFactory, type InstallationOctokit } from "@octoforge/github";
import { autoLabelPlugin } from "@octoforge/plugin-auto-label";
import { prTitlePlugin } from "@octoforge/plugin-pr-title";
import { createWebhookReceiver } from "@octoforge/webhooks";
import {
  createPostgresQueue,
  createWorker,
  InMemoryQueue,
  type DeliveryQueue
} from "@octoforge/queue";
import { closeServer, createNodeServer, listen } from "@octoforge/adapter-node";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function positiveInteger(name: string, fallback: number): number {
  const raw = process.env[name];
  const value = raw === undefined ? fallback : Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0)
    throw new Error(`${name} must be a positive integer`);
  return value;
}

function logLevel(): "debug" | "info" | "warn" | "error" {
  const value = process.env["LOG_LEVEL"] ?? "info";
  if (value === "debug" || value === "info" || value === "warn" || value === "error") return value;
  throw new Error("LOG_LEVEL must be debug, info, warn or error");
}

const appId = Number(required("GITHUB_APP_ID"));
if (!Number.isSafeInteger(appId) || appId <= 0)
  throw new Error("GITHUB_APP_ID must be a positive integer");
const privateKey = await readFile(required("GITHUB_PRIVATE_KEY_PATH"), "utf8");
const webhookSecret = required("GITHUB_WEBHOOK_SECRET");
const logger = createConsoleLogger(logLevel());
const config = await loadConfig(process.env["OCTOFORGE_CONFIG"] ?? ".github/octoforge.yml");

const installationClients = createInstallationClientFactory({
  appId,
  privateKey,
  ...(process.env["GITHUB_API_BASE_URL"] ? { baseUrl: process.env["GITHUB_API_BASE_URL"] } : {})
});

const app = new Application<InstallationOctokit>({
  config,
  requiredPermissions: { issues: "write" },
  octokitFactory: installationClients,
  logger
});

await app.register(autoLabelPlugin);
await app.register(prTitlePlugin);

app.on("issues.opened", async (context) => {
  if (!context.octokit)
    throw new Error("Issue event is missing its GitHub App installation context");
  const { repository, issue } = context.payload;
  await context.octokit.rest.issues.createComment({
    owner: repository.owner.login,
    repo: repository.name,
    issue_number: issue.number,
    body: "Thanks for opening this issue! The OctoForge app has received it."
  });
  context.log.info("Welcome comment posted", { issueNumber: issue.number });
});

app.on("installation.deleted", (context) => {
  installationClients.evictInstallation(context.payload.installation.id);
  context.log.info("Evicted cached GitHub installation client");
});

let queue: DeliveryQueue;
let readinessCheck: () => Promise<boolean> = async () => true;
let closeQueue: () => Promise<void> = async () => undefined;
if (process.env["DATABASE_URL"]) {
  const postgres = createPostgresQueue(process.env["DATABASE_URL"], {
    onPoolError: (error) =>
      logger.error("PostgreSQL pool emitted an idle-client error", { errorName: error.name })
  });
  await postgres.migrate();
  queue = postgres;
  readinessCheck = async () => {
    await postgres.pool.query("SELECT 1");
    return true;
  };
  closeQueue = () => postgres.close();
} else {
  if (process.env["NODE_ENV"] === "production") {
    throw new Error(
      "DATABASE_URL is required in production; InMemoryQueue is not durable or multi-process safe"
    );
  }
  logger.warn("Using an in-memory queue. This is for local development only.");
  queue = new InMemoryQueue({ maxEntries: 5_000, retentionMs: 60 * 60 * 1_000 });
}

const receiver = createWebhookReceiver({ secret: webhookSecret, queue });
const server = createNodeServer({
  receiver,
  webhookPath: process.env["WEBHOOK_PATH"] ?? "/webhooks/github",
  logger,
  readinessCheck
});

const port = positiveInteger("PORT", 3000);
if (port > 65_535) throw new Error("PORT must not exceed 65535");
const host = process.env["HOST"] ?? "127.0.0.1";
const webhookPath = process.env["WEBHOOK_PATH"] ?? "/webhooks/github";
const controller = new AbortController();
let shuttingDown = false;
let serverClosePromise: Promise<void> | undefined;

try {
  await listen(server, port, host);
  logger.info("OctoForge GitHub App is listening", {
    host,
    port,
    webhookPath,
    requiredWebhookEvents: app.requiredWebhookEvents,
    requiredPermissions: app.requiredPermissions
  });

  const shutdown = (): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info("Graceful shutdown requested");
    serverClosePromise = closeServer(server);
    controller.abort();
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);

  try {
    await createWorker({
      queue,
      receive: (envelope) => app.receive(envelope),
      logger,
      concurrency: positiveInteger("WORKER_CONCURRENCY", 2),
      leaseMs: positiveInteger("WORKER_LEASE_MS", 30_000)
    }).run(controller.signal);
  } finally {
    process.off("SIGINT", shutdown);
    process.off("SIGTERM", shutdown);
  }
} finally {
  controller.abort();
  await (serverClosePromise ?? closeServer(server));
  await closeQueue();
  installationClients.clear();
  logger.info("OctoForge shutdown complete");
}
