# Migrating from OctoForge 1.0 to 1.1

OctoForge 1.1 is a backward-compatible minor release. Existing `app.on(event, handler)` calls, plugin manifests and queue contracts do not need to change.

## Optional base-event subscriptions

Before:

```ts
app.on("issues.opened", handleOpenedIssue);
app.on("issues.edited", handleEditedIssue);
```

You may keep the action-specific registrations, or subscribe once to the base event:

```ts
app.on("issues", handleIssueEvent);
```

The handler receives the normalized `context.eventName` (for example `issues.opened`) and `context.action` (for example `opened`). A base subscription also matches an action-less event named exactly `issues`.

## Optional handler filters

```ts
app.on("issues", handleIssueEvent, {
  actions: ["opened"],
  repositories: ["acme/api"],
  predicate: async (context) => context.installationId !== undefined
});
```

Filters are conjunctive: every configured filter must match. Repository names are compared case-insensitively as exact `owner/repository` names. Predicates may be asynchronous. Returning `false` skips the handler; throwing an error fails event processing and invokes the configured queue retry policy.

## New PR title plugin

Install and register `@octoforge/plugin-pr-title` to create a Check Run for opened, edited and reopened pull requests:

```ts
import { prTitlePlugin } from "@octoforge/plugin-pr-title";
await app.register(prTitlePlugin);
```

The GitHub App must subscribe to `pull_request` and grant `Checks: write`. The default accepted title types are `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore` and `revert`. Configure branch protection separately if the check must be required to merge.

## Permission and event audit

After registering plugins, inspect:

```ts
console.log(app.requiredWebhookEvents);
console.log(app.requiredPermissions);
```

Review these against the GitHub App's configured webhook subscriptions and granted repository permissions. OctoForge reports requirements; it does not change the App configuration or installation grants automatically.
