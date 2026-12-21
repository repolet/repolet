# OctoForge

**OctoForge is a typed, plugin-first TypeScript framework for building GitHub Apps and reliable repository automation.**

It provides a small application runtime, GitHub App authentication through Octokit, signed webhook ingress, PostgreSQL-backed delivery processing, a Node.js HTTP adapter, configuration loading, a CLI, testing helpers, and first-party automation plugins.

> **Release:** `1.2.0` source candidate. This release adds a signed plugin-registry verifier, UTC scheduling with PostgreSQL leases, a typed workflow engine, a protected delivery replay dashboard and validation commands in the CLI. Before publishing or deploying this repository, generate and commit `pnpm-lock.yaml`, run the full CI workflow on Node.js 24 and 26, and complete the deployment/security checklist. This execution environment cannot reach the npm registry, so a real dependency installation and lockfile resolution could not be performed here.

## Guarantees and non-guarantees

- Webhooks are authenticated using GitHub's `X-Hub-Signature-256` HMAC-SHA256 signature over the original request bytes.
- A webhook is acknowledged only after the queue adapter reports durable acceptance. The PostgreSQL adapter uses a unique delivery ID and transactional migrations.
- Processing is **at least once**. A process can perform a GitHub API side effect and crash before queue acknowledgement. Handlers must be idempotent; the framework does not promise exactly-once external side effects.
- The PostgreSQL adapter is the supported durable multi-process queue. The in-memory adapter is for local development and tests only.
- Plugins execute in-process with the application's privileges. Only trusted plugin code may be loaded.
- GitHub App permissions are declared by the application and plugin manifests. The framework aggregates requirements; the app owner must grant the permissions and subscribe to the events in GitHub App settings.

## Requirements

- Node.js **24 or 26** (Node.js 24+ is the package engine range).
- pnpm **12.30.1** (pinned by `packageManager`).
- PostgreSQL **14+** for durable queueing.
- A GitHub App with an App ID, RSA private key and webhook secret.

## Quick start

```bash
npm install --global pnpm@12.30.1
pnpm install
pnpm build
pnpm test
```

The first `pnpm install` generates `pnpm-lock.yaml`. Commit that file. CI and release workflows intentionally require a committed lockfile and use `pnpm install --frozen-lockfile`.

Start PostgreSQL for local development:

```bash
docker compose up -d postgres
```

Configure the example:

```bash
cp examples/hello-world/.env.example examples/hello-world/.env
# Set GITHUB_APP_ID, GITHUB_PRIVATE_KEY_PATH and GITHUB_WEBHOOK_SECRET.
# DATABASE_URL defaults to the local Docker Compose database.
```

Run the example:

```bash
pnpm --filter @octoforge/example-hello-world dev
```

Expose the local server through an HTTPS tunnel, then set your GitHub App webhook URL to `https://<public-host>/webhooks/github`.

## Create a new app

```bash
pnpm --filter @octoforge/cli build
node packages/cli/dist/index.js create my-github-app
cd my-github-app
cp .env.example .env
npm install
npm run dev
```

The generated app uses PostgreSQL and does not silently fall back to volatile in-memory processing. The generated package uses published `@octoforge/*` versions, so create it after the framework packages are published or configure your own workspace/registry while developing locally.

## Minimal app

```ts
import { Application, createConsoleLogger } from "@octoforge/core";
import { createInstallationClientFactory, type InstallationOctokit } from "@octoforge/github";

const app = new Application<InstallationOctokit>({
  requiredPermissions: { issues: "write" },
  octokitFactory: createInstallationClientFactory({
    appId: Number(process.env.GITHUB_APP_ID),
    privateKey: process.env.GITHUB_PRIVATE_KEY!
  }),
  logger: createConsoleLogger("info")
});

app.on("issues.opened", async (context) => {
  if (!context.octokit) throw new Error("Missing GitHub installation context");

  await context.octokit.rest.issues.createComment({
    owner: context.payload.repository.owner.login,
    repo: context.payload.repository.name,
    issue_number: context.payload.issue.number,
    body: "Thanks for opening this issue!"
  });
});

console.log(app.requiredWebhookEvents); // ["issues"]
console.log(app.requiredPermissions); // { issues: "write" }
```

Direct application handlers must declare the GitHub permissions they use with `requiredPermissions` or `app.requirePermissions()`. Plugin permissions are aggregated from each plugin's manifest. This is explicit by design; permissions cannot be safely inferred from arbitrary Octokit calls.

## Plugin

