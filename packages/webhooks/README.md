# @octoforge/webhooks

Verifies GitHub webhooks and hands normalized deliveries to a durable queue adapter.

```ts
import { createWebhookReceiver } from "@octoforge/webhooks";
import { createPostgresQueue } from "@octoforge/queue";

const queue = createPostgresQueue(process.env.DATABASE_URL!);
await queue.migrate();
const receiver = createWebhookReceiver({
  secret: process.env.GITHUB_WEBHOOK_SECRET!,
  queue,
});
```

The receiver validates `X-Hub-Signature-256` against the original raw bytes before JSON parsing, checks event/delivery headers, enforces a payload-size limit and normalizes `event.action` into names such as `issues.opened`. It returns `202` for a newly accepted delivery and `200` for an already-known delivery ID.

The HTTP adapter must pass the unmodified request body. Do not decode, parse or reserialize the body before signature verification. Ensure the queue's `enqueue()` resolves only after durable acceptance.

Node.js 24+. ESM only.
