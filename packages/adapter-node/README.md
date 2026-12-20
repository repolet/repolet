# @octoforge/adapter-node

Native Node.js HTTP adapter for a webhook receiver.

```ts
import { createNodeServer, listen, closeServer } from "@octoforge/adapter-node";

const server = createNodeServer({
  receiver,
  webhookPath: "/webhooks/github",
  readinessCheck: async () => {
    await postgres.pool.query("SELECT 1");
    return true;
  },
});

await listen(server, Number(process.env.PORT ?? 3000), process.env.HOST ?? "127.0.0.1");
// on shutdown:
await closeServer(server);
```

The adapter enforces `POST`, JSON content type, a body-size cap, and single-valued GitHub headers. It exposes `GET /healthz` (liveness) and `GET /readyz` (dependency-backed readiness). It forwards raw bytes to the receiver and responds only after queue acceptance.

Use an HTTPS reverse proxy for public traffic. The adapter does not terminate TLS.

Node.js 24+. ESM only.
