# Workflow engine

Workflows are trusted TypeScript definitions with explicit action adapters, ordered steps, predicates and bounded retries/timeouts. Conditions are functions and are not evaluated strings; no `eval` is used. The default execution store is in-memory for tests and single-process development. Production multi-replica deployments must supply a durable store with unique execution IDs and lease/recovery semantics. Action handlers must observe the provided abort signal and remain idempotent around external side effects.
