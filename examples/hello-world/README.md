# OctoForge Hello World GitHub App

The reference application demonstrates:

- GitHub App installation-scoped Octokit clients.
- `issues.opened` comment automation.
- The `@octoforge/plugin-auto-label` first-party plugin.
- Installation deletion cache eviction.
- HMAC-verified webhook ingress.
- PostgreSQL durable queue and workers.
- Liveness/readiness endpoints and signal-driven shutdown.

From the monorepo root, install dependencies, build packages, start PostgreSQL with `docker compose up -d postgres`, copy `.env.example` to `.env`, set the GitHub App credentials, then run:

```bash
pnpm --filter @octoforge/example-hello-world dev
```

The local `.env.example` contains development-only PostgreSQL credentials. Never use those credentials outside a local development environment. Production must use a managed secret store and restricted PostgreSQL account.
