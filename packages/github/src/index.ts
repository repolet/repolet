import { createPrivateKey } from "node:crypto";
import { createAppAuth } from "@octokit/auth-app";
import { Octokit } from "@octokit/rest";

export type InstallationOctokit = Octokit;

export interface GitHubAppCredentials {
  appId: number;
  privateKey: string;
  baseUrl?: string;
  userAgent?: string;
}

export interface InstallationClientFactoryOptions extends GitHubAppCredentials {
  maxCachedInstallations?: number;
}

export interface InstallationClientFactory {
  (installationId: number): Octokit;
  evictInstallation(installationId: number): boolean;
  clear(): void;
  readonly cachedInstallations: number;
}

function validateCredentials(credentials: GitHubAppCredentials): void {
  if (!Number.isSafeInteger(credentials.appId) || credentials.appId <= 0) {
    throw new TypeError("GitHub App ID must be a positive safe integer");
  }
  if (typeof credentials.privateKey !== "string" || credentials.privateKey.length === 0) {
    throw new TypeError("GitHub App private key is required");
  }
  let key;
  try {
    key = createPrivateKey(credentials.privateKey);
  } catch (error) {
    throw new TypeError("GitHub App private key must be a valid PEM-encoded private key", {
      cause: error
    });
  }
  if (key.asymmetricKeyType !== "rsa") {
    throw new TypeError("GitHub App private key must be an RSA private key");
  }
  if ((key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) {
    throw new TypeError("GitHub App RSA private key must be at least 2048 bits");
  }
  if (credentials.baseUrl !== undefined) {
    let parsed: URL;
    try {
      parsed = new URL(credentials.baseUrl);
    } catch (error) {
      throw new TypeError("GitHub API baseUrl must be a valid URL", { cause: error });
    }
    if (
      parsed.protocol !== "https:" &&
      parsed.hostname !== "localhost" &&
      parsed.hostname !== "127.0.0.1"
    ) {
      throw new TypeError("GitHub API baseUrl must use HTTPS unless targeting localhost");
    }
    if (parsed.username || parsed.password || parsed.search || parsed.hash) {
      throw new TypeError(
        "GitHub API baseUrl must not contain credentials, query parameters or fragments"
      );
    }
  }
}

function createOctokit(credentials: GitHubAppCredentials, installationId?: number): Octokit {
  return new Octokit({
    authStrategy: createAppAuth,
    auth: {
      appId: credentials.appId,
      privateKey: credentials.privateKey,
      ...(installationId !== undefined ? { installationId } : {})
    },
    ...(credentials.baseUrl ? { baseUrl: credentials.baseUrl } : {}),
    userAgent: credentials.userAgent ?? "OctoForge/1.2.0"
  });
}

/** Creates an Octokit client authenticated as the GitHub App itself (JWT). */
export function createAppOctokit(credentials: GitHubAppCredentials): Octokit {
  validateCredentials(credentials);
  return createOctokit(credentials);
}

/**
 * Returns an LRU-cached installation-scoped Octokit factory. Octokit's auth strategy
 * handles installation-token creation and refresh. Use evictInstallation after
 * `installation.deleted` to remove a cached client for a removed installation.
 */
export function createInstallationClientFactory(
  options: InstallationClientFactoryOptions
): InstallationClientFactory {
  validateCredentials(options);
  const clients = new Map<number, Octokit>();
  const maxCachedInstallations = options.maxCachedInstallations ?? 1_000;
  if (!Number.isSafeInteger(maxCachedInstallations) || maxCachedInstallations <= 0) {
    throw new TypeError("maxCachedInstallations must be a positive integer");
  }

  const factory = ((installationId: number): Octokit => {
    if (!Number.isSafeInteger(installationId) || installationId <= 0) {
      throw new TypeError("Installation ID must be a positive safe integer");
    }
    const cached = clients.get(installationId);
    if (cached) {
      clients.delete(installationId);
      clients.set(installationId, cached);
      return cached;
    }
    const client = createOctokit(options, installationId);
    clients.set(installationId, client);
    if (clients.size > maxCachedInstallations) {
      const oldest = clients.keys().next().value as number | undefined;
      if (oldest !== undefined) clients.delete(oldest);
    }
    return client;
  }) as InstallationClientFactory;

  factory.evictInstallation = (installationId: number): boolean => clients.delete(installationId);
  factory.clear = (): void => {
    clients.clear();
  };
  Object.defineProperty(factory, "cachedInstallations", {
    enumerable: true,
    get: () => clients.size
  });
  return factory;
}

export type PermissionLevel = "read" | "write";
export type PermissionSet = Readonly<Record<string, PermissionLevel>>;

const permissionRank: Readonly<Record<PermissionLevel | "admin", number>> = {
  read: 1,
  write: 2,
  admin: 3
};

export interface PermissionCheckResult {
  ok: boolean;
  missing: Array<{ permission: string; required: PermissionLevel; granted?: string }>;
}

/** Checks requested plugin permissions against a GitHub installation's granted permissions. */
export function checkInstallationPermissions(
  required: PermissionSet,
  granted: Readonly<Record<string, string>>
): PermissionCheckResult {
  const missing: PermissionCheckResult["missing"] = [];
  for (const [permission, level] of Object.entries(required)) {
    if (level !== "read" && level !== "write")
      throw new TypeError(`Unknown required permission level for ${permission}`);
    const actual = granted[permission];
    const normalized =
      actual === "read" || actual === "write" || actual === "admin" ? actual : undefined;
    if (!normalized || permissionRank[normalized] < permissionRank[level]) {
      missing.push({ permission, required: level, ...(actual ? { granted: actual } : {}) });
    }
  }
  return { ok: missing.length === 0, missing };
}
