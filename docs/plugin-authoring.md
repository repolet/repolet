# Plugin authoring

## Plugin contract

A plugin is a trusted in-process module exposing a manifest and `setup()` function.

```ts
import { definePlugin } from "@octoforge/core";
import type { InstallationOctokit } from "@octoforge/github";

export const plugin = definePlugin<InstallationOctokit>({
  manifest: {
    name: "welcome",
    version: "1.2.0",
    events: ["issues.opened"],
    permissions: { issues: "write" },
  },
  setup(app) {
    app.on("issues.opened", async (context) => {
      if (!context.octokit) throw new Error("Missing installation context");
      await context.octokit.rest.issues.createComment({
        owner: context.payload.repository.owner.login,
        repo: context.payload.repository.name,
        issue_number: context.payload.issue.number,
        body: "Welcome!",
      });
    });
  },
});
```

## Manifest rules

- `name` is unique within one application and uses letters, digits, dots, underscores or hyphens.
- `events` must contain at least one valid event name.
- A plugin may register handlers only for events declared in its manifest.
- `permissions` declares the minimum permission needed by the plugin. The application owner must grant it in GitHub App settings.
- Add optional plugin settings under `config.plugins[pluginName]`; validate the shape and values in the plugin.

## Middleware

`app.use()` called during plugin setup is scoped to that plugin's declared events. Middleware registered by the host application is global. Middleware should call `await next()` exactly once to continue. Not calling `next()` intentionally short-circuits dispatch.

## Reliability requirements

Handlers can be called more than once for the same GitHub delivery after process crashes or lease expiry. Make writes idempotent. Consider checking whether a label/comment/check already exists before creating it. Do not assume delivery order across workers.

## Security requirements

Plugins execute with the same OS privileges, environment variables, filesystem access and GitHub API clients as the host. Do not load arbitrary packages or user-supplied code at runtime. Validate repository configuration, avoid shell interpolation and path traversal, and do not log webhook payloads or secrets.

## Testing

Use `@octoforge/testing` to create a test application, generate a webhook envelope and provide a recording Octokit mock. Also test permission declarations and malformed repository config. Add integration tests against a disposable GitHub App and staging repository before release.
