# Changelog

All notable changes to OctoForge are documented here.

## 1.0.0 — 2026-12-21

### Added

- Typed plugin runtime and event context with explicit GitHub permission declarations.
- GitHub App authentication and bounded installation-client cache through Octokit.
- HMAC-SHA256 webhook verification and bounded native HTTP ingress.
- PostgreSQL queue migrations, leases, retries, dead-letter recovery and bounded terminal-record pruning.
- In-memory development queue, worker pool, retry jitter and lease heartbeats.
- Versioned YAML configuration, CLI scaffolding/diagnostics and testing helpers.
- Auto-label plugin, example app, CI/release workflows, operational/security documentation.

### Changed

- Runtime baseline is Node.js 24+ with Node.js 24/26 CI targets.
- Public package metadata and APIs are versioned at 1.0.0.
- CI and release workflows require a committed pnpm lockfile and frozen installs.

### Release qualification

- This source snapshot was assembled in an environment without npm registry access. The lockfile is intentionally not fabricated. Complete dependency installation, lockfile generation, CI, PostgreSQL integration tests and security review before publishing or production deployment.
