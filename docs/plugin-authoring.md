# Plugin authoring

## Define a plugin

```ts
import { definePlugin } from "@octoforge/core";
import type { InstallationOctokit } from "@octoforge/github";

export const thanksPlugin = definePlugin<InstallationOctokit>({
  manifest: {
    name: "thanks",
    version: "1.0.0",
    events: ["issues.opened"],
    permissions: { issues: "write" }
  },
  setup(app) {
    app.on("issues.opened", async ({ payload, octokit, log }) => {
      await octokit.rest.issues.createComment({
        owner: payload.repository.owner.login,
        repo: payload.repository.name,
        issue_number: payload.issue.number,
        body: "Thanks for the report!"
      });
      log.info("Posted acknowledgement", { issue: payload.issue.number });
    });
  }
});
```

Register it during bootstrap:

```ts
await app.register(thanksPlugin);
```

## Event handlers

Known event names have mapped payload types. For an event not yet included in the built-in map, the event name can still be registered; its payload is generic and should be narrowed with a runtime schema/guard before use.

Handlers are awaited. An uncaught handler error causes the delivery to be retried by the worker. For one delivery with multiple handlers, handlers run sequentially; a later handler failure may cause earlier handlers to be run again on retry. Design every handler to be safe under repeat execution.

## Middleware

```ts
app.use(async (context, next) => {
  context.log.debug("Handling event", { event: context.eventName });
  await next();
});
```

Call `next()` exactly once. Middleware can add logging, metrics and policy checks. Keep shared mutable state out of middleware unless it is explicitly concurrency-safe.

## Configuration

Repository configuration uses `.github/octoforge.yml`:

```yaml
version: 1
plugins:
  auto-label:
    enabled: true
    rules:
      - pattern: "bug"
        labels: [bug, needs-triage]
```

Load and validate the file with `loadConfig()`. Pass the resulting config to `new Application({ config })`. Plugin-specific schema validation should be performed by each plugin; the base config loader validates the top-level version, plugin names and `enabled` option. The auto-label plugin treats `pattern` as a literal, case-insensitive title fragment, not a regular expression, so repository configuration cannot supply executable regex patterns.

## Idempotency guidance

Examples:

- Before adding a label, read current labels and add only missing labels.
- Before creating a comment, use a deterministic marker in the comment body and search recent comments for it.
- Before creating a check run, update an existing check run associated with the same commit where appropriate.
- Use `X-GitHub-Delivery` as a correlation key, not as proof that a remote side effect happened exactly once.

Never assume that a queue acknowledgement and a GitHub API write are atomic.
