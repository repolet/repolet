# Contributing

Thanks for contributing to OctoForge.

## Development setup

- Node.js 22.13+
- pnpm 10+
- PostgreSQL 14+ for queue integration tests or local durable runs

```bash
corepack enable
corepack prepare pnpm@10 --activate
pnpm install
pnpm build
pnpm test
```

## Pull requests

1. Open an issue for large changes so the public API impact can be discussed.
2. Keep core independent of HTTP and GitHub SDK dependencies.
3. Add or update tests for behavior changes.
4. Add a Changesets file for user-visible package changes.
5. Update documentation and examples when public APIs change.
6. Run `pnpm build`, `pnpm test`, `pnpm lint` and `pnpm format:check`.
7. Never commit credentials, private keys, access tokens or real webhook payloads containing private data.

## Coding conventions

- TypeScript ESM, strict mode.
- Prefer Node.js built-ins in core.
- Preserve installation isolation and least-privilege assumptions.
- Treat webhook handlers as at-least-once and document idempotency behavior.
- Avoid adding dependencies to `@octoforge/core`.
- Use named errors and actionable diagnostics.

## Commit messages

Use clear imperative messages, e.g. `feat(queue): add postgres lease recovery` or `fix(webhooks): reject malformed signatures`.
