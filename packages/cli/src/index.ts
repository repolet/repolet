#!/usr/bin/env node
import { createPrivateKey } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { validateMarketplacePlugin, verifyRegistryEnvelope } from "@octoforge/marketplace";
import { nextCronTime, parseCron } from "@octoforge/scheduler";
import { validateWorkflowDefinition } from "@octoforge/workflow";

const VERSION = "1.2.0";

function printHelp(): void {
  process.stdout.write(
    `\nOctoForge CLI v${VERSION}\n\nUsage:\n  octoforge create <name>   Create a GitHub App automation project\n  octoforge dev             Run the project in development mode\n  octoforge start           Run the built application\n  octoforge doctor          Check local prerequisites and credentials\n  octoforge manifest        Write a GitHub App manifest template\n  octoforge plugin validate <file>      Validate a marketplace plugin entry\n  octoforge workflow validate <file>    Validate a workflow definition\n  octoforge schedule next <cron> [ISO]  Calculate the next UTC schedule time\n  octoforge marketplace verify <file> --public-key <pem>  Verify a signed registry\n  octoforge --version       Print the CLI version\n  octoforge --help          Show this help\n\n`
  );
}

function isErrno(error: unknown, code: string): boolean {
  return error !== null && typeof error === "object" && "code" in error && error.code === code;
}

async function createProject(name: string): Promise<void> {
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(name) || name === "." || name === "..") {
    throw new Error(
      "Project name must start with a letter or number and contain only letters, numbers, dots, underscores and hyphens."
    );
  }
  const target = resolve(process.cwd(), name);
  await mkdir(target).catch((error: unknown) => {
    if (isErrno(error, "EEXIST")) throw new Error(`Target already exists: ${target}`);
    throw error;
  });

  const files: Record<string, string> = {
    "package.json":
      JSON.stringify(
        {
          name,
          private: true,
          type: "module",
          engines: { node: ">=24.0.0" },
          scripts: {
            dev: "node --env-file-if-exists=.env --import tsx src/index.ts",
            build: "tsc -b",
            start: "node --env-file-if-exists=.env dist/index.js",
            typecheck: "tsc -b --pretty"
          },
          dependencies: {
            "@octoforge/adapter-node": "^1.2.0",
            "@octoforge/core": "^1.2.0",
            "@octoforge/github": "^1.2.0",
            "@octoforge/queue": "^1.2.0",
            "@octoforge/webhooks": "^1.2.0"
          },
          devDependencies: { "@types/node": "^26.6.12", tsx: "^4.20.6", typescript: "^7.1.2" }
        },
        null,
        2
      ) + "\n",
    "tsconfig.json":
      JSON.stringify(
        {
          compilerOptions: {
            target: "ES2024",
            lib: ["ES2024"],
            module: "NodeNext",
            moduleResolution: "NodeNext",
            strict: true,
            noImplicitOverride: true,
            noFallthroughCasesInSwitch: true,
            noPropertyAccessFromIndexSignature: true,
            noUncheckedIndexedAccess: true,
            exactOptionalPropertyTypes: true,
            esModuleInterop: true,
            forceConsistentCasingInFileNames: true,
            skipLibCheck: true,
            declaration: true,
            sourceMap: true,
            composite: true,
            incremental: true,
            types: ["node"],
            outDir: "dist",
            rootDir: "src",
            noEmitOnError: true
          },
          include: ["src/**/*.ts"]
        },
        null,
        2
      ) + "\n",
    ".env.example":
      "GITHUB_APP_ID=\nGITHUB_PRIVATE_KEY_PATH=./private-key.pem\nGITHUB_WEBHOOK_SECRET=\nDATABASE_URL=postgres://postgres:postgres@localhost:5432/octoforge\nHOST=127.0.0.1\nPORT=3000\nWEBHOOK_PATH=/webhooks/github\nLOG_LEVEL=info\n",
    ".gitignore": "node_modules/\ndist/\n.env\nprivate-key*.pem\n*.log\ncoverage/\n",
    ".github/octoforge.yml": "version: 1\nplugins: {}\n",
    "src/index.ts": `import { readFile } from "node:fs/promises";
import { Application, createConsoleLogger } from "@octoforge/core";
import { createInstallationClientFactory, type InstallationOctokit } from "@octoforge/github";
import { createWebhookReceiver } from "@octoforge/webhooks";
import { createPostgresQueue, createWorker } from "@octoforge/queue";
import { closeServer, createNodeServer, listen } from "@octoforge/adapter-node";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error("Missing required environment variable: " + name);
  return value;
}

const appId = Number(required("GITHUB_APP_ID"));
if (!Number.isSafeInteger(appId) || appId <= 0) throw new Error("GITHUB_APP_ID must be a positive integer");
const privateKey = await readFile(required("GITHUB_PRIVATE_KEY_PATH"), "utf8");
const logger = createConsoleLogger((process.env["LOG_LEVEL"] as "debug" | "info" | "warn" | "error" | undefined) ?? "info");
const app = new Application<InstallationOctokit>({
  requiredPermissions: { issues: "write" },
  octokitFactory: createInstallationClientFactory({ appId, privateKey }),
  logger
});

app.on("issues.opened", async (context) => {
  if (!context.octokit) throw new Error("Issue event is missing its GitHub App installation context");
  const { repository, issue } = context.payload;
  await context.octokit.rest.issues.createComment({
    owner: repository.owner.login,
    repo: repository.name,
    issue_number: issue.number,
    body: "Thanks for opening this issue! The OctoForge app has received it."
  });
});

const queue = createPostgresQueue(required("DATABASE_URL"), {
  onPoolError: (error) => logger.error("PostgreSQL pool emitted an idle-client error", { errorName: error.name })
});
await queue.migrate();
const receiver = createWebhookReceiver({ secret: required("GITHUB_WEBHOOK_SECRET"), queue });
const server = createNodeServer({
  receiver,
  webhookPath: process.env["WEBHOOK_PATH"] ?? "/webhooks/github",
  logger,
  readinessCheck: async () => { await queue.pool.query("SELECT 1"); return true; }
});
const port = Number(process.env["PORT"] ?? 3000);
if (!Number.isSafeInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be between 1 and 65535");
await listen(server, port, process.env["HOST"] ?? "127.0.0.1");
logger.info("OctoForge app listening", { port, webhookPath: process.env["WEBHOOK_PATH"] ?? "/webhooks/github" });

const controller = new AbortController();
let shuttingDown = false;
let closePromise: Promise<void> | undefined;
const shutdown = (): void => {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("Graceful shutdown requested");
  controller.abort();
  closePromise = closeServer(server);
};
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

try {
  await createWorker({ queue, receive: (envelope) => app.receive(envelope), logger, concurrency: 2 }).run(controller.signal);
} finally {
  await (closePromise ?? closeServer(server));
  await queue.close();
  logger.info("OctoForge app stopped");
}
`,
    "README.md": `# ${name}\n\nA GitHub App built with OctoForge 1.2.0.\n\n## Requirements\n\n- Node.js 24 or newer\n- PostgreSQL 14 or newer\n- A GitHub App ID, private key and webhook secret\n\n## Run locally\n\n1. Create and install a GitHub App. Subscribe to Issues and grant Issues: write plus Metadata: read.\n2. Copy .env.example to .env and set all values.\n3. Place your GitHub App private key at the configured path.\n4. Start PostgreSQL (see the OctoForge repository's docker-compose.yml).\n5. Run npm install, npm run dev.\n6. Expose the local port through an HTTPS tunnel and set the App webhook URL to /webhooks/github.\n\nThis starter always uses PostgreSQL; it does not silently fall back to an in-memory queue. Webhook processing is at-least-once, so make handlers idempotent.\n`,
    "SECURITY.md":
      "# Security\n\nNever commit .env files, GitHub App private keys or webhook secrets. Use HTTPS ingress, least-privilege App permissions, database backups and a secret manager in production. Plugins run in-process with the App's privileges; load trusted code only. See the OctoForge security documentation.\n"
  };

  try {
    for (const [relative, content] of Object.entries(files)) {
      const path = resolve(target, relative);
      const parent = resolve(path, "..");
      await mkdir(parent, { recursive: true });
      await writeFile(path, content, { flag: "wx" });
    }
  } catch (error) {
    await rm(target, { recursive: true, force: true });
    throw error;
  }
  process.stdout.write(
    `Created ${name}.\nNext: cd ${name} && cp .env.example .env && npm install && npm run dev\n`
  );
}

