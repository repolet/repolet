# Security Policy

## Supported releases

Security fixes are intended for the latest stable `1.x` release. Do not expose preview snapshots or development branches to untrusted webhook traffic.

## Reporting a vulnerability

Do not open a public issue for a suspected vulnerability. Use GitHub's private vulnerability reporting for the repository hosting this project, or contact the repository maintainers through the private security contact configured there. Include affected package/version, impact, reproduction steps and any relevant logs with secrets removed.

A security report should not include real GitHub App private keys, webhook secrets, personal access tokens, database passwords or unredacted user payloads.

## Deployment requirements

- Use HTTPS for public webhook ingress.
- Verify GitHub's `X-Hub-Signature-256` against the original raw request body.
- Keep App private keys, webhook secrets and database credentials in a secret manager or protected environment variables; never commit them.
- Use a dedicated GitHub App with least-privilege permissions and install it only on required repositories.
- Use a durable PostgreSQL queue for production; do not use `InMemoryQueue` in a multi-process or restartable deployment.
- Restrict database network access, encrypt storage/backups, patch PostgreSQL and define payload retention.
- Keep dependencies and Node.js runtime patched; review CI audit output before release.
- Load only trusted plugins. Plugins execute in-process with application privileges and are not a security sandbox.
- Treat webhook payloads and plugin configuration as untrusted input. Validate before using them in commands, paths, SQL, HTML or external systems.
- Make external side effects idempotent because event processing is at-least-once.
- Redact secrets and user data from application logs and traces.

## Known limitations

The project does not provide plugin process isolation, an admin dashboard, automatic secret rotation, automatic GitHub App permission consent, or exactly-once delivery of external side effects. Operators are responsible for durable storage, backup, retention and redelivery of requests that failed before queue acceptance.