```ts
import { definePlugin } from "@octoforge/core";
import type { InstallationOctokit } from "@octoforge/github";

export const welcomePlugin = definePlugin<InstallationOctokit>({
  manifest: {
    name: "welcome",
    version: "1.2.0",
    events: ["issues.opened"],
    permissions: { issues: "write" }
  },
  setup(app) {
    app.on("issues.opened", async (context) => {
      if (!context.octokit) throw new Error("Missing installation client");
      await context.octokit.rest.issues.createComment({
        owner: context.payload.repository.owner.login,
        repo: context.payload.repository.name,
        issue_number: context.payload.issue.number,
        body: "Welcome!"
      });
    });
  }
});
```

Register plugins before starting the HTTP server or worker:

```ts
await app.register(welcomePlugin);
```

Action-aware subscriptions and repository filters are available in v1.1:

```ts
app.on(
  "issues",
  async (context) => {
    // Receives all issues actions, but this handler runs only for opened issues
    // in the explicitly listed repositories.
  },
  {
    actions: ["opened"],
    repositories: ["acme/api", "acme/web"]
  }
);
```

A plugin may register handlers only for events declared in its manifest. A plugin declaring a base event such as `issues` may register action-specific handlers under it. Plugin middleware is scoped to the manifest's events; application middleware registered outside plugin setup is global. See [event routing and filters](docs/event-routing.md) for base-event routing and handler filters, and [the v1.1 migration guide](docs/migration-v1.1.md) for upgrade notes.

## Packages

| Package                        | Purpose                                                                                         |
| ------------------------------ | ----------------------------------------------------------------------------------------------- |
| `@octoforge/core`              | App lifecycle, typed events, plugin registration, middleware, logger and errors                 |
| `@octoforge/github`            | GitHub App authentication, installation Octokit clients and permission checks                   |
| `@octoforge/webhooks`          | HMAC signature validation, payload normalization and durable queue handoff                      |
| `@octoforge/queue`             | In-memory/PostgreSQL queue, transactional migrations, worker pool and retries                   |
| `@octoforge/adapter-node`      | Native HTTP ingress, request limits, `/healthz`, `/readyz` and server lifecycle                 |
| `@octoforge/config`            | YAML parsing and versioned plugin configuration validation                                      |
| `@octoforge/testing`           | Test app, webhook fixtures and Octokit mock utilities                                           |
| `@octoforge/cli`               | Project scaffolding, local dev/start, diagnostics and manifest template                         |
| `@octoforge/plugin-auto-label` | First-party literal-match issue and pull-request label automation                               |
| `@octoforge/plugin-pr-title`   | Conventional Commit PR title validation via GitHub Check Runs                                   |
| `@octoforge/marketplace`       | Ed25519-signed registry verification, metadata validation and publisher/permission trust policy |
| `@octoforge/scheduler`         | UTC cron scheduling with in-memory or distributed PostgreSQL leases                             |
| `@octoforge/workflow`          | Typed sequential workflows, action adapters, conditions, timeouts and retry policies            |
| `@octoforge/dashboard`         | Authenticated delivery inspection and dead-letter replay interface                              |

Each publishable package is independently versioned at `1.2.0` in this release candidate. The example app is private and is not published.

### PR title validation plugin

```ts
import { prTitlePlugin } from "@octoforge/plugin-pr-title";

await app.register(prTitlePlugin);
console.log(app.requiredPermissions); // includes { checks: "write" }
```

The plugin checks opened, edited and reopened pull requests and publishes a GitHub Check Run. The App needs the `pull_request` webhook and `Checks: write`. Configure branch protection independently if this check should block merging.

## Event delivery lifecycle

1. Node adapter accepts a `POST` to the configured webhook path and enforces the body size limit and JSON content type.
2. Webhook receiver verifies `X-Hub-Signature-256` against the raw body before parsing JSON.
3. Event name/action, delivery ID, installation ID and repository ID are normalized and validated.
4. Queue inserts the delivery. PostgreSQL uses a unique delivery ID; a repeated completed/pending delivery is acknowledged as a duplicate.
5. The HTTP adapter returns `202` only after queue acceptance. A duplicate already recorded by the queue returns `200`.
6. Worker leases a delivery, executes the registered event handlers, then acknowledges or schedules a retry/dead-letter transition.

GitHub expects webhook endpoints to respond promptly. Keep the HTTP request path limited to authentication, validation and durable acceptance; perform automation in workers. A failed request before durable acceptance is not recoverable by the worker. Operators must inspect and redeliver failed deliveries from GitHub when required.

## Operations

### Required GitHub App setup

For the Hello World app:

