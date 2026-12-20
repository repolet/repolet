#!/usr/bin/env node
import { mkdir, writeFile, access, readFile } from "node:fs/promises";
import { constants } from "node:fs";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const VERSION = "0.1.0";

function printHelp(): void {
  process.stdout.write(`\nOctoForge CLI v${VERSION}\n\nUsage:\n  octoforge create <name>   Create a new GitHub App automation project\n  octoforge dev             Run src/index.ts with tsx\n  octoforge start           Run the built dist/index.js\n  octoforge doctor          Check local prerequisites and credentials\n  octoforge manifest        Write a GitHub App manifest template\n  octoforge --version       Print the CLI version\n  octoforge --help          Show this help\n\n`);
}

async function createProject(name: string): Promise<void> {
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(name)) throw new Error("Project name must contain only letters, numbers, dots, underscores and hyphens.");
  const target = resolve(process.cwd(), name);
  try {
    await access(target, constants.F_OK);
    throw new Error(`Target already exists: ${target}`);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Target already exists:")) throw error;
    if (error !== null && typeof error === "object" && "code" in error && error.code !== "ENOENT") throw error;
  }
  await mkdir(resolve(target, "src"), { recursive: true });
  await mkdir(resolve(target, ".github"), { recursive: true });
  const files: Record<string, string> = {
    "package.json": JSON.stringify({
      name, private: true, type: "module", engines: { node: ">=22.13.0" },
      scripts: { dev: "node --env-file-if-exists=.env --import tsx src/index.ts", build: "tsc -p tsconfig.json", start: "node --env-file-if-exists=.env dist/index.js" },
      dependencies: {
        "@octoforge/core": "^0.1.0", "@octoforge/github": "^0.1.0", "@octoforge/webhooks": "^0.1.0",
        "@octoforge/queue": "^0.1.0", "@octoforge/adapter-node": "^0.1.0"
      },
      devDependencies: { "@types/node": "^22.19.1", tsx: "^4.20.6", typescript: "^5.9.3" }
    }, null, 2) + "\n",
    "tsconfig.json": JSON.stringify({ compilerOptions: { target: "ES2022", module: "NodeNext", moduleResolution: "NodeNext", strict: true, outDir: "dist", rootDir: "src", types: ["node"], skipLibCheck: true }, include: ["src/**/*.ts"] }, null, 2) + "\n",
    ".env.example": "GITHUB_APP_ID=\nGITHUB_PRIVATE_KEY_PATH=./private-key.pem\nGITHUB_WEBHOOK_SECRET=\nHOST=127.0.0.1\nPORT=3000\n",
    ".gitignore": "node_modules/\ndist/\n.env\nprivate-key*.pem\n*.log\n",
    ".github/octoforge.yml": "version: 1\nplugins: {}\n",
    "src/index.ts": `import { readFile } from "node:fs/promises";\nimport { Application, createConsoleLogger } from "@octoforge/core";\nimport { createInstallationClientFactory, type InstallationOctokit } from "@octoforge/github";\nimport { createWebhookReceiver } from "@octoforge/webhooks";\nimport { InMemoryQueue, createWorker } from "@octoforge/queue";\nimport { createNodeServer, listen, closeServer } from "@octoforge/adapter-node";\n\nfunction required(name: string): string { const value = process.env[name]; if (!value) throw new Error("Missing required environment variable: " + name); return value; }\nconst appId = Number(required("GITHUB_APP_ID"));\nconst privateKey = await readFile(required("GITHUB_PRIVATE_KEY_PATH"), "utf8");\nconst logger = createConsoleLogger("info");\nconst app = new Application<InstallationOctokit>({ octokitFactory: createInstallationClientFactory({ appId, privateKey }), logger });\napp.on("issues.opened", async (context) => {\n  const payload = context.payload;\n  await context.octokit.rest.issues.createComment({ owner: payload.repository.owner.login, repo: payload.repository.name, issue_number: payload.issue.number, body: "Thanks for opening this issue!" });\n});\nconst queue = new InMemoryQueue();\nconst receiver = createWebhookReceiver({ secret: required("GITHUB_WEBHOOK_SECRET"), queue });\nconst server = createNodeServer({ receiver });\nawait listen(server, Number(process.env.PORT ?? 3000), process.env.HOST ?? "127.0.0.1");\nconst controller = new AbortController();\nconst shutdown = (): void => { controller.abort(); void closeServer(server); };\nprocess.once("SIGINT", shutdown); process.once("SIGTERM", shutdown);\nawait createWorker({ queue, receive: (envelope) => app.receive(envelope), logger }).run(controller.signal);\n`,
    "README.md": `# ${name}\n\nA GitHub App automation built with OctoForge.\n\n## Quick start\n\n1. Create a GitHub App and set its webhook URL to https://YOUR_HOST/webhooks/github.\n2. Copy .env.example to .env and add the App ID, private key path and webhook secret.\n3. Install dependencies with npm install.\n4. Run locally with npm run dev.\n\nThis starter uses an in-memory queue for local development. Replace it with PostgreSQL before production. Webhook processing is at-least-once; handlers must be idempotent.\n`
  };
  for (const [relative, content] of Object.entries(files)) await writeFile(resolve(target, relative), content, "utf8");
  process.stdout.write(`Created ${name}.\nNext: cd ${name} && cp .env.example .env && npm install && npm run dev\n`);
}

