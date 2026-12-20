# OctoForge Hello World GitHub App

The v1.1 reference application demonstrates:

- GitHub App installation-scoped Octokit clients.
- `issues.opened` comment automation.
- The `@octoforge/plugin-auto-label` first-party plugin.
- The `@octoforge/plugin-pr-title` Conventional Commit validator and GitHub Check Runs.
- Installation deletion cache eviction.
- HMAC-verified webhook ingress.
- PostgreSQL durable queue and workers.
- Liveness/readiness endpoints and signal-driven shutdown.

From the monorepo root, install dependencies, build packages, start PostgreSQL with `docker compose up -d postgres`, copy `.env.example` to `.env`, set the GitHub App credentials, then run. Subscribe the App to `issues`, `pull_request` and `installation`, and grant `Issues: write`, `Pull requests: write`, `Checks: write` and `Metadata: read`.

```bash
pnpm --filter @octoforge/example-hello-world dev
```

The local `.env.example` contains development-only PostgreSQL credentials. Never use those credentials outside a local development environment. Production must use a managed secret store and restricted PostgreSQL account.
