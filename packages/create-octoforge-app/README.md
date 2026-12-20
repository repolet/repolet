# @octoforge/create-app

Scaffolds a new [OctoForge](https://github.com) GitHub App automation project from a pre-defined blueprint.

## Usage

```sh
npm create @octoforge/app@latest my-app
# or
pnpm create @octoforge/app my-app
# or directly
npx create-octoforge-app my-app
```

On an interactive terminal you can omit `--blueprint` and pick one from a list:

```sh
create-octoforge-app my-app
```

Non-interactive usage requires an explicit blueprint:

```sh
create-octoforge-app my-app --blueprint hello-world
create-octoforge-app --list
```

## Blueprints

| Id           | Description                                                                    |
| ------------ | ------------------------------------------------------------------------------ |
| `bare`       | Minimal webhook receiver, durable queue and worker with a logging handler.      |
| `hello-world`| Auto-labeling, PR title checks and a welcome comment — the full example app.    |
| `auto-label` | Labels new issues and pull requests from rules in `.github/octoforge.yml`.      |
| `pr-title`   | Validates pull request titles (Conventional Commits) via GitHub Check Runs.     |

Every blueprint generates a TypeScript application with a webhook receiver, a Postgres queue (in-memory fallback for local development), a worker, graceful shutdown and a README with GitHub App setup steps.

## Requirements

- Node.js 24 or newer
- A GitHub App (ID, private key, webhook secret) — see the generated README
