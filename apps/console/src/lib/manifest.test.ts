import { describe, expect, it } from "vitest";
import { buildManifest, draftFromManifest, validateBasicInfo, validateStep } from "./manifest";
import { createDefaultDraft } from "./store";

describe("GitHub App builder manifest", () => {
  it("creates a manifest with least-privilege selections and required metadata access", () => {
    const draft = createDefaultDraft();
    const manifest = buildManifest(draft);
    expect(manifest.name).toBe("OctoForge Awesome Bot");
    expect(manifest.hook_attributes).toEqual({ url: draft.webhookUrl, active: true });
    expect(manifest.default_permissions).toMatchObject({ issues: "write", pull_requests: "write" });
    expect(manifest.default_permissions).not.toHaveProperty("metadata");
    expect(manifest.default_events).toEqual(["issue_comment", "issues", "pull_request"]);
    expect(manifest.public).toBe(false);
  });

  it("rejects insecure homepage and webhook URLs", () => {
    const draft = createDefaultDraft();
    draft.homepageUrl = "http://example.com";
    draft.webhookUrl = "http://example.com/hooks";
    const issues = validateBasicInfo(draft);
    expect(issues.filter((issue) => issue.field === "homepageUrl")).toHaveLength(1);
    expect(issues.filter((issue) => issue.field === "webhookUrl")).toHaveLength(1);
  });

  it("rejects app names longer than GitHub's 34-character limit", () => {
    const draft = createDefaultDraft();
    draft.name = "a".repeat(35);
    expect(validateBasicInfo(draft).some((issue) => issue.field === "name")).toBe(true);
  });

  it("requires a non-metadata permission and at least one event", () => {
    const draft = createDefaultDraft();
    draft.permissions = { metadata: "read" };
    draft.events = [];
    expect(validateStep(draft, 1)).toHaveLength(1);
    expect(validateStep(draft, 2)).toHaveLength(1);
  });

  it("imports a GitHub App manifest into an editable draft", () => {
    const imported = draftFromManifest({
      name: "Imported Bot",
      description: "Imported from GitHub.",
      url: "https://example.com",
      hook_attributes: { url: "https://example.com/webhooks/github", active: true },
      callback_urls: ["https://example.com/callback"],
      public: true,
      default_permissions: { issues: "write", metadata: "read" },
      default_events: ["issues", "issue_comment"]
    });
    expect(imported.name).toBe("Imported Bot");
    expect(imported.installScope).toBe("any");
    expect(imported.permissions.issues).toBe("write");
    expect(imported.events).toEqual(["issues", "issue_comment"]);
  });
});
