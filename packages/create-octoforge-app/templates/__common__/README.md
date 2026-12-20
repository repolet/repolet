# {{appName}}

A GitHub App built with OctoForge 1.1.0 using the **{{blueprintName}}** blueprint.

{{blueprintDescription}}

## Requirements

- Node.js 24 or newer
- PostgreSQL 14 or newer (optional in development; an in-memory queue is used when DATABASE_URL is unset)
- A GitHub App ID, private key and webhook secret

## Install dependencies

```sh
npm install
```

{{#if toBuild}}
## Compile

```sh
npm run build
```

{{/if}}
## Run the bot

```sh
npm run dev
```

## Docker

Build a production container:

```sh
docker build -t {{appName}} .
```

## GitHub App setup

1. Create and install a GitHub App at https://github.com/settings/apps. Grant the permissions listed in `src/index.ts` (`requiredPermissions`) and the plugin manifests, and subscribe to the events they declare.
2. Copy .env.example to .env and set all values.
3. Place your GitHub App private key at the configured path.
4. Expose the local port through an HTTPS tunnel and set the App webhook URL to /webhooks/github.

Webhook processing is at-least-once, so make handlers idempotent.
