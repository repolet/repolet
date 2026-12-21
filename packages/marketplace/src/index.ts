import { createHash, verify, type KeyObject } from "node:crypto";

export interface MarketplacePlugin {
  name: string;
  version: string;
  description: string;
  publisher: { id: string; displayName: string };
  manifestUrl: string;
  packageUrl: string;
  integrity: `sha512-${string}`;
  events: string[];
  permissions: Record<string, "read" | "write">;
  tags?: string[];
}

export interface RegistryPayload {
  schemaVersion: 1;
  generatedAt: string;
  plugins: MarketplacePlugin[];
}

/** The signature is Ed25519 over the exact UTF-8 bytes in payload. */
export interface SignedRegistryEnvelope {
  keyId: string;
  payload: string;
  signature: string;
}

export interface PluginTrustPolicy {
  allowedPublishers?: readonly string[];
  allowedPermissions?: Readonly<Record<string, "read" | "write">>;
  allowedPackageHosts?: readonly string[];
  requireHttps?: boolean;
  maxManifestBytes?: number;
}

export interface VerifiedRegistry {
  keyId: string;
  payload: RegistryPayload;
  payloadSha256: string;
}

const NAME = /^@octoforge\/plugin-[a-z0-9][a-z0-9-]{0,62}$/;
const VERSION =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const EVENT = /^[a-z][a-z0-9_]*(?:\.[a-z0-9_]+)?$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function assertString(value: unknown, label: string, max = 2048): asserts value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > max) {
    throw new TypeError(`${label} must be a non-empty string of at most ${max} characters`);
  }
}

