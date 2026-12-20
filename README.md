# OctoForge

**A typed, plugin-first framework for building GitHub Apps and automating repository workflows.**

OctoForge is a TypeScript/Node.js monorepo for webhook-driven GitHub Apps. It provides a small application runtime, GitHub App authentication through Octokit, signed webhook ingress, a delivery queue abstraction, a native Node.js HTTP adapter, configuration utilities, testing helpers, a CLI and an example application.

> **Project status:** early development / 0.1.0. The APIs and package boundaries are still stabilizing. Do not treat this pre-1.0 release as a security-reviewed replacement for an established production deployment without completing the checklist in [SECURITY.md](SECURITY.md).

## Design goals

- **Typed by default:** TypeScript event payloads and plugin contracts.
- **GitHub-native authentication:** GitHub App JWT and installation tokens are handled by Octokit's maintained authentication strategy.
- **Secure ingress:** HMAC-SHA256 signature verification over the raw request body.
- **Durable processing option:** PostgreSQL-backed queue for production; in-memory queue only for development and tests.
- **Composable runtime:** core does not depend on an HTTP framework or a GitHub SDK.
- **Observable operations:** structured logs, health/readiness endpoints, delivery IDs and retry tracking.
- **Explicit semantics:** processing is at-least-once, not exactly-once. External side-effect handlers must be idempotent.

## Requirements

- Node.js **22.13 or newer** (Node 24/26 LTS are also supported by the current toolchain).
- pnpm 10 or newer.
- PostgreSQL 14+ for durable production queueing.
- A GitHub App registration with a webhook secret, app ID and private key.

> **Lockfile note:** this source snapshot does not include a resolved `pnpm-lock.yaml` because the build environment could not reach the npm registry. The first `pnpm install` will generate it. Commit that lockfile and keep CI on frozen-lockfile mode before a production release.

## Repository layout

```text
octoforge/
├── packages/
│   ├── core/          # Application, event dispatch, plugins, contexts, logging
│   ├── github/        # Octokit GitHub App and installation clients, permissions
│   ├── webhooks/      # Signature verification and webhook ingestion
│   ├── queue/         # In-memory/PostgreSQL queue and worker
│   ├── adapter-node/  # Native Node HTTP server, health endpoints
│   ├── config/        # YAML loading and validation
│   ├── testing/      # Test app, webhook fixture and Octokit mock helpers
│   └── cli/           # octoforge create/dev/start/doctor/manifest
├── plugins/auto-label/ # First-party issue and PR labeling plugin
├── examples/hello-world/
├── docs/
└── .github/workflows/
```

## Quick start (monorepo)

```bash
corepack enable
corepack prepare pnpm@10.34.10 --activate
pnpm install
pnpm build
pnpm test
```

Start the example after creating a GitHub App and configuring its credentials:

```bash
cp examples/hello-world/.env.example examples/hello-world/.env
# Edit .env and add GITHUB_APP_ID, GITHUB_PRIVATE_KEY_PATH,
# GITHUB_WEBHOOK_SECRET and DATABASE_URL.
pnpm --filter @octoforge/example-hello-world dev
```

The example expects a PostgreSQL instance when `DATABASE_URL` is set. If `DATABASE_URL` is omitted outside production, it uses an in-memory queue and logs a warning. An in-memory queue loses queued events on process restart and is not safe for multi-process deployment.

## Create a new app

Once the CLI package is built and linked in the workspace:

```bash
pnpm --filter @octoforge/cli build
node packages/cli/dist/index.js create my-github-bot
cd my-github-bot
cp .env.example .env
npm install
npm run dev
```

The generated starter demonstrates the small application API. Before using it in production, replace the generated in-memory queue with the PostgreSQL adapter and follow [Operations](docs/operations.md).

## Minimal application

