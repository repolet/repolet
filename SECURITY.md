# Security Policy

## Supported versions

The `0.x` line is under active development. Security fixes are applied to the current development branch; there is no compatibility or support guarantee for older pre-1.0 releases.

## Reporting a vulnerability

Please do not disclose security vulnerabilities in public issues or discussions. Use GitHub's **Report a vulnerability** / private security advisory feature for this repository, if enabled. Include affected package/version, impact, reproduction steps and any suggested mitigation. Do not include live credentials or private user data.

We will acknowledge reports, investigate and coordinate a fix and disclosure. This project is not yet operated as a commercial security-response service and does not promise a specific response SLA.

## Security expectations

Webhook signature verification, installation-scoped authentication, least-privilege permissions, secret hygiene and idempotent handlers are required for production deployments. See [docs/security.md](docs/security.md).
