import { describe, expect, it } from "vitest";
import { Application } from "@octoforge/core";
import { createMockOctokit } from "@octoforge/testing";
import type { InstallationOctokit } from "@octoforge/github";
import { createPrTitlePlugin, prTitlePlugin, validatePrTitle } from "./index.js";

describe("validatePrTitle", () => {
  it.each([
    "feat(api): add pagination",
    "fix: handle missing installation",
    "docs(readme): clarify setup",
    "feat(api)!: remove legacy response"
  ])("accepts %s", (title: string) => {
    expect(validatePrTitle(title).valid).toBe(true);
  });

  it.each(["Add pagination", "unknown(api): do something", "feat(api): ", "", " ".repeat(201)])(
    "rejects %j",
    (title: string) => {
      expect(validatePrTitle(title).valid).toBe(false);
    }
  );

  it("supports a constrained custom type list", () => {
    expect(validatePrTitle("feature(api): add pagination", ["feature"]).valid).toBe(true);
    expect(validatePrTitle("feat(api): add pagination", ["feature"]).valid).toBe(false);
  });

  it("rejects unsafe custom type identifiers", () => {
    expect(() => validatePrTitle("feat: something", ["(.*)"])).toThrow("lowercase identifiers");
  });
});

describe("PR title plugin", () => {
  it("declares check-run permission and required webhook events", () => {
    expect(prTitlePlugin.manifest.permissions).toEqual({ checks: "write" });
    expect(prTitlePlugin.manifest.events).toContain("pull_request.edited");
  });

  it("publishes a successful check for a valid title", async () => {
    const { octokit, calls } = createMockOctokit();
    const app = new Application<InstallationOctokit>({
      octokitFactory: () => octokit as unknown as InstallationOctokit
    });
    await app.register(createPrTitlePlugin());
    await app.receive({
      id: "pr-valid",
      eventName: "pull_request.opened",
      action: "opened",
      installationId: 44,
      receivedAt: new Date().toISOString(),
      payload: {
        action: "opened",
        repository: { id: 10, name: "api", full_name: "acme/api", owner: { id: 1, login: "acme" } },
        pull_request: {
          id: 2,
          number: 12,
          title: "feat(api): add pagination",
          state: "open",
          body: null,
          head: { ref: "feature", sha: "abc123" },
          base: { ref: "main", sha: "def456" }
        }
      }
    });
    const call = calls.find((entry) => entry.method === "rest.checks.create");
    expect(call).toBeDefined();
    expect(call?.args[0]).toMatchObject({
      conclusion: "success",
      name: "OctoForge / PR title",
      head_sha: "abc123",
      external_id: "octoforge:pr-title:12"
    });
  });

  it("publishes a failing check for an invalid title", async () => {
    const { octokit, calls } = createMockOctokit();
    const app = new Application<InstallationOctokit>({
      octokitFactory: () => octokit as unknown as InstallationOctokit
    });
    await app.register(createPrTitlePlugin());
    await app.receive({
      id: "pr-invalid",
      eventName: "pull_request.edited",
      action: "edited",
      installationId: 44,
      receivedAt: new Date().toISOString(),
      payload: {
        action: "edited",
        repository: { id: 10, name: "api", full_name: "acme/api", owner: { id: 1, login: "acme" } },
        pull_request: {
          id: 2,
          number: 12,
          title: "Please fix this",
          state: "open",
          body: null,
          head: { ref: "feature", sha: "abc123" },
          base: { ref: "main", sha: "def456" }
        }
      }
    });
    const call = calls.find((entry) => entry.method === "rest.checks.create");
    expect(call?.args[0]).toMatchObject({
      conclusion: "failure",
      output: { title: "Pull request title needs attention" }
    });
  });
});
