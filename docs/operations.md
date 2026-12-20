# Operations and deployment

## Runtime topology

Run the webhook gateway and one or more worker processes against the same PostgreSQL database. The reference app runs gateway and worker in one Node.js process for simplicity. Larger deployments may separate these responsibilities, but the webhook process must enqueue durably before returning `2xx`.

```text
GitHub
  | HTTPS webhook
  v
Ingress / Node adapter -----> PostgreSQL delivery queue
                                  |
                                  v
                            Worker process(es)
                                  |
                                  v
                              Octokit API
```

## Environment

Required for the reference app:

- `GITHUB_APP_ID`: positive numeric App ID.
- `GITHUB_PRIVATE_KEY_PATH`: path to an RSA PEM private key.
- `GITHUB_WEBHOOK_SECRET`: same secret configured in App settings.
- `DATABASE_URL`: PostgreSQL connection string (mandatory in production).

Optional:

- `HOST` (default `127.0.0.1`), `PORT` (default `3000`).
- `WEBHOOK_PATH` (default `/webhooks/github`).
- `LOG_LEVEL` (`debug`, `info`, `warn`, `error`).
- `GITHUB_API_BASE_URL` for GitHub Enterprise Server when explicitly configured by the application.

Do not expose a local development listener directly to the internet. Use HTTPS ingress or a secure tunnel during development.

## Database

The example calls `PostgresQueue.migrate()` before starting the listener. In production, use a migration identity with DDL permission during deployment and a restricted runtime database role for the application where practical. Back up the database and test restore procedures.

Queue migrations are shipped in `@octoforge/queue/sql`. Keep them immutable after release. Add new numbered migrations rather than editing migrations that may already have been applied.

`pruneTerminalDeliveries({ completedBefore, deadBefore, limit })` deletes terminal rows in bounded batches. Schedule this method from a maintenance job. It never deletes pending or processing rows. Choose retention based on compliance, incident response and support needs.

## Webhook configuration

1. Set the App webhook URL to the public HTTPS endpoint plus `WEBHOOK_PATH`.
2. Set a high-entropy random webhook secret.
3. Subscribe to the events returned by `app.requiredWebhookEvents`. The example registers auto-label (needs `issues` and `pull_request`), PR-title validation (needs `pull_request`) and an installation-deletion cache eviction handler (needs `installation`).
4. Grant permissions returned by `app.requiredPermissions` plus any required base permissions such as Metadata read. With both bundled plugins enabled, this includes `Issues: write`, `Pull requests: write` and `Checks: write`.
5. Install the App on only the target repositories.

The framework does not use the GitHub App Manifest flow to create the App automatically. `octoforge manifest` writes an editable manifest template only. Review its event subscriptions and permissions against the handlers you actually enable.

## Reliability and redelivery

- HTTP ingress responds only after the queue accepts the delivery.
- If the database is unavailable before acceptance, the request fails and the delivery is not in the local queue. Alert on GitHub failed deliveries and redeliver from GitHub after restoring service.
- After queue acceptance, worker retries are bounded and exhausted jobs become dead letters. If a process repeatedly crashes after claiming a job, the expired final lease also moves the job to dead letter rather than permitting an unbounded crash/re-execution loop.
- Use `requeueDead(deliveryId)` after inspecting and correcting a dead-letter cause.
- If a process crashes while processing, an expired lease allows another worker to claim the delivery.
- An already-completed delivery ID is treated as a duplicate. The Postgres adapter allows a delivery ID in dead state to be redelivered/requeued.
- At-least-once processing means API side effects must be idempotent.

## Scaling

Scale worker concurrency after observing GitHub API rate limits, per-repository ordering needs and DB pool capacity. The default worker processes concurrently; it does not guarantee order between different deliveries. If a workflow requires per-installation or per-repository ordering, partition work or add an explicit keyed scheduler before increasing concurrency.

Use separate PostgreSQL connection pools per process. Avoid running schema migrations concurrently from every replica; the built-in advisory lock serializes migration application, but production deployment should still run migrations as a controlled release step.

## Health and observability

- `GET /healthz` checks process liveness.
- `GET /readyz` should check the dependencies needed to accept webhook work.
- Watch request `5xx`, failed signature counts, accepted/duplicate counts, queue age, attempts, dead-letter count, database pool exhaustion and GitHub API secondary/rate-limit responses.
- Include delivery ID and event name in correlation logs. Do not log full payloads or secrets.

The logger redacts common token patterns and secret-like keys; do not rely on it as a substitute for avoiding sensitive data in logs.

## Graceful shutdown

The process should stop accepting new webhook requests, stop new queue claims, allow in-flight handlers a bounded completion window, then close the HTTP server and DB pool. Set container termination grace periods accordingly. If a worker cannot finish before termination, its lease expires and another worker can retry it; side effects may be repeated.

## Container

`examples/hello-world/Dockerfile` demonstrates a monorepo-aware multi-stage build. Use a non-root runtime user, read-only filesystem where feasible, external secrets and an orchestrator-managed PostgreSQL service. Never include `.env` or PEM files in the build context.


## PostgreSQL integration test safety

The optional `OCTOFORGE_TEST_DATABASE_URL` integration suite **drops and recreates** the `octoforge_deliveries` and `octoforge_schema_migrations` tables. Use only a disposable, isolated test database whose database name contains `test` (for example, `octoforge_test`). The suite refuses a configured database name without that marker. Never point this variable at staging or production.


## Distributed workers and scheduler replicas

Run multiple worker processes against the same PostgreSQL queue. Claims use `FOR UPDATE SKIP LOCKED` and leases, so replicas can safely compete for pending deliveries without an external broker. Each process should have a unique worker identifier (generated by the worker runtime), bounded concurrency, a lease duration larger than expected processing latency, and alerting for expired leases/dead-letter growth. Scale webhook ingress separately from workers.

Run multiple scheduler replicas against the same `PostgresScheduleStore`; each due schedule is claimed with a row lease. The occurrence is inserted into the normal delivery queue with a deterministic ID before the schedule advances. Queue insertion is idempotent for that occurrence if a process crashes between those operations.
