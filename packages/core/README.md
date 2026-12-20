# @octoforge/core

The dependency-light TypeScript runtime for OctoForge applications. Exports `Application`, `defineApp`, `definePlugin`, typed GitHub event payloads, middleware contracts, logger interfaces and runtime errors.

Core does not import Octokit or an HTTP server. Pass an installation-scoped client factory to `Application` when handlers need GitHub API access.
