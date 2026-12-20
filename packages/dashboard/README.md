# @octoforge/dashboard

A dependency-free HTML and JSON interface to inspect delivery metadata and replay dead-letter deliveries.

## Security requirements

- Mount only behind HTTPS and an authentication proxy or trusted session middleware.
- `authenticate` is mandatory and must authorize every request.
- `authorizeReplay` is separately mandatory for replay operations.
- `allowedOrigin` is mandatory; replay POSTs require an exact same-origin request.
- The dashboard never returns webhook payload bodies or secrets.
- Bind the dashboard to a private network; do not expose it publicly without an additional access-control layer, audit logging and rate limiting.

The handler only requeues dead-letter records. It does not create or mutate GitHub data itself.
