# OctoForge v1.1.0 release readiness

This repository is versioned at `1.1.0` and is supplied as a **release-candidate source snapshot**. It is not a claim that the full dependency-integrated CI matrix or a production GitHub App deployment has passed.

## New in v1.1.0

- Base-event subscriptions and event filters (`actions`, `repositories`, async `predicate`).
- Narrow handler registration under plugin base-event declarations.
- `@octoforge/plugin-pr-title`, which publishes Check Runs for opened, edited and reopened pull requests.
- A new typed `pull_request.edited` event.

## Release gates

- [ ] Generate and commit `pnpm-lock.yaml` using pnpm 12.30.1.
- [ ] Run `pnpm install --frozen-lockfile` on Node.js 24 and 26.
- [ ] Run `pnpm verify` on both supported Node.js versions.
- [ ] Run `pnpm audit --audit-level=high` and remediate or document every finding.
- [ ] Run PostgreSQL integration tests against a disposable PostgreSQL 14+ database using `OCTOFORGE_TEST_DATABASE_URL`.
- [ ] Verify base-event and filter behaviour under Vitest with installed dependencies.
- [ ] Perform GitHub App end-to-end tests for auto-label and PR-title Check Runs using a test organization and least-privilege installation.
- [ ] Verify the app has all required events and permissions (`issues`, `pull_request`; Issues/PR write, Checks write as used).
- [ ] Run load, failure-injection, backup/restore and graceful-shutdown tests in staging.
- [ ] Review permissions, data retention, secrets handling, plugin trust boundaries and incident response.
- [ ] Build and scan the example container image; verify runtime filesystem and non-root user.
- [ ] Publish packages to npm only after all gates pass and the release pull request is reviewed.

## Validation in the authoring environment

The authoring runtime has Node.js 22.16.0 and global TypeScript 5.8.3. It does not have pnpm installed, and external package registry access was not available for dependency installation. A genuine lockfile was not fabricated.

Checks completed in the authoring environment:

- `scripts/verify-packages.mjs` passed for all 10 independently publishable packages, including version, exports, engine and workspace dependency checks.
- Updated CI and release workflows to the supported `pnpm/setup@v1` bootstrap action with explicit Node.js 24/26 runtime selection.
- TypeScript 5.8.3 strict checking passed across all package, plugin, example and test TypeScript files using temporary ambient declarations for external modules. This verifies project-local types and control flow, but does not substitute for the real pinned dependency type declarations.
- Dependency-free runtime smoke tests passed for base-event routing, action/repository filters, registration-order preservation, required PR-title plugin events/permissions, and success/failure Check Run decisions.
- All repository JSON manifests and YAML files parsed successfully.

Not executed: registry-backed dependency resolution, actual pnpm 12 install, real dependency-integrated build, Vitest test runner, ESLint, PostgreSQL integration tests, Docker image build, load/failure-injection tests or real GitHub App end-to-end tests. These remain mandatory release gates.

Do not mark the release production-approved until the checklist above completes in CI and staging.