function validatePlugin(input: unknown, policy: PluginTrustPolicy): MarketplacePlugin {
  if (!isRecord(input)) throw new TypeError("Plugin entry must be an object");
  assertString(input["name"], "plugin.name", 80);
  assertString(input["version"], "plugin.version", 128);
  assertString(input["description"], "plugin.description", 500);
  if (!NAME.test(input["name"]))
    throw new TypeError(`Invalid marketplace plugin name: ${input["name"]}`);
  if (!VERSION.test(input["version"]))
    throw new TypeError(`Invalid semantic version: ${input["version"]}`);
  if (!isRecord(input["publisher"])) throw new TypeError("plugin.publisher must be an object");
  assertString(input["publisher"]["id"], "plugin.publisher.id", 128);
  assertString(input["publisher"]["displayName"], "plugin.publisher.displayName", 128);
  if (policy.allowedPublishers && !policy.allowedPublishers.includes(input["publisher"]["id"])) {
    throw new Error(`Publisher is not trusted: ${input["publisher"]["id"]}`);
  }
  for (const field of ["manifestUrl", "packageUrl"] as const) {
    assertString(input[field], `plugin.${field}`);
    const url = new URL(input[field]);
    if (url.protocol !== "https:" && (policy.requireHttps ?? true))
      throw new TypeError(`${field} must use HTTPS`);
    if (
      url.protocol !== "https:" &&
      !(url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1"))
    )
      throw new TypeError(`${field} must use HTTPS (or loopback HTTP for local tests)`);
    if (policy.allowedPackageHosts && !policy.allowedPackageHosts.includes(url.host)) {
      throw new Error(`${field} host is not allowed: ${url.host}`);
    }
  }
  assertString(input["integrity"], "plugin.integrity", 256);
  if (
    !input["integrity"].startsWith("sha512-") ||
    !/^[A-Za-z0-9+/]+=*$/.test(input["integrity"].slice(7)) ||
    Buffer.from(input["integrity"].slice(7), "base64").byteLength !== 64
  ) {
    throw new TypeError("plugin.integrity must be a base64 SHA-512 integrity value");
  }
  if (
    !Array.isArray(input["events"]) ||
    !input["events"].every((event) => typeof event === "string" && EVENT.test(event))
  ) {
    throw new TypeError("plugin.events must contain valid GitHub event names");
  }
  if (!isRecord(input["permissions"])) throw new TypeError("plugin.permissions must be an object");
  const permissions: Record<string, "read" | "write"> = {};
  for (const [name, level] of Object.entries(input["permissions"])) {
    if (!/^[a-z][a-z0-9_]*$/.test(name) || (level !== "read" && level !== "write")) {
      throw new TypeError(`Invalid permission declaration: ${name}`);
    }
    const allowed = policy.allowedPermissions?.[name];
    if (policy.allowedPermissions && (!allowed || (level === "write" && allowed !== "write"))) {
      throw new Error(`Plugin requests a permission not allowed by policy: ${name}:${level}`);
    }
    permissions[name] = level;
  }
  const tags = input["tags"];
  if (
    tags !== undefined &&
    (!Array.isArray(tags) || !tags.every((tag) => typeof tag === "string" && tag.length <= 40))
  ) {
    throw new TypeError("plugin.tags must be an array of short strings");
  }
  return {
    name: input["name"],
    version: input["version"],
    description: input["description"],
    publisher: { id: input["publisher"]["id"], displayName: input["publisher"]["displayName"] },
    manifestUrl: input["manifestUrl"] as string,
    packageUrl: input["packageUrl"] as string,
    integrity: input["integrity"] as `sha512-${string}`,
    events: [...input["events"]] as string[],
    permissions,
    ...(tags ? { tags: [...tags] as string[] } : {})
  };
}

export function validateMarketplacePlugin(
  input: unknown,
  policy: PluginTrustPolicy = {}
): MarketplacePlugin {
  return validatePlugin(input, policy);
}

export function verifyRegistryEnvelope(
  envelopeInput: unknown,
  publicKey: string | Buffer | KeyObject,
  policy: PluginTrustPolicy = {}
): VerifiedRegistry {
  if (!isRecord(envelopeInput)) throw new TypeError("Registry envelope must be an object");
  assertString(envelopeInput["keyId"], "registry.keyId", 128);
  assertString(envelopeInput["payload"], "registry.payload", policy.maxManifestBytes ?? 5_000_000);
  if (Buffer.byteLength(envelopeInput["payload"], "utf8") > (policy.maxManifestBytes ?? 5_000_000))
    throw new TypeError("registry.payload exceeds the configured byte limit");
  assertString(envelopeInput["signature"], "registry.signature", 1024);
  const signature = Buffer.from(envelopeInput["signature"], "base64");
  if (
    !signature.length ||
    !verify(null, Buffer.from(envelopeInput["payload"], "utf8"), publicKey, signature)
  ) {
    throw new Error("Registry signature verification failed");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(envelopeInput["payload"]);
  } catch {
    throw new TypeError("Signed registry payload is not valid JSON");
  }
  if (
    !isRecord(parsed) ||
    parsed["schemaVersion"] !== 1 ||
    typeof parsed["generatedAt"] !== "string" ||
    !Number.isFinite(Date.parse(parsed["generatedAt"])) ||
    !Array.isArray(parsed["plugins"])
  ) {
    throw new TypeError("Registry payload has an unsupported or invalid schema");
  }
  const plugins = parsed["plugins"].map((entry) => validatePlugin(entry, policy));
  const names = new Set<string>();
  for (const plugin of plugins) {
    const identity = `${plugin.name}@${plugin.version}`;
    if (names.has(identity)) throw new TypeError(`Duplicate registry entry: ${identity}`);
    names.add(identity);
  }
  return {
    keyId: envelopeInput["keyId"],
    payload: { schemaVersion: 1, generatedAt: parsed["generatedAt"], plugins },
    payloadSha256: createHash("sha256").update(envelopeInput["payload"]).digest("hex")
  };
}

export class MarketplaceClient {
  constructor(
    private readonly options: {
      registryUrl: string;
      publicKey: string | Buffer;
      fetch?: typeof fetch;
      policy?: PluginTrustPolicy;
      timeoutMs?: number;
    }
  ) {
    const url = new URL(options.registryUrl);
    if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
      throw new TypeError("Marketplace registry URL must use HTTPS");
    }
    if (!options.publicKey) throw new TypeError("A pinned registry public key is required");
  }

  async list(): Promise<MarketplacePlugin[]> {
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(new Error("Marketplace request timed out")),
      this.options.timeoutMs ?? 10_000
    );
    try {
      const response = await (this.options.fetch ?? fetch)(this.options.registryUrl, {
        headers: { accept: "application/json" },
        signal: controller.signal,
        redirect: "error"
      });
      if (!response.ok) throw new Error(`Marketplace returned HTTP ${response.status}`);
      const limit = this.options.policy?.maxManifestBytes ?? 5_000_000;
      const contentLength = Number(response.headers.get("content-length") ?? 0);
      if (contentLength > limit)
        throw new Error("Marketplace response exceeds the configured size limit");
      if (!response.body) throw new Error("Marketplace response has no body");
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > limit) {
            await reader.cancel();
            throw new Error("Marketplace response exceeds the configured size limit");
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      const text = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
      const verified = verifyRegistryEnvelope(
        JSON.parse(text) as unknown,
        this.options.publicKey,
        this.options.policy
      );
      return verified.payload.plugins;
    } finally {
      clearTimeout(timeout);
    }
  }

  async search(query: string): Promise<MarketplacePlugin[]> {
    if (typeof query !== "string" || query.trim().length > 100)
      throw new TypeError("Search query must be at most 100 characters");
    const normalized = query.trim().toLocaleLowerCase("en-US");
    if (!normalized) return this.list();
    return (await this.list()).filter((plugin) =>
      `${plugin.name} ${plugin.description} ${plugin.tags?.join(" ") ?? ""}`
        .toLocaleLowerCase("en-US")
        .includes(normalized)
    );
  }
}
