# @octoforge/queue

Delivery queue contracts, a volatile in-memory adapter, a PostgreSQL adapter and a retrying worker pool.

```ts
import { createPostgresQueue, createWorker } from "@octoforge/queue";

const queue = createPostgresQueue(process.env.DATABASE_URL!);
await queue.migrate();

const worker = createWorker({
  queue,
  receive: (envelope) => app.receive(envelope),
  concurrency: 4,
  maxAttempts: 8,
});
await worker.run(abortController.signal);
```

PostgreSQL claim uses `FOR UPDATE SKIP LOCKED`, expiring leases and guarded acknowledgement/retry transitions. The worker passes its maximum-attempt budget to claim; a job whose final lease expires after a process crash is dead-lettered instead of being executed indefinitely. Migrations are shipped in `sql/` and are applied transactionally by `migrate()`. `requeueDead()` supports operator-approved recovery; `pruneTerminalDeliveries()` deletes old completed/dead records in bounded batches.

`InMemoryQueue` is volatile and single-process. It is intended for unit tests/local development only. Use PostgreSQL for production and multiple workers.

**Delivery guarantee:** at-least-once. A process may perform an external side effect and crash before acknowledgement; handlers must be idempotent. The queue cannot make a GitHub REST side effect exactly-once.

Node.js 24+. PostgreSQL 14+ for durable deployments. ESM only.


## Distributed processing and inspection

The PostgreSQL adapter uses atomic `FOR UPDATE SKIP LOCKED` claims and lease ownership checks, so multiple worker processes can share a queue. Run migrations before opening webhook ingress, use bounded concurrency and tune lease duration above normal processing latency. Queue processing is at-least-once; downstream handlers must be idempotent. The queue exposes metadata-only `listDeliveries` and `getDelivery` methods for the replay dashboard; raw event payloads are intentionally not part of these inspection views.
