# @octoforge/scheduler

UTC cron scheduler with memory and PostgreSQL lease stores. A scheduler emits normal `EventEnvelope` records into an OctoForge `DeliveryQueue`; workflow handlers therefore reuse the same retry, idempotency and worker infrastructure.

## Cron syntax

Five fields: `minute hour day-of-month month day-of-week`. Supports lists, ranges and steps. Day-of-month/day-of-week use standard cron OR semantics when both are restricted. Weekday is `0` for Sunday. All calculations use UTC; named time zones and DST-aware wall-clock schedules are intentionally not supported in 1.2.

## Distributed mode

Run `PostgresScheduleStore` with the same database on every scheduler replica. Due rows are leased using `FOR UPDATE SKIP LOCKED`; the stable occurrence ID is `schedule:<id>:<scheduledAt>`, making queue insertion idempotent if a scheduler crashes after enqueue but before acknowledging the schedule. Run `migrate()` before starting replicas.
