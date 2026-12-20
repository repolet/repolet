# @octoforge/core

Typed application runtime for OctoForge GitHub Apps.

```ts
import { Application, definePlugin, createConsoleLogger } from "@octoforge/core";

const app = new Application({
  requiredPermissions: { issues: "write" },
  logger: createConsoleLogger("info")
});

await app.register(
  definePlugin({
    manifest: { name: "welcome", events: ["issues.opened"], permissions: { issues: "write" } },
    setup(application) {
      application.on("issues.opened", async (context) => {
        context.log.info("Issue received", { issueNumber: context.payload.issue.number });
      });
    }
  })
);
```

Exports `Application`, `defineApp`, `definePlugin`, typed GitHub event/payload contracts, event envelopes, middleware, structured console/no-op loggers and framework error classes.

Direct handlers declare required GitHub permissions through `ApplicationOptions.requiredPermissions` or `app.requirePermissions()`. Plugin handlers are restricted to manifest-declared events. `requiredWebhookEvents` returns the GitHub event subscriptions (without action suffixes); `requiredPermissions` returns the strongest declared permission per permission name.

Handlers execute sequentially for an event. Errors propagate to the queue worker for retry. Processing is at-least-once; handlers must be idempotent.

Node.js 24+. ESM only.
