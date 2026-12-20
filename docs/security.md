# Security model

## Trust boundaries

1. **Public ingress** — all request headers, bytes and payload fields are untrusted until signature verification and parsing complete.
2. **GitHub App identity** — an RSA private key creates App identity; installation tokens scope API access to installations. Keep the key private and rotate it through GitHub App settings when exposed.
3. **Plugin code** — trusted code only. Plugins share the process, memory, secrets, Octokit clients and OS permissions of the host application.
4. **Repository configuration** — configuration is versioned and structurally validated, but plugin-specific values still require plugin validation. Treat repository settings as untrusted.
5. **Queue/database** — payloads are persisted and may contain user-generated content. Restrict access, encrypt storage/backups and apply retention.

## Webhook verification

The receiver verifies the `sha256=<hex>` `X-Hub-Signature-256` header using HMAC-SHA256 and a constant-time comparison. Verification must use exactly the bytes received by the HTTP server. Never parse and reserialize JSON before verifying the signature. Reject missing/malformed signatures, invalid UTF-8/JSON, invalid delivery IDs, unsupported content types and payloads over the configured limit.

## Permissions

Declare the minimum GitHub App permissions required by each plugin in its manifest and direct application handlers in `ApplicationOptions.requiredPermissions` or `app.requirePermissions()`. Subscribe only to required webhook events. The framework aggregates declarations but cannot inspect arbitrary Octokit calls or grant permissions itself. Confirm effective installation permissions in GitHub App settings and handle permission changes/reinstallation operationally.

## Processing guarantees

The durable queue deduplicates webhook delivery IDs and uses expiring leases. Workers retry failed handlers with bounded exponential backoff and can move exhausted jobs to a dead-letter state. This is at-least-once processing. A worker may complete a remote API call and crash before the database acknowledgement; idempotency keys, state checks or compare-before-write operations are required for side effects.

A request that fails before queue acceptance is not in the local queue. Configure alerts on failed GitHub deliveries and provide an operator redelivery procedure.

## Secrets and logs

Do not place credentials in repository YAML. Supply them from a secret manager or environment. The structured logger redacts common GitHub token forms, bearer credentials, private keys and secret-like field names, but redaction is defense-in-depth, not a guarantee. Avoid logging full webhook payloads, request headers, environment variables or raw exception objects.

## Production checklist

- [ ] HTTPS reverse proxy with current TLS configuration.
- [ ] Strong random webhook secret and protected RSA private key.
- [ ] GitHub App has only required permissions/events.
- [ ] PostgreSQL is private-network only and backed up.
- [ ] Durable queue migration applied before traffic is enabled.
- [ ] Payload retention and deletion policy configured.
- [ ] Worker concurrency and retry policy sized for API rate limits.
- [ ] Alerts for failed deliveries, queue age, dead letters and database readiness.
- [ ] Plugin dependencies reviewed and plugins trusted.
- [ ] Idempotency strategy documented for every external side effect.
- [ ] Lockfile committed; CI, tests, audit and staging smoke tests pass.