```ts
import { Application, createConsoleLogger } from "@octoforge/core";
import {
  createInstallationClientFactory,
  type InstallationOctokit
} from "@octoforge/github";

const app = new Application<InstallationOctokit>({
  octokitFactory: createInstallationClientFactory({
    appId: Number(process.env.GITHUB_APP_ID),
    privateKey: process.env.GITHUB_PRIVATE_KEY!
  }),
  logger: createConsoleLogger("info")
});

app.on("issues.opened", async ({ payload, octokit, log }) => {
  await octokit.rest.issues.createComment({
    owner: payload.repository.owner.login,
    repo: payload.repository.name,
    issue_number: payload.issue.number,
    body: "Thanks for opening this issue!"
  });
  log.info("Welcome comment posted");
});
```

Register plugins through `await app.register(plugin)`. The plugin manifest declares the event subscriptions and GitHub permissions required by that plugin. The runtime validates manifest shape and plugin name uniqueness, and exposes aggregate `app.requiredPermissions` and `app.requiredWebhookEvents` getters. Verifying the effective installation permission set against GitHub's live installation data remains an application bootstrap responsibility using `checkInstallationPermissions`.

## Webhook delivery semantics

1. The HTTP adapter reads the raw request body with a configurable size limit.
2. The webhook receiver verifies `X-Hub-Signature-256` using HMAC-SHA256 and a constant-time comparison.
3. Event name, action, delivery ID and payload are parsed and normalized.
4. The queue inserts the delivery ID with a uniqueness constraint.
5. The receiver responds with `202` for a new delivery or `200` for an already-accepted delivery.
6. A worker claims the delivery, runs the application handlers, then acknowledges or retries it.

The PostgreSQL queue uses an atomic `FOR UPDATE SKIP LOCKED` claim query and expiring worker leases. A crash after an external GitHub API call but before queue acknowledgement can cause a handler to run again. Use idempotent writes, stable operation keys, compare-before-write logic or GitHub API state checks. The framework does **not** claim exactly-once external side effects.

## Package overview

| Package | Purpose |
|---|---|
| `@octoforge/core` | App lifecycle, typed events, plugin registration, middleware, logger |
| `@octoforge/github` | Octokit App and installation clients; permission comparison |
| `@octoforge/webhooks` | Signature verification and durable queue handoff |
| `@octoforge/queue` | In-memory and PostgreSQL delivery queues; worker pool |
| `@octoforge/adapter-node` | HTTP ingress, `/healthz`, `/readyz`, graceful server close |
| `@octoforge/config` | YAML config parsing and structural validation |
| `@octoforge/testing` | Test application, webhook fixture and recording Octokit mock |
| `@octoforge/cli` | Project scaffolding and local developer commands |
| `@octoforge/plugin-auto-label` | First-party issue/PR auto-label plugin |

## Development commands

```bash
pnpm build          # Build all TypeScript project references
pnpm typecheck      # Type-check all projects
pnpm test           # Run Vitest suites
pnpm lint           # Run ESLint
pnpm format:check   # Check Prettier formatting
pnpm clean          # Remove generated output
```

## Documentation

- [Architecture and package boundaries](docs/architecture.md)
- [Plugin authoring](docs/plugin-authoring.md)
- [Operations and deployment](docs/operations.md)
- [Security model](docs/security.md)
- [Contributing](CONTRIBUTING.md)
- [Security reporting](SECURITY.md)

## Current limitations

- The public API is pre-1.0 and may change.
- The PostgreSQL queue is implemented; there is no built-in Redis or SQLite adapter yet.
- Failed deliveries that never reached durable storage require operator redelivery through GitHub; worker retries apply only after queue acceptance.
- The first-party plugin set is intentionally small.
- A plugin executes in-process with the app's privileges. Only install trusted code. Untrusted plugin isolation/marketplace execution is out of scope for 0.1.0.
- The CLI scaffolds a local starter; it does not create or install a GitHub App automatically.
- No dashboard, hosted control plane, automatic permission-consent flow or OAuth user-login flow is included.

## License

MIT. See [LICENSE](LICENSE).
