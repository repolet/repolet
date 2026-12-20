import { describe, expect, it } from "vitest";
import { validateConfig } from "./index.js";

describe("validateConfig", () => {
  it("accepts versioned plugin configuration", () => {
    expect(validateConfig({ version: 1, plugins: { "auto-label": { enabled: true, rules: [] } } }).plugins["auto-label"]?.enabled).toBe(true);
  });
  it("rejects invalid version and plugin options", () => {
    expect(() => validateConfig({ version: 2, plugins: {} })).toThrow("version: 1");
    expect(() => validateConfig({ version: 1, plugins: { stale: { enabled: "yes" } } })).toThrow("must be a boolean");
  });
});
