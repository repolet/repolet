# Architecture

## Runtime boundaries

OctoForge separates generic event processing from GitHub-specific APIs and HTTP transport:

- `core` knows about event envelopes, application lifecycle, handlers, plugin manifests and logging. It does not import Octokit or an HTTP framework.
- `github` owns the Octokit authentication strategy and installation-client factory.
- `webhooks` validates GitHub's signature and converts a request into an event envelope accepted by a queue.
- `queue` persists deliveries, leases jobs to workers, and records completion/retry/dead-letter state.
- `adapter-node` is the Node.js HTTP boundary and provides liveness/readiness endpoints.
- `config`, `testing`, `cli` and first-party plugins are optional supporting packages.

## Delivery path

```text
GitHub
  -> POST /webhooks/github
  -> bounded raw-body read
  -> HMAC-SHA256 verification
  -> event/action normalization
  -> unique delivery-ID insert
  -> 202 Accepted
  -> worker claims a lease
  -> Application.receive(envelope)
  -> installation-scoped Octokit client
  -> plugin handlers
  -> queue ack OR bounded retry/dead-letter
```

The HTTP receiver does not run plugin business logic. This keeps GitHub's webhook response path short and keeps slow network operations out of request handling.

## Event names

GitHub sends an event header such as `issues` and a JSON `action` such as `opened`. OctoForge normalizes those into event names such as `issues.opened`. Events without an action remain `push`, `installation`, and so on. The currently declared built-in type map covers common events; unknown event names remain accepted as extensible strings with a generic payload type. These TypeScript types are compile-time contracts, not complete runtime schemas for every GitHub payload version. The ingress layer verifies JSON structure and routing metadata; plugins should still validate optional or security-sensitive payload fields before use.

## Plugin model

A plugin is a manifest plus a setup function. Manifests declare a name, event subscriptions, optional version and requested permission map. Setup registers event handlers and middleware. Registration is asynchronous so plugins may initialize external resources, but setup should remain fast; long-running work belongs in handlers/workers.

Plugins execute in the same Node.js process. They are trusted application code, not a sandbox. Do not load unknown npm packages or user-provided scripts as plugins.

## Queue semantics

The queue contract is intentionally small: enqueue, claim, ack, retry and close. PostgreSQL persists each entire event envelope as JSONB and uses a unique delivery ID. Workers atomically claim available jobs with `FOR UPDATE SKIP LOCKED`. Claims are leased; a worker crash allows a later worker to reclaim an expired lease.

This provides **at-least-once execution**. Exactly-once side effects across a database and GitHub's API are not generally achievable without a distributed transaction supported by both systems. Handlers must be idempotent and should use current remote state or a stable operation key before writing.

## Permission model

Plugin manifests declare requested GitHub permissions. GitHub installation permission grants are controlled by GitHub and the installing account. `checkInstallationPermissions` compares a declared requirement map with the actual permission map returned by GitHub. The app bootstrap should call it after loading installation information and should provide actionable diagnostics for missing permissions.

A permission declaration does not grant the permission. The app registration and installation must request and receive it. `Application.requiredPermissions` aggregates the strongest requirement across registered plugins, while `Application.requiredWebhookEvents` converts action-qualified names such as `issues.opened` into GitHub App event subscription names such as `issues`.
