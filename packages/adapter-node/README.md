# @octoforge/adapter-node

Native Node.js HTTP adapter for OctoForge webhook receivers. Exposes `createNodeServer`, `listen`, `closeServer`, `/healthz` and `/readyz`. Uses a bounded raw request-body reader and forwards the original bytes to signature verification.
