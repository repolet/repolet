# Webhook replay dashboard

`@octoforge/dashboard` exposes an HTML dashboard and JSON routes under `/__octoforge` by default. It lists delivery metadata, inspects a delivery and requeues dead-letter records. It does not expose raw webhook payloads.

Both authentication and replay authorization callbacks are mandatory. Configure the exact public origin, mount the handler behind HTTPS and a trusted identity-aware proxy, bind it to a private network, and add audit logging and rate limiting at the hosting layer. POST replay calls require a same-origin `Origin` header. Dashboard access should be least-privilege and time-bound.
