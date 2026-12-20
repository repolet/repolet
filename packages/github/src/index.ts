import { createAppAuth } from "@octokit/auth-app";
import { Octokit } from "@octokit/rest";

export type InstallationOctokit = Octokit;

export interface GitHubAppCredentials {
  appId: number;
  privateKey: string;
  baseUrl?: string;
}

export interface InstallationClientFactoryOptions extends GitHubAppCredentials {
  userAgent?: string;
  maxCachedInstallations?: number;
}

function validateCredentials(credentials: GitHubAppCredentials): void {
  if (!Number.isSafeInteger(credentials.appId) || credentials.appId <= 0) {
    throw new TypeError("GitHub App ID must be a positive safe integer");
  }
  if (!credentials.privateKey.includes("BEGIN") || !credentials.privateKey.includes("PRIVATE KEY")) {
    throw new TypeError("GitHub App private key must be a PEM private key");
  }
}

/** Creates an Octokit client authenticated as the GitHub App itself (JWT). */
export function createAppOctokit(credentials: GitHubAppCredentials): Octokit {
  validateCredentials(credentials);
  return new Octokit({
    authStrategy: createAppAuth,
    auth: { appId: credentials.appId, privateKey: credentials.privateKey },
    ...(credentials.baseUrl ? { baseUrl: credentials.baseUrl } : {}),
    userAgent: "OctoForge/0.1.0"
  });
}

/** Returns a memoized installation-scoped Octokit client factory. Octokit's auth strategy manages token refresh. */
export function createInstallationClientFactory(options: InstallationClientFactoryOptions): (installationId: number) => Octokit {
  validateCredentials(options);
  const clients = new Map<number, Octokit>();
  const maxCachedInstallations = options.maxCachedInstallations ?? 1_000;
  if (!Number.isSafeInteger(maxCachedInstallations) || maxCachedInstallations <= 0) throw new TypeError("maxCachedInstallations must be a positive integer");
  return (installationId: number): Octokit => {
    if (!Number.isSafeInteger(installationId) || installationId <= 0) {
      throw new TypeError("Installation ID must be a positive safe integer");
    }
    const cached = clients.get(installationId);
    if (cached) {
      clients.delete(installationId);
      clients.set(installationId, cached);
      return cached;
    }
    const client = new Octokit({
      authStrategy: createAppAuth,
      auth: { appId: options.appId, privateKey: options.privateKey, installationId },
      ...(options.baseUrl ? { baseUrl: options.baseUrl } : {}),
      userAgent: options.userAgent ?? "OctoForge/0.1.0"
    });
    clients.set(installationId, client);
    if (clients.size > maxCachedInstallations) {
      const oldest = clients.keys().next().value as number | undefined;
      if (oldest !== undefined) clients.delete(oldest);
    }
    return client;
  };
}

export type PermissionLevel = "read" | "write";
export type PermissionSet = Readonly<Record<string, PermissionLevel>>;

const permissionRank: Record<PermissionLevel | "admin", number> = { read: 1, write: 2, admin: 3 };

export interface PermissionCheckResult {
  ok: boolean;
  missing: Array<{ permission: string; required: PermissionLevel; granted?: string }>;
}

/** Checks a plugin's requested permissions against the permissions granted to an installation. */
export function checkInstallationPermissions(required: PermissionSet, granted: Readonly<Record<string, string>>): PermissionCheckResult {
  const missing: PermissionCheckResult["missing"] = [];
  for (const [permission, level] of Object.entries(required)) {
    const actual = granted[permission];
    const normalized = actual === "read" || actual === "write" || actual === "admin" ? actual : undefined;
    if (!normalized || permissionRank[normalized] < permissionRank[level]) {
      missing.push({ permission, required: level, ...(actual ? { granted: actual } : {}) });
    }
  }
  return { ok: missing.length === 0, missing };
}
