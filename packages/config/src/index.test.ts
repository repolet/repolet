import { describe, expect, it } from "vitest";
import { validateConfig } from "./index.js";

describe("validateConfig", () => {
  it("accepts versioned plugin configuration", () => {
    expect(
      validateConfig({ version: 1, plugins: { "auto-label": { enabled: true, rules: [] } } })
        .plugins["auto-label"]?.enabled
    ).toBe(true);
  });
  it("rejects invalid version and plugin options", () => {
    expect(() => validateConfig({ version: 2, plugins: {} })).toThrow("version: 1");
    expect(() => validateConfig({ version: 1, plugins: { stale: { enabled: "yes" } } })).toThrow(
      "must be a boolean"
    );
  });
});

it("deep-freezes nested configuration and rejects unsupported or cyclic values", () => {
  const result = validateConfig({
    version: 1,
    plugins: { sample: { rules: [{ labels: ["bug"] }] } }
  });
  expect(Object.isFrozen(result.plugins["sample"])).toBe(true);
  expect(Object.isFrozen(result.plugins["sample"]?.["rules"])).toBe(true);
  expect(() => validateConfig({ version: 1, plugins: { sample: { date: new Date() } } })).toThrow(
    "unsupported YAML value"
  );
  const cyclic: Record<string, unknown> = {};
  cyclic["self"] = cyclic;
  expect(() => validateConfig({ version: 1, plugins: { sample: cyclic } })).toThrow(
    "cyclic YAML alias"
  );
});
