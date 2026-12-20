# Changelog

All notable changes to OctoForge are documented here.

## 1.1.0 — 2026-12-21

### Added
- Base-event subscriptions: `app.on("issues", handler)` now receives action-specific issues events.
- Event handler filters for exact GitHub actions, case-insensitive repository allow-lists and async application predicates.
- Plugin manifest scope validation permits narrow handlers under a declared base event while preventing broader undeclared subscriptions.
- New `@octoforge/plugin-pr-title` package validates Conventional Commit-style PR titles and publishes GitHub Check Runs.
- Added `pull_request.edited` to the typed event payload map.
- Added routing/filter tests, PR-title validation and plugin Check Run tests, plus event-routing documentation.
- Corrected CI/release pnpm bootstrap to the supported `pnpm/setup@v1` action for pnpm 12 and explicit Node.js runtime selection.

### Changed
- All public packages and the example app are versioned at 1.1.0.
- CLI scaffolds now depend on the 1.1.x framework packages.
- Example app enables both auto-label and PR-title plugins; ensure its GitHub App has `Issues: write`, `Pull requests: write` and `Checks: write` permissions.

### Compatibility
- Existing `app.on(event, handler)` calls and plugin manifests remain compatible.
- New filters are opt-in. Action-specific subscriptions retain their previous matching behavior.

### Release qualification
- This archive is a v1.1.0 source candidate. The authoring environment does not have pnpm or registry connectivity, so a real lockfile and dependency-integrated test/build run could not be performed here. Complete the release gates in `RELEASE_READINESS.md` before npm publication or production promotion.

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
- CI and release workflows require a committed pnpm lockfile and frozen installs.