async function doctor(): Promise<void> {
  const major = Number(process.versions.node.split(".")[0]);
  const nodeOk = Number.isSafeInteger(major) && major >= 24;
  const appId = Number(process.env["GITHUB_APP_ID"]);
  const appIdOk = Number.isSafeInteger(appId) && appId > 0;
  const webhookSecretOk = Boolean(process.env["GITHUB_WEBHOOK_SECRET"]);
  let databaseUrlOk = false;
  try {
    const parsed = new URL(process.env["DATABASE_URL"] ?? "");
    databaseUrlOk = parsed.protocol === "postgres:" || parsed.protocol === "postgresql:";
  } catch {
    databaseUrlOk = false;
  }
  let privateKeyOk = false;
  const privateKeyPath = process.env["GITHUB_PRIVATE_KEY_PATH"];
  if (privateKeyPath) {
    try {
      const pem = await readFile(resolve(process.cwd(), privateKeyPath), "utf8");
      const key = createPrivateKey(pem);
      privateKeyOk =
        key.asymmetricKeyType === "rsa" && (key.asymmetricKeyDetails?.modulusLength ?? 0) >= 2048;
    } catch {
      privateKeyOk = false;
    }
  }
  const checks = [
    ["Node.js >=24", nodeOk],
    ["GITHUB_APP_ID is a positive integer", appIdOk],
    ["GITHUB_PRIVATE_KEY_PATH points to a valid RSA PEM key", privateKeyOk],
    ["GITHUB_WEBHOOK_SECRET is configured", webhookSecretOk],
    ["DATABASE_URL is a PostgreSQL URL", databaseUrlOk]
  ] as const;
  for (const [name, ok] of checks)
    process.stdout.write(`${ok ? "[ok]" : "[missing/invalid]"} ${name}\n`);
  if (checks.some(([, ok]) => !ok)) process.exitCode = 1;
}

