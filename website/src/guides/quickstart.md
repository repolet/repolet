---
layout: layouts/page.njk
permalink: /guides/quickstart/index.html
title: Build your first GitHub App
heading: Build your first GitHub App
eyebrow: QUICKSTART
description: Create a small TypeScript app, connect a GitHub App and handle your first webhook event.
---

## Before you begin

You’ll need Node.js 24 or 26, pnpm 12.30.1, PostgreSQL 14+, and a GitHub App. Create the GitHub App with the minimum permissions your automation requires. For this walkthrough, subscribe to the **Issues** webhook and grant **Issues: write**.

Read GitHub’s [GitHub Apps guide](https://docs.github.com/en/apps/creating-github-apps) before creating credentials. Keep the private key and webhook secret outside your repository.

## 1. Create the project

```bash
pnpm dlx @octoforge/cli create my-github-app
cd my-github-app
cp .env.example .env
```

The generated project is a starter template. Configure `GITHUB_APP_ID`, `GITHUB_PRIVATE_KEY_PATH`, `GITHUB_WEBHOOK_SECRET` and `DATABASE_URL` in your environment.

## 2. Register an event handler

```ts
app.on("issues.opened", async (context) => {
  if (!context.octokit) return;

  await context.octokit.rest.issues.createComment({
    owner: context.payload.repository.owner.login,
    repo: context.payload.repository.name,
    issue_number: context.payload.issue.number,
    body: "Thanks for opening this issue!"
  });
});
```

Declare `issues: write` in the application’s required permissions. The app owner must grant that permission in GitHub App settings and install or approve the updated permissions.

## 3. Start the app

```bash
pnpm install
pnpm dev
```

Expose the local server through an HTTPS tunnel and set the GitHub App webhook URL to the tunnel URL plus `/webhooks/github`. Use the exact webhook secret configured in the app settings.

## 4. Verify the event

Open a new issue in a repository where the GitHub App is installed. The framework verifies the webhook signature before parsing the event and enqueues it before acknowledging the delivery. Check the application logs for the handler result.

## 5. Go further

- [Understand the event pipeline]({{ '/docs/architecture/' | url }})
- [Add a plugin]({{ '/docs/plugin-authoring/' | url }})
- [Configure durable workers]({{ '/docs/operations/' | url }})
- [Inspect and replay failed deliveries]({{ '/docs/replay-dashboard/' | url }})

> **Production note:** Delivery processing is at least once. A worker can perform a GitHub API call and crash before acknowledging the job. Make handlers idempotent and use PostgreSQL for durable queueing; the in-memory queue is intended for tests and local development.
