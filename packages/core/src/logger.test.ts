import { afterEach, describe, expect, it, vi } from "vitest";
import { createConsoleLogger } from "./logger.js";

afterEach(() => vi.restoreAllMocks());

describe("createConsoleLogger", () => {
  it("redacts secret fields and common token formats", () => {
    const write = vi.spyOn(console, "info").mockImplementation(() => undefined);
    createConsoleLogger("info").info("request completed", {
      token: "do-not-log-this",
      detail: "Bearer ghp_123456789012345678901234567890123456"
    });
    const line = String(write.mock.calls[0]?.[0]);
    expect(line).not.toContain("do-not-log-this");
    expect(line).not.toContain("ghp_123456789012345678901234567890123456");
    expect(line).toContain("[REDACTED]");
  });

  it("does not crash when log fields contain cycles", () => {
    const write = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const circular: Record<string, unknown> = {};
    circular["self"] = circular;
    createConsoleLogger("debug").warn("circular", circular);
    expect(String(write.mock.calls[0]?.[0])).toContain("Circular");
  });
});
