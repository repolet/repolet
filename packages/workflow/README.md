# @octoforge/workflow

A typed sequential workflow engine. Workflows subscribe to normalized event names and invoke explicitly registered action adapters. Conditions are TypeScript functions, not evaluated strings; no `eval`, template execution or arbitrary expression language is provided.

The default execution store is in-memory and only deduplicates within one process. For multi-replica production deployments, supply a durable `WorkflowExecutionStore` implementation backed by a database with a unique constraint on execution ID. Action handlers must still be idempotent around external side effects because a process can fail after an API call succeeds but before the execution record is completed.
