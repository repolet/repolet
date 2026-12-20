# Security model

## Trust boundaries

- GitHub is an external webhook sender; validate every webhook signature.
- The network-facing HTTP adapter is untrusted until request signature and payload parsing succeed.
- The database stores webhook bodies and installation metadata; protect it as sensitive operational data.
- Plugins are trusted code and run with the app's process privileges.
- GitHub API calls are installation-scoped and subject to the permissions granted to that installation.

## Required controls

1. Verify `X-Hub-Signature-256` using HMAC-SHA256 over the original raw body.
2. Compare signatures with a constant-time comparison.
3. Enforce a body-size limit before JSON parsing.
4. Require delivery and event headers.
5. Deduplicate by `X-GitHub-Delivery` in durable storage.
6. Use GitHub App installation tokens, not a broad personal access token, for app automation.
7. Request only necessary repository/organization permissions.
8. Keep app private keys and webhook secrets out of source control and logs.
9. Use HTTPS in production.
10. Patch runtime and dependencies; run dependency/security scanning in CI.

## Important limitations

- Signature validation proves the request body was signed with the configured secret; it does not make a malicious authorized GitHub App administrator harmless.
- Delivery ID deduplication prevents multiple accepted queue rows for the same ID. It does not guarantee that a handler's external API side effect can never repeat after worker failure.
- Plugins are not sandboxed. Only load code from trusted maintainers and review dependencies. Do not offer arbitrary remote plugin installation in a shared process.
- The in-memory queue is not durable, is lost on restart and is not suitable for multiple production replicas.
- The PostgreSQL adapter currently stores the payload envelope as JSONB. Apply database access controls, backups and retention/deletion policies appropriate to your organization.

## Secrets

Use a secret manager/KMS where possible. Restrict private key file permissions, rotate keys when exposure is suspected, and support webhook secret rotation through coordinated GitHub configuration changes. Do not pass secrets in command-line arguments because process arguments may be visible to other local users.

## Reporting a vulnerability

Please follow [SECURITY.md](../SECURITY.md) and do not open a public issue containing exploit details.
