# Operations and deployment

## GitHub App setup

1. Create a GitHub App in the account settings where it should live.
2. Set the webhook URL to `https://YOUR_HOST/webhooks/github`.
3. Generate a webhook secret and a private key.
4. Subscribe only to the events your installed plugins need (for the hello-world example, subscribe to **Issues**).
5. Grant only the permissions required by the app. The example that comments on issues needs Issues: write and Metadata: read.
6. Install the app on a test repository.
7. Store the App ID, private key and webhook secret in a secret manager/environment; never commit them.

The example's `issues.opened` handler needs the issue write permission. If a required permission is missing or an event is not subscribed, the corresponding function will not work even though the TypeScript compiles.

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `GITHUB_APP_ID` | Yes | Numeric GitHub App ID |
| `GITHUB_PRIVATE_KEY_PATH` | Yes in example | Path to PEM private key |
| `GITHUB_WEBHOOK_SECRET` | Yes | HMAC secret used to validate webhook bodies |
| `DATABASE_URL` | Production | PostgreSQL connection string |
| `HOST` | No | Bind address; default `127.0.0.1` |
| `PORT` | No | HTTP port; default `3000` |
| `WEBHOOK_PATH` | No | Webhook path; default `/webhooks/github` |
| `LOG_LEVEL` | No | `debug`, `info`, `warn` or `error` |

Use a secret manager or injected environment variables in production. The `.env` file is a local development convenience only.

## PostgreSQL queue

The queue creates the required table and indexes when `PostgresQueue.migrate()` runs. In a controlled production environment, prefer running the SQL migration as a separate deployment step and restrict runtime credentials to the necessary table operations.

The claim operation uses PostgreSQL row locking and expiring leases. Workers automatically renew their lease while a handler is running. Keep webhook handlers bounded and delegate very long work to dedicated jobs; tune `leaseMs` to match expected process/network pauses.

## GitHub delivery failures and recovery

The queue can retry only deliveries that were durably accepted by this application. If the database is unavailable before the webhook row is committed, the receiver returns a 5xx and the delivery is not stored locally. GitHub does not automatically retry failed webhook deliveries indefinitely. Monitor the App's webhook delivery page and use GitHub's delivery redelivery control/API to resend failed deliveries after the dependency is healthy. Record and alert on the affected delivery IDs. Do not confuse this ingress recovery with the worker retry policy, which applies only after a delivery has been persisted.

## Horizontal scaling

Multiple application instances can share the same PostgreSQL queue. Each instance may run one or more workers. Use separate worker IDs (the built-in worker creates unique IDs), monitor queue age, and size concurrency against GitHub rate limits and database capacity.

Ordering is not guaranteed across workers. If ordering matters for a repository or installation, introduce a partition/keyed queue strategy and test its throughput and starvation characteristics.

## Health checks

- `GET /healthz`: process is serving HTTP.
- `GET /readyz`: readiness callback; configure it to verify database and required dependencies.

A liveness check should not fail only because a downstream optional API is temporarily unavailable. A readiness check should fail when the process cannot safely accept work.

## Reverse proxy

Terminate TLS at a trusted load balancer or reverse proxy. Preserve request bodies byte-for-byte and forward `X-Hub-Signature-256`, `X-GitHub-Event`, and `X-GitHub-Delivery`. Do not parse and re-serialize JSON before signature verification. Restrict access to the webhook endpoint where practical, but do not rely on source IP allowlists instead of signature verification.

## Shutdown

On SIGINT/SIGTERM, stop accepting new HTTP requests, abort worker polling, let in-flight handlers settle, and close the queue/database pool. The sample performs a basic graceful shutdown; production orchestration should configure a termination grace period longer than the expected in-flight work window.

## Monitoring

Alert on:

- sustained queue age growth;
- dead-letter jobs;
- repeated signature failures;
- elevated handler failure/retry rates;
- database pool exhaustion;
- GitHub API rate-limit exhaustion;
- webhook endpoint 5xx responses.

Do not log private keys, installation access tokens, webhook secrets or complete payloads by default.
