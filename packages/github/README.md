# @octoforge/github

GitHub App authentication and installation-scoped Octokit clients.

```ts
import { createInstallationClientFactory, checkInstallationPermissions } from "@octoforge/github";

const clients = createInstallationClientFactory({
  appId: Number(process.env.GITHUB_APP_ID),
  privateKey: process.env.GITHUB_PRIVATE_KEY!,
  maxCachedInstallations: 500,
});

const octokit = clients(123456);
await octokit.rest.issues.listForRepo({ owner: "octo-org", repo: "example" });

const permissionCheck = checkInstallationPermissions(
  { issues: "write" },
  { issues: "write", metadata: "read" },
);
```

The factory validates positive App/installation IDs, RSA PEM keys (2048-bit minimum), and HTTPS API base URLs (localhost is allowed for tests). It maintains a bounded LRU of installation clients; Octokit's App auth strategy manages installation token creation/refresh. Call `evictInstallation(id)` after an installation is deleted and `clear()` during shutdown.

This package does not grant App permissions or install the App. Compare `app.requiredPermissions` with actual installation grants and request permission upgrades through GitHub when needed.

Node.js 24+. ESM only.