- Subscribe to the `issues`, `pull_request` and `installation` webhook events (the example uses installation deletion to evict its cached client).
- Grant `Issues: write`, `Pull requests: write`, `Checks: write` and the standard `Metadata: read` permission. The PR-title plugin publishes Check Runs for opened, edited and reopened pull requests.
- Install the App on only the repositories it needs.
- Configure the exact webhook URL and a randomly generated webhook secret.
- Use the App's RSA private key; do not use a personal access token as the app's default identity.

`app.requiredWebhookEvents` and `app.requiredPermissions` help audit the app configuration, but they do not create or grant those settings automatically.

### Environment

See [`examples/hello-world/.env.example`](examples/hello-world/.env.example). Never commit `.env`, PEM files, webhook secrets, database credentials or production tokens.

### Health checks

- `GET /healthz`: process liveness only.
- `GET /readyz`: invokes the optional readiness callback; wire it to database/queue dependencies.
- Webhook path defaults to `POST /webhooks/github`.

### Retention

The PostgreSQL queue exposes `pruneTerminalDeliveries()` for bounded deletion of old completed/dead deliveries. Schedule it according to your privacy policy and operational retention requirements. Back up the database, encrypt storage and restrict access: webhook payloads can contain user-generated content and personal information.

### Graceful shutdown

Stop accepting new requests, abort worker polling, let in-flight handlers finish within your platform's termination grace period, and close the queue/database pool. The sample app demonstrates signal handling; production orchestrators should set a sufficient termination grace period.

## Development

```bash
pnpm clean
pnpm build
pnpm test
pnpm lint
pnpm format:check
pnpm verify:packages
```

`pnpm verify` runs the release-gate build, tests, lint and package metadata checks. `pnpm format:check` is an additional formatting check. The GitHub Actions workflow also runs the package audit. `pnpm-lock.yaml` is a required release artifact and must be committed before CI/release can pass.

## Known boundaries

- Node.js ESM is the supported runtime; CommonJS is not exported.
- PostgreSQL is the supported durable queue and distributed scheduler adapter; Redis, SQLite and hosted queue services are not included. The replay dashboard is an embedded operational UI, not a full hosted control plane.
- In-memory queue is single-process and volatile.
- Processing is at-least-once; GitHub side effects are not exactly-once.
- Plugins are trusted in-process code. Marketplace signatures verify catalog integrity, but the SDK does not install or sandbox plugin archives.
- The CLI creates a project but does not create, register, install or configure a GitHub App automatically.
- Repository configuration is loaded by the app; plugin-specific schema and policy remain the plugin author's responsibility.
- This repository snapshot was assembled without registry connectivity. Dependency resolution, full compilation, full Vitest execution, PostgreSQL integration tests and security review must complete in CI/staging before production sign-off.

## Security and support

See [event routing and filters](docs/event-routing.md) for base-event subscriptions, action filters and repository predicates.

Read [SECURITY.md](SECURITY.md) and [docs/security.md](docs/security.md) before deployment. Report vulnerabilities privately using the process in `SECURITY.md`.

## License

MIT. See [LICENSE](LICENSE).

## v1.2.0 platform capabilities

- **Plugin marketplace:** verify Ed25519-signed registry payloads; enforce publisher, permission and host policies. The SDK deliberately does not execute downloaded plugin archives.
- **Scheduled automation:** five-field UTC cron schedules, with in-memory and PostgreSQL lease stores. Multiple scheduler replicas coordinate through `FOR UPDATE SKIP LOCKED`.
- **Workflow engine:** typed action adapters, ordered steps, conditions, timeouts, bounded retries and execution-store abstraction.
- **Replay dashboard:** authenticated HTML/JSON delivery inspection and dead-letter replay; raw webhook payloads are never exposed.
- **Developer tooling:** `plugin validate`, `workflow validate`, `schedule next` and `marketplace verify` CLI commands.

See [marketplace](docs/marketplace.md), [scheduling](docs/scheduling.md), [workflows](docs/workflows.md), [replay dashboard](docs/replay-dashboard.md) and [migration to 1.2](docs/migration-v1.2.md).

## Documentation website

The OctoForge home, documentation hub and app showcase live in [`website/`](website/README.md). The site uses Eleventy and reads canonical Markdown from `docs/`. Start it with `pnpm site:dev`, build it with `pnpm site:build`, and deploy it to GitHub Pages using `.github/workflows/deploy-docs.yml`.

## OctoForge Console

The web console lives in [`apps/console/`](apps/console/README.md). It includes the dashboard workspace and a five-step GitHub App builder, plus views for installations, plugins, workflows, schedules, deliveries, replays, analytics and settings. Run it with `pnpm console:dev` and build it with `pnpm console:build`. The current console is a browser-side product shell: app drafts are local to the browser, operational tables are sample data, and production authentication, API persistence and GitHub manifest credential exchange must be connected to a trusted control-plane backend.
