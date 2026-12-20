# @octoforge/plugin-pr-title

Validates pull request titles using a constrained Conventional Commit format and publishes a GitHub Check Run.

## Install

```bash
pnpm add @octoforge/plugin-pr-title@^1.1.0
```

## Use

```ts
import { prTitlePlugin } from "@octoforge/plugin-pr-title";

// `app` is your already-configured Application<InstallationOctokit>.
await app.register(prTitlePlugin);

console.log(app.requiredWebhookEvents); // ["pull_request"]
console.log(app.requiredPermissions);   // { checks: "write" }
```

The GitHub App must subscribe to the `pull_request` webhook and have the `Checks: write` permission. The plugin validates opened, edited and reopened pull requests. It uses an allow-list of Conventional Commit types and never executes a repository-supplied regular expression.

Use `createPrTitlePlugin({ types: ["feat", "fix", "docs"] })` to customize the permitted types. Type identifiers must be lowercase alphanumeric/hyphen identifiers.
