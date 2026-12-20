import { describe, expect, it } from "vitest";
import { matchingLabels } from "./index.js";

describe("matchingLabels", () => {
  it("matches case-insensitively and deduplicates labels", () => {
    expect(
      matchingLabels("Login fails on startup", [
        { pattern: "login", labels: ["bug", "needs-triage"] },
        { pattern: "startup", labels: ["bug"] }
      ])
    ).toEqual(["bug", "needs-triage"]);
  });
  it("treats pattern text literally instead of executing regular expressions", () => {
    expect(matchingLabels("issue [urgent]", [{ pattern: "[urgent]", labels: ["triage"] }])).toEqual(
      ["triage"]
    );
  });
  it("ignores empty, oversized and invalid labels", () => {
    expect(
      matchingLabels("issue", [
        { pattern: "", labels: ["bug"] },
        { pattern: "issue", labels: ["", "x".repeat(51)] }
      ])
    ).toEqual([]);
  });
});
