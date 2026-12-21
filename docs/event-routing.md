# Event routing and filters (v1.1)

OctoForge supports both action-specific subscriptions and base-event subscriptions.

```ts
// Handles only opened issues in selected repositories.
app.on(
  "issues",
  async (context) => {
    // context.eventName remains "issues.opened", "issues.edited", etc.
    // context.action contains the GitHub action.
  },
  {
    actions: ["opened"],
    repositories: ["acme/api", "acme/web"]
  }
);

// A custom synchronous or asynchronous predicate can add application policy.
app.on(
  "pull_request.opened",
  async (context) => {
    // Run an automation.
  },
  {
    predicate: async (context) => context.repositoryId !== undefined
  }
);
```

Rules:

- `app.on("issues.opened", handler)` remains unchanged and matches only that action.
- `app.on("issues", handler)` matches every action-bearing issue event (`issues.opened`, `issues.edited`, etc.) and also an action-less `issues` event.
- `actions` is an exact action allow-list. It is useful with a base event subscription.
- `repositories` is an exact, case-insensitive `owner/repository` allow-list.
- `predicate` runs after the built-in filters. Returning `false` skips only that handler. Throwing rejects the delivery and therefore enters the worker retry policy.
- Plugins may declare a base event such as `issues` and register narrower action handlers. A plugin declaring only `issues.opened` cannot register a broader `issues` handler.
- `requiredWebhookEvents` continues to expose GitHub's event header names (for example, `issues` and `pull_request`), not action names.

Filters are intentionally in-process application code. Do not use predicates as a substitute for tenant authorization; validate that a repository or installation is allowed before performing sensitive actions.
