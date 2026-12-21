# Changelog

## 1.2.0 - 2026-12-21

### Added

- Signed Ed25519 plugin registry verification, publisher allow-lists, permission policy and integrity metadata via `@octoforge/marketplace`.
- UTC five-field cron scheduler with in-memory and PostgreSQL lease stores via `@octoforge/scheduler`.
- Typed sequential workflow engine with action adapters, conditions, step timeouts, retries and in-process execution deduplication via `@octoforge/workflow`.
- Authenticated webhook delivery inspection and dead-letter replay HTML/API via `@octoforge/dashboard`.
- PostgreSQL and in-memory delivery inspection methods.
- CLI commands to validate plugin/workflow definitions, calculate schedule occurrences and verify signed marketplace registries.
- Cron calendar matching treats stepped day fields as restricted and calculates next occurrences from a single parsed expression.
- Scheduler polling backs off after store or enqueue failures to avoid tight error loops.

### Changed

- All published packages are versioned 1.2.0.
- Package verification now checks the expanded workspace.

### Compatibility

- Existing `Application`, webhook receiver and delivery queue APIs remain compatible. New package exports are additive.

### Limitations

- Cron schedules use UTC only; named time zones and DST policies are not included.
- The plugin marketplace verifies signed catalogs but intentionally does not download or execute untrusted plugin archives.
- Workflow execution deduplication is in-memory by default; multi-instance deployments must provide a durable `WorkflowExecutionStore`.
- Dashboard authentication and authorization are supplied by the host application/proxy; do not expose it directly to the public Internet.

## Documentation website (v1.2.0 home)

- Added an Eleventy-powered OctoForge home, documentation hub, developer guides and app showcase under `website/`.
- Added canonical docs synchronization from the root `docs/` directory, site search, responsive navigation and a GitHub Pages deployment workflow.
- Added first-party app detail pages, community submission guidance and site build commands.
