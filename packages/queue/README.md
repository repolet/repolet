# @octoforge/queue

Provides an in-memory development queue, a PostgreSQL durable queue and an at-least-once worker with lease heartbeats. Call `PostgresQueue.migrate()` before production use. The queue deduplicates `X-GitHub-Delivery` IDs and supports retry/dead-letter recovery. Handlers must be idempotent because external side effects cannot be committed atomically with queue acknowledgement.
