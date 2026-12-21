# OctoForge 1.2.0 release readiness

## Added in 1.2.0

- Ed25519-signed marketplace registry verification and trust policy.
- UTC cron scheduling with PostgreSQL row leases and an in-memory test store.
- Typed workflow engine with sequential steps, predicates, timeout/retry policy and execution-store abstraction.
- Authenticated webhook delivery replay HTML/API.
- Delivery inspection methods on PostgreSQL and in-memory queues.
- CLI validators and signed marketplace verification.

## Required gates before production approval

- [ ] Generate and commit the real `pnpm-lock.yaml` using the pinned pnpm release.
- [ ] `pnpm install --frozen-lockfile` succeeds on clean Node.js 24 and 26 runners.
- [ ] `pnpm build`, `pnpm test`, `pnpm lint`, `pnpm verify:packages` all pass.
- [ ] PostgreSQL queue and scheduler migrations/integration tests pass against disposable PostgreSQL.
- [ ] Multi-replica scheduler test proves one queue insertion per scheduled occurrence.
- [ ] Run load and crash-recovery tests for webhook workers and scheduler leases.
- [ ] Validate dashboard auth, origin policy, rate limiting and audit logging in the target environment.
- [ ] Production workflows provide a durable `WorkflowExecutionStore`; in-memory is for dev/tests/single process.
- [ ] Pin marketplace public keys out-of-band, test key rotation and review every published plugin source.
- [ ] Run npm audit, CodeQL, container scan and independent security review.
- [ ] Test a canary GitHub App end-to-end: webhook, schedule, workflow and replay.

## Known limitations

- Cron is UTC-only; named time zones and DST policies are not included.
- Marketplace verifies catalog signatures and metadata; it does not download/install/execute arbitrary archives.
- Workflow execution is process-local by default; durable multi-instance storage must be provided by the host.
- Dashboard requires host-provided authentication and replay authorization behind HTTPS/private ingress.
- Queue/workflow external side effects are at-least-once; handlers need idempotency keys.

## Validation performed for this source snapshot

- [x] 14 publishable package manifests and internal workspace references validated.
- [x] 36 JSON files and 8 YAML files parsed successfully.
- [x] Strict TypeScript source check passed with the available TypeScript 5.8 compiler and temporary declarations for external dependencies; these temporary files are not shipped.
- [x] 47 TypeScript source files transpiled without syntax diagnostics.
- [x] Runtime smoke tests passed for cron semantics/leap-day calculation, scheduler-to-queue dispatch, Ed25519 registry verification, workflow execution deduplication, authenticated dashboard access and same-origin replay protection.
- [x] ZIP/TAR archive integrity verified.

The construction environment runs Node.js 22.16.0 and cannot reach the npm registry. Therefore this evidence is not a substitute for running the package-manager build, Vitest, ESLint, PostgreSQL integration suite, Docker build and Node.js 24/26 CI matrix after installing the pinned dependencies.

## Console source checks completed

- [x] Strict TypeScript type check passed using TypeScript 5.8.3 with temporary Vite/CSS/Vitest ambient declarations.
- [x] Manifest runtime smoke checks passed for default manifest generation, import/export round-trip, HTTPS validation, app-name length and permission/event guards.
- [x] `scripts/verify-packages.mjs` passed; the console remains a private app and does not change the public package count.

## Console production gates

- [ ] Build the Vite console on the Node.js 24/26 CI matrix.
- [ ] Replace browser-local app draft persistence with an authenticated, tenant-aware API.
- [ ] Implement the GitHub App Manifest callback/code exchange on the server and protect the state parameter.
- [ ] Store generated private keys, webhook secrets and client secrets only in a secret manager.
- [ ] Connect installations, plugins, workflows, schedules, delivery/replay and analytics views to live APIs; remove sample data.
- [ ] Add browser E2E coverage for the builder, import/export, responsive navigation, and role-based access controls.
