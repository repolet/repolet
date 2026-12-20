import { describe, expect, it } from "vitest";
import { checkInstallationPermissions } from "./index.js";

describe("checkInstallationPermissions", () => {
  it("accepts equal or stronger grants", () => {
    expect(checkInstallationPermissions({ issues: "read", contents: "write" }, { issues: "write", contents: "write" }).ok).toBe(true);
  });
  it("accepts admin grants as stronger than write", () => {
    expect(checkInstallationPermissions({ issues: "write" }, { issues: "admin" }).ok).toBe(true);
  });
  it("reports missing or insufficient grants", () => {
    const result = checkInstallationPermissions({ issues: "write", contents: "read" }, { issues: "read" });
    expect(result.ok).toBe(false);
    expect(result.missing).toEqual([{ permission: "issues", required: "write", granted: "read" }, { permission: "contents", required: "read" }]);
  });
});
