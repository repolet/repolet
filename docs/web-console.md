# OctoForge Web Console

The frontend console is located in `apps/console/`. It is a Vite + TypeScript single-page application with a workspace shell and a five-step GitHub App builder.

## Local development

```bash
pnpm install
pnpm console:dev
```

Open `http://localhost:5173`. Build the application with `pnpm console:build` and preview the static bundle with `pnpm console:preview`.

## App builder

The builder collects the app name and description, HTTPS homepage/webhook URLs, optional OAuth callback URL, public email, logo, permission levels, webhook events, installation visibility and installation-time OAuth preference. It provides a live app preview and generates a GitHub App Manifest. It can import a JSON manifest, save local drafts, copy the generated JSON or download it.

The "Create on GitHub" action posts the manifest to GitHub's App registration page. The current frontend does not implement the server-side manifest callback handshake or exchange the temporary registration code. It therefore does not receive or persist the newly generated App ID, private key, webhook secret or client secret.

## Workspace screens

The console includes Dashboard, GitHub Apps, Installations, Plugins, Workflows, Schedules, Deliveries, Replays, Analytics and Settings views. The app builder draft collection is stored in browser `localStorage` and contains no GitHub private keys or webhook secrets. Operational data outside the saved app drafts is sample/demo data.

## Production integration boundary

Before production deployment, connect the console to an authenticated control-plane API. The backend should:

- enforce workspace membership and role-based authorization on every API request;
- complete the GitHub App Manifest code exchange server-side;
- encrypt or store private keys, webhook secrets and client secrets in a dedicated secret manager;
- persist app records and settings in PostgreSQL rather than browser storage;
- load installations, plugin state, workflow runs, schedules, delivery history, replays and analytics from the existing OctoForge services;
- audit configuration changes and replay actions.

Never store GitHub private keys, webhook secrets or client secrets in browser `localStorage`.

The public contact email and logo are shown as setup reminders but are not included in the generated GitHub App manifest. Add them in GitHub App settings after registration. GitHub automatically grants repository metadata read access; the manifest generator leaves `metadata` out of `default_permissions` while the builder displays it as inherited and non-editable.
