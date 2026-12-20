# OctoForge v1.0.0 release readiness

This repository is versioned as `1.0.0`, but the supplied archive is a **release candidate source snapshot**, not a claim that a production deployment has been independently verified.

## Release gates

- [ ] Generate `pnpm-lock.yaml` with the pinned pnpm version and commit it.
- [ ] Run `pnpm install --frozen-lockfile` on Node.js 24 and Node.js 26.
- [ ] Run `pnpm verify` on both supported Node.js versions.
- [ ] Run `pnpm audit --audit-level=high` and remediate or document every finding.
- [ ] Run PostgreSQL integration tests against a disposable PostgreSQL 14+ database using `OCTOFORGE_TEST_DATABASE_URL`.
- [ ] Perform GitHub App end-to-end tests using a test organization and least-privilege installation.
- [ ] Run load, failure-injection, backup/restore and graceful-shutdown tests in staging.
- [ ] Review permissions, data retention, secrets handling, plugin trust boundaries and incident response.
- [ ] Build and scan the example container image; verify the runtime filesystem and non-root user.
- [ ] Publish packages to npm only after all gates pass and the release pull request is reviewed.

## Validation in the authoring environment

The package registry was unreachable during repository assembly, so dependencies could not be installed and a genuine pnpm lockfile could not be generated. The authoring environment provided Node.js 22.16.0 and global TypeScript 5.8.3, not the pinned Node.js 24/26 and TypeScript 7.1 toolchain.

Checks completed here:

- All 9 publishable package manifests and internal workspace references validated.
- All 25 JSON files parsed; all 31 TypeScript files parsed with zero syntax diagnostics.
- Application source type-checked with global TypeScript 5.8.3 using temporary ambient declarations for external packages. This does not verify the real Octokit, pg or yaml type declarations.
- A transpiled runtime smoke test exercised plugin registration, permission/event aggregation, webhook signature verification, duplicate delivery handling, Node HTTP ingress, in-memory queue processing, acknowledgement and crash-recovery dead-letter handling.
- The CLI scaffold command was smoke-tested and its generated project files inspected.
- GitHub Actions, workspace and Compose YAML parsed successfully.

Not executed: dependency resolution, the real package build with pinned TypeScript/dependency versions, the Vitest suite, ESLint, PostgreSQL-backed integration tests, Docker image build, GitHub App end-to-end tests, load/failure-injection tests and independent security review.

Do not remove the CI lockfile gate or mark this release production-approved until the checklist above is completed in CI and staging.