async function writeManifest(): Promise<void> {
  const path = resolve(process.cwd(), "github-app-manifest.json");
  const manifest = {
    name: "OctoForge Automation",
    url: "https://example.com",
    hook_attributes: { url: "https://example.com/webhooks/github", active: true },
    redirect_url: "https://example.com/setup/callback",
    public: false,
    default_permissions: { issues: "write", metadata: "read" },
    default_events: ["issues"]
  };
  await writeFile(path, `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx" });
  process.stdout.write(
    `Wrote ${path}. Replace example.com URLs and review permissions before creating the App.\n`
  );
}

async function runDev(): Promise<void> {
  await new Promise<void>((resolvePromise, rejectPromise) => {
    const child = spawn(
      process.execPath,
      ["--env-file-if-exists=.env", "--import", "tsx", "src/index.ts"],
      { stdio: "inherit" }
    );
    const forward = (signal: NodeJS.Signals): void => {
      if (!child.killed) child.kill(signal);
    };
    const onSigint = (): void => forward("SIGINT");
    const onSigterm = (): void => forward("SIGTERM");
    process.once("SIGINT", onSigint);
    process.once("SIGTERM", onSigterm);
    child.once("error", (error) => rejectPromise(error));
    child.once("close", (code, signal) => {
      process.off("SIGINT", onSigint);
      process.off("SIGTERM", onSigterm);
      if (signal) process.exitCode = 1;
      else process.exitCode = code ?? 1;
      resolvePromise();
    });
  });
}

async function validatePluginFile(path: string): Promise<void> {
  const parsed = JSON.parse(await readFile(resolve(process.cwd(), path), "utf8")) as unknown;
  const plugin = validateMarketplacePlugin(parsed);
  process.stdout.write(`Valid plugin: ${plugin.name}@${plugin.version} (${plugin.publisher.id})\n`);
}

async function validateWorkflowFile(path: string): Promise<void> {
  const parsed = JSON.parse(await readFile(resolve(process.cwd(), path), "utf8")) as Parameters<
    typeof validateWorkflowDefinition
  >[0];
  validateWorkflowDefinition(parsed);
  process.stdout.write(
    `Valid workflow: ${parsed.id}@${parsed.version} (${parsed.steps.length} steps)\n`
  );
}

async function verifyMarketplaceFile(path: string, keyPath: string): Promise<void> {
  const [raw, key] = await Promise.all([
    readFile(resolve(process.cwd(), path), "utf8"),
    readFile(resolve(process.cwd(), keyPath), "utf8")
  ]);
  const verified = verifyRegistryEnvelope(JSON.parse(raw) as unknown, key);
  process.stdout.write(
    `Verified registry key ${verified.keyId}: ${verified.payload.plugins.length} plugins, SHA-256 ${verified.payloadSha256}\n`
  );
}

async function main(): Promise<void> {
  try {
    process.loadEnvFile(".env");
  } catch (error) {
    if (!isErrno(error, "ENOENT")) throw error;
  }
  const [command, ...args] = process.argv.slice(2);
  switch (command) {
    case "--help":
    case "-h":
    case undefined:
      printHelp();
      return;
    case "--version":
    case "-v":
      process.stdout.write(`${VERSION}\n`);
      return;
    case "create":
      if (!args[0]) throw new Error("Usage: octoforge create <name>");
      await createProject(args[0]);
      return;
    case "doctor":
      await doctor();
      return;
    case "manifest":
      await writeManifest();
      return;
    case "plugin":
      if (args[0] !== "validate" || !args[1])
        throw new Error("Usage: octoforge plugin validate <manifest.json>");
      await validatePluginFile(args[1]);
      return;
    case "workflow":
      if (args[0] !== "validate" || !args[1])
        throw new Error("Usage: octoforge workflow validate <workflow.json>");
      await validateWorkflowFile(args[1]);
      return;
    case "schedule": {
      if (args[0] !== "next" || !args[1])
        throw new Error('Usage: octoforge schedule next "<cron>" [after-ISO]');
      parseCron(args[1]);
      const after = args[2] ? new Date(args[2]) : new Date();
      if (!Number.isFinite(after.getTime())) throw new Error("Invalid reference timestamp");
      process.stdout.write(`${nextCronTime(args[1], after).toISOString()}\n`);
      return;
    }
    case "marketplace": {
      if (args[0] !== "verify" || !args[1] || args[2] !== "--public-key" || !args[3])
        throw new Error(
          "Usage: octoforge marketplace verify <registry-envelope.json> --public-key <public-key.pem>"
        );
      await verifyMarketplaceFile(args[1], args[3]);
      return;
    }
    case "dev":
      await runDev();
      return;
    case "start":
      await import(pathToFileURL(resolve(process.cwd(), "dist/index.js")).href);
      return;
    default:
      throw new Error(`Unknown command: ${command}. Run octoforge --help.`);
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
