# Architecture

## Principles

- Small dependency-light core; GitHub SDK, HTTP ingress and storage are adapters.
- Explicit typed event and plugin contracts.
- Least-privilege permission declarations.
- Durable acceptance before webhook acknowledgement.
- At-least-once execution with explicit idempotency expectations.
- Stable ESM package boundaries and Node.js LTS support.

## Packages and dependency direction

```text
@octoforge/core
    ^       ^       ^       ^
    |       |       |       |
 github  webhooks  queue  config/testing
    |       |
 plugin  adapter-node
    |
 example app composes all adapters
```

`core` owns `Application`, event envelopes, plugin lifecycle, middleware, structured logging and framework errors. It does not import Octokit, PostgreSQL, YAML or an HTTP server.

`github` creates App/installation-scoped Octokit clients and compares required permissions with grants. `webhooks` verifies the raw HTTP body and persists a normalized event through the queue contract. `queue` provides development and PostgreSQL implementations plus worker lifecycle. `adapter-node` translates Node HTTP requests into webhook receiver calls. `config` validates versioned repository settings. `testing` provides deterministic fixtures and mocks.

## Event dispatch

GitHub's `X-GitHub-Event` header and payload `action` are normalized to names such as `issues.opened`. A plugin manifest declares its event names and permission set. At registration time, core validates names, prevents duplicate plugin registration, scopes a plugin's handlers/middleware to declared events, and rolls registration state back if setup fails.

Unknown GitHub event names remain representable as generic events so new GitHub event types do not require a core package release. Application handlers still decide whether they subscribe to those events.

## Authentication

`@octoforge/github` uses Octokit's GitHub App authentication strategy. Installation-scoped clients are cached in a bounded LRU map, allowing Octokit's auth strategy to reuse/refresh installation tokens. The application receives a client only when the envelope has an installation ID. Events without an installation context (for example `ping`) have `context.octokit === undefined`.

## Webhook pipeline

1. Node adapter validates route, method, media type and body limit.
2. Receiver validates signature before parsing.
3. Payload is normalized into `EventEnvelope`.
4. Queue adapter accepts or identifies a duplicate delivery.
5. Adapter responds `202` for new acceptance or `200` for already-known delivery.
6. Worker claims with a bounded lease, renews while processing and then acknowledges/retries.

## Queue and recovery

PostgreSQL uses `FOR UPDATE SKIP LOCKED` to safely claim rows across workers. The `locked_by` and `locked_until` fields implement ownership and leases. A stale lease can be reclaimed. Queue transitions require the active worker lease. Attempts are bounded; retry delay uses exponential backoff with jitter; exhausted deliveries become `dead` and can be requeued after operator review.

No queue can atomically commit a PostgreSQL acknowledgement and an external GitHub REST side effect in a single transaction. The framework therefore makes no exactly-once claim. Application handlers must use stable idempotency keys or inspect current GitHub state before mutating it.

## Configuration

The config package loads a size-bounded YAML document with unique keys and validates the version and plugin mapping. It is intentionally not a general workflow language. Plugins own validation for their own config schema and should reject unknown/unsafe input.

## Extension points

- Custom `DeliveryQueue` implementations.
- Custom Octokit installation client factory.
- Application/plugin middleware.
- Plugin manifests and setup functions.
- HTTP adapter at the receiver boundary.
- Structured logger adapter.
