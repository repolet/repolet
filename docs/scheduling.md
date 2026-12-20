# Scheduled automation

Use `@octoforge/scheduler` to emit ordinary OctoForge event envelopes into the existing queue. Cron is five-field UTC syntax with `*`, lists, ranges and steps. When both day-of-month and day-of-week are restricted, standard cron OR semantics apply. Weekday numbering is Sunday=0. There is no time-zone database or DST handling in 1.2.

For multiple scheduler replicas, share a PostgreSQL schedule store. `FOR UPDATE SKIP LOCKED` leases due rows. Each occurrence uses a deterministic delivery ID, so a crash after queue insertion but before schedule acknowledgement can be retried without enqueuing a second copy. Configure alerting on scheduler `onError` callbacks and monitor schedule lag.