async function doctor(): Promise<void> {
  const [major, minor] = process.versions.node.split(".").map(Number);
  const nodeOk = (major ?? 0) > 22 || ((major ?? 0) === 22 && (minor ?? 0) >= 13);
  const appId = Number(process.env["GITHUB_APP_ID"]);
  const appIdOk = Number.isSafeInteger(appId) && appId > 0;
  const webhookSecretOk = Boolean(process.env["GITHUB_WEBHOOK_SECRET"]);
  let privateKeyOk = false;
  const privateKeyPath = process.env["GITHUB_PRIVATE_KEY_PATH"];
  if (privateKeyPath) {
    try {
      const privateKey = await readFile(resolve(process.cwd(), privateKeyPath), "utf8");
      privateKeyOk = privateKey.includes("BEGIN") && privateKey.includes("PRIVATE KEY");
    } catch {
      privateKeyOk = false;
    }
  }
  const checks = [
    ["Node.js >=22.13", nodeOk],
    ["GITHUB_APP_ID is a positive integer", appIdOk],
    ["GITHUB_PRIVATE_KEY_PATH points to a readable PEM private key", privateKeyOk],
    ["GITHUB_WEBHOOK_SECRET is configured", webhookSecretOk]
  ] as const;
  for (const [name, ok] of checks) process.stdout.write(`${ok ? "[ok]" : "[missing/invalid]"} ${name}\n`);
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
  process.stdout.write(`Wrote ${path}. Review permissions and URLs before creating the App.\n`);
}

async function main(): Promise<void> {
  try {
    process.loadEnvFile(".env");
  } catch (error) {
    if (!(error !== null && typeof error === "object" && "code" in error && error.code === "ENOENT")) throw error;
  }
  const [command, ...args] = process.argv.slice(2);
  switch (command) {
    case "--help": case "-h": case undefined: printHelp(); return;
    case "--version": case "-v": process.stdout.write(`${VERSION}\n`); return;
    case "create": if (!args[0]) throw new Error("Usage: octoforge create <name>"); await createProject(args[0]); return;
    case "doctor": await doctor(); return;
    case "manifest": await writeManifest(); return;
    case "dev": {
      const child = spawn(process.execPath, ["--env-file-if-exists=.env", "--import", "tsx", "src/index.ts"], { stdio: "inherit" });
      child.on("error", (error) => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
      child.on("exit", (code) => { process.exitCode = code ?? 1; });
      return;
    }
    case "start": await import(pathToFileURL(resolve(process.cwd(), "dist/index.js")).href); return;
    default: throw new Error(`Unknown command: ${command}. Run octoforge --help.`);
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
