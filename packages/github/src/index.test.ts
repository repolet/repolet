import { describe, expect, it } from "vitest";
import { checkInstallationPermissions } from "./index.js";

describe("checkInstallationPermissions", () => {
  it("accepts equal or stronger grants", () => {
    expect(
      checkInstallationPermissions(
        { issues: "read", contents: "write" },
        { issues: "write", contents: "write" }
      ).ok
    ).toBe(true);
  });
  it("accepts admin grants as stronger than write", () => {
    expect(checkInstallationPermissions({ issues: "write" }, { issues: "admin" }).ok).toBe(true);
  });
  it("reports missing or insufficient grants", () => {
    const result = checkInstallationPermissions(
      { issues: "write", contents: "read" },
      { issues: "read" }
    );
    expect(result.ok).toBe(false);
    expect(result.missing).toEqual([
      { permission: "issues", required: "write", granted: "read" },
      { permission: "contents", required: "read" }
    ]);
  });
});

import { generateKeyPairSync } from "node:crypto";
import { createInstallationClientFactory } from "./index.js";

describe("createInstallationClientFactory", () => {
  function key(): string {
    const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
    return pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  }

  it("caches installation-scoped clients and exposes explicit cache eviction", () => {
    const factory = createInstallationClientFactory({
      appId: 123,
      privateKey: key(),
      maxCachedInstallations: 1
    });
    const first = factory(1);
    expect(factory(1)).toBe(first);
    expect(factory.cachedInstallations).toBe(1);
    const second = factory(2);
    expect(second).not.toBe(first);
    expect(factory.cachedInstallations).toBe(1);
    expect(factory.evictInstallation(2)).toBe(true);
    expect(factory.cachedInstallations).toBe(0);
    factory.clear();
  });

  it("rejects non-RSA, weak or malformed credentials before creating clients", () => {
    expect(() => createInstallationClientFactory({ appId: 1, privateKey: "not-a-key" })).toThrow(
      "valid PEM"
    );
    expect(() => createInstallationClientFactory({ appId: 0, privateKey: key() })).toThrow(
      "positive safe integer"
    );
    const weak = generateKeyPairSync("rsa", { modulusLength: 1024 })
      .privateKey.export({ type: "pkcs8", format: "pem" })
      .toString();
    expect(() => createInstallationClientFactory({ appId: 1, privateKey: weak })).toThrow(
      "at least 2048 bits"
    );
    expect(() =>
      createInstallationClientFactory({
        appId: 1,
        privateKey: key(),
        baseUrl: "https://user:pass@example.com"
      })
    ).toThrow("must not contain credentials");
  });
});
