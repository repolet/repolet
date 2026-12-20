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

export function validateConfig(value: unknown): OctoForgeConfig {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new ConfigurationError("Configuration root must be an object");
  }
  const record = value as Record<string, unknown>;
  if (record["version"] !== 1) throw new ConfigurationError('Configuration must declare "version: 1"');
  const plugins = record["plugins"];
  if (plugins === null || typeof plugins !== "object" || Array.isArray(plugins)) {
    throw new ConfigurationError('Configuration "plugins" must be an object');
  }
  const normalized: Record<string, PluginConfig> = {};
  for (const [name, config] of Object.entries(plugins as Record<string, unknown>)) {
    if (!/^[a-z0-9][a-z0-9._-]*$/i.test(name)) throw new ConfigurationError(`Invalid plugin key: ${name}`);
    if (config === null || typeof config !== "object" || Array.isArray(config)) {
      throw new ConfigurationError(`Plugin config "${name}" must be an object`);
    }
    const pluginConfig = config as Record<string, unknown>;
    if (pluginConfig["enabled"] !== undefined && typeof pluginConfig["enabled"] !== "boolean") {
      throw new ConfigurationError(`Plugin "${name}" option "enabled" must be a boolean`);
    }
    normalized[name] = pluginConfig as PluginConfig;
  }
  return { version: 1, plugins: normalized };
}

export async function loadConfig(path = ".github/octoforge.yml"): Promise<OctoForgeConfig> {
  let source: string;
  try {
    source = await readFile(path, "utf8");
  } catch (error) {
    throw new ConfigurationError(`Unable to read configuration file: ${path}`, { cause: error });
  }
  let parsed: unknown;
  try {
    parsed = parse(source, { uniqueKeys: true, prettyErrors: true });
  } catch (error) {
    throw new ConfigurationError(`Invalid YAML in ${path}`, { cause: error });
  }
  return validateConfig(parsed);
}
