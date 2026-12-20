import { readFile } from "node:fs/promises";
import { parse } from "yaml";
import { ConfigurationError } from "@octoforge/core";

export interface PluginConfig {
  enabled?: boolean;
  [key: string]: unknown;
}

export interface OctoForgeConfig {
  version: 1;
  plugins: Record<string, PluginConfig>;
}

const PLUGIN_NAME_PATTERN = /^[a-z0-9][a-z0-9._-]*$/i;
const RESERVED_PLUGIN_NAMES = new Set(["__proto__", "prototype", "constructor"]);
const MAX_CONFIG_DEPTH = 20;
const MAX_COLLECTION_SIZE = 1_000;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function normalizeValue(
  value: unknown,
  path: string,
  depth: number,
  seen: WeakSet<object>
): unknown {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new ConfigurationError(`${path} must be a finite number`);
    return value;
  }
  if (depth > MAX_CONFIG_DEPTH)
    throw new ConfigurationError(
      `${path} exceeds the maximum nesting depth of ${MAX_CONFIG_DEPTH}`
    );
  if (Array.isArray(value)) {
    if (value.length > MAX_COLLECTION_SIZE)
      throw new ConfigurationError(`${path} contains too many items`);
    if (seen.has(value)) throw new ConfigurationError(`${path} contains a cyclic YAML alias`);
    seen.add(value);
    const output = value.map((item, index) =>
      normalizeValue(item, `${path}[${index}]`, depth + 1, seen)
    );
    seen.delete(value);
    return Object.freeze(output);
  }
  if (isPlainRecord(value)) {
    const entries = Object.entries(value);
    if (entries.length > MAX_COLLECTION_SIZE)
      throw new ConfigurationError(`${path} contains too many keys`);
    if (seen.has(value)) throw new ConfigurationError(`${path} contains a cyclic YAML alias`);
    seen.add(value);
    const output = Object.create(null) as Record<string, unknown>;
    for (const [key, child] of entries) {
      if (key.length === 0 || key.length > 256)
        throw new ConfigurationError(`${path} contains an invalid key`);
      output[key] = normalizeValue(child, `${path}.${key}`, depth + 1, seen);
    }
    seen.delete(value);
    return Object.freeze(output);
  }
  throw new ConfigurationError(`${path} contains an unsupported YAML value`);
}

export function validateConfig(value: unknown): OctoForgeConfig {
  if (!isPlainRecord(value))
    throw new ConfigurationError("Configuration root must be a plain object");
  const unknownKeys = Object.keys(value).filter((key) => key !== "version" && key !== "plugins");
  if (unknownKeys.length > 0)
    throw new ConfigurationError(`Unknown configuration field(s): ${unknownKeys.join(", ")}`);
  if (value["version"] !== 1)
    throw new ConfigurationError('Configuration must declare "version: 1"');
  const rawPlugins = value["plugins"];
  if (!isPlainRecord(rawPlugins))
    throw new ConfigurationError('Configuration "plugins" must be an object');

  const normalized = Object.create(null) as Record<string, PluginConfig>;
  for (const [name, config] of Object.entries(rawPlugins)) {
    if (!PLUGIN_NAME_PATTERN.test(name) || RESERVED_PLUGIN_NAMES.has(name.toLowerCase())) {
      throw new ConfigurationError(`Invalid plugin key: ${name}`);
    }
    if (!isPlainRecord(config))
      throw new ConfigurationError(`Plugin config "${name}" must be an object`);
    if (config["enabled"] !== undefined && typeof config["enabled"] !== "boolean") {
      throw new ConfigurationError(`Plugin "${name}" option "enabled" must be a boolean`);
    }
    normalized[name] = normalizeValue(
      config,
      `plugins.${name}`,
      0,
      new WeakSet<object>()
    ) as PluginConfig;
  }
  return Object.freeze({ version: 1, plugins: Object.freeze(normalized) });
}

export interface LoadConfigOptions {
  maxBytes?: number;
}

export async function loadConfig(
  path = ".github/octoforge.yml",
  options: LoadConfigOptions = {}
): Promise<OctoForgeConfig> {
  const maxBytes = options.maxBytes ?? 1_000_000;
  if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0)
    throw new TypeError("maxBytes must be a positive integer");
  let source: string;
  try {
    source = await readFile(path, "utf8");
  } catch (error) {
    throw new ConfigurationError(`Unable to read configuration file: ${path}`, { cause: error });
  }
  if (Buffer.byteLength(source, "utf8") > maxBytes) {
    throw new ConfigurationError(`Configuration file exceeds the ${maxBytes}-byte size limit`);
  }
  let parsed: unknown;
  try {
    parsed = parse(source, { uniqueKeys: true, prettyErrors: true, maxAliasCount: 100 });
  } catch (error) {
    throw new ConfigurationError(`Invalid YAML in ${path}`, { cause: error });
  }
  return validateConfig(parsed);
}
