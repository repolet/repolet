# @octoforge/testing

Test helpers for OctoForge application handlers and plugins.

```ts
import { createTestApp, mockWebhook, createMockOctokit } from "@octoforge/testing";

const { octokit, calls } = createMockOctokit();
const app = createTestApp({ octokit });
await app.receive(
  mockWebhook(
    "issues.opened",
    {
      action: "opened",
      issue: { number: 1, title: "Bug" },
      repository: { id: 10, name: "example", full_name: "org/example", owner: { login: "org" } }
    },
    { installationId: 2 }
  )
);
```

`mockWebhook()` builds an event envelope; `createMockOctokit()` provides a recording proxy for Octokit method calls; `expectEvent()` asserts an event name. These helpers do not replace integration tests against a disposable GitHub App and real staging repository.

Node.js 24+. ESM only.
