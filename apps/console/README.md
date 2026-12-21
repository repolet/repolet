# OctoForge Console

A responsive web application for building GitHub Apps and managing OctoForge automation. The UI follows the OctoForge App Builder reference: dark workspace navigation, a light content surface, a five-step registration wizard and a live app preview.

## Run locally

From the monorepo root:

```bash
pnpm install
pnpm console:dev
```

Open `http://localhost:5173`.

Build and preview:

```bash
pnpm console:build
pnpm console:preview
```

## Included workspace screens

- Dashboard and activity overview
- GitHub Apps list and five-step GitHub App builder
- Manifest JSON import/export and GitHub manifest handoff
- Installation inventory
- Plugin catalogue
- Workflow inventory
- UTC schedule inventory
- Webhook delivery and dead-letter replay views
- Analytics and workspace settings

## Builder flow

1. Basic information: name, description, homepage, HTTPS webhook endpoint, OAuth callback, public email and logo.
2. Permissions: repository, organization and account permission levels.
3. Events: GitHub webhook event subscriptions with permission-based suggestions.
4. Installations: private/public install scope and OAuth-on-install preference.
5. Review: generated GitHub App Manifest JSON, copy/export and GitHub registration handoff.

The app name and description update the live preview. The builder validates required fields, enforces HTTPS endpoints, accepts bounded PNG/JPG logos and can import a previously exported GitHub App manifest.

## Current integration boundary

This package is the frontend console. The current build saves app drafts to browser `localStorage`, and the operational screens use clearly labelled sample data. The GitHub Manifest flow opens GitHub's manifest registration page, but the frontend does not exchange the resulting temporary code or store the generated private key and webhook secret. Complete that handshake in an authenticated server-side control plane, store credentials in a secret manager, and connect the operational views to the OctoForge queue, scheduler, workflow and marketplace APIs before production deployment.

Never store GitHub private keys, webhook secrets or client secrets in browser storage.

## Run as a standalone source bundle

Because the console depends only on Vite and TypeScript (not on private OctoForge workspace packages), you can also run it directly from this directory:

```bash
npm install
npm run dev
npm run build
```

The output is written to `dist/`.
