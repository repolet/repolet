# Migrating to 1.2

All previously published packages remain API-compatible and are released at 1.2.0. Update all `@octoforge/*` dependencies together to avoid mismatched workspace types.

New optional packages: `@octoforge/marketplace`, `@octoforge/scheduler`, `@octoforge/workflow` and `@octoforge/dashboard`. Run `PostgresScheduleStore.migrate()` during deployment migrations. Existing webhook queue migrations are unchanged. Cron is UTC-only. Workflow deduplication defaults to process-local memory and must be replaced with a durable store for multi-replica execution.
