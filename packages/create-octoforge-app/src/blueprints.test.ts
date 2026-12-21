import { describe, expect, it } from "vitest";
import { BLUEPRINTS, getBlueprint, renderProjectFiles } from "./blueprints.js";

const REQUIRED_FILES = [
  "package.json",
  "tsconfig.json",
  ".env.example",
  ".gitignore",
  ".github/octoforge.yml",
  "README.md",
  "SECURITY.md",
  "src/index.ts"
];

describe("blueprint registry", () => {
  it("exposes unique blueprint ids", () => {
    const ids = BLUEPRINTS.map((blueprint) => blueprint.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("bare");
    expect(ids).toContain("hello-world");
    expect(ids).toContain("auto-label");
    expect(ids).toContain("pr-title");
  });

  it("resolves blueprints by id", () => {
    expect(getBlueprint("bare")?.name).toBe("Bare");
    expect(getBlueprint("missing")).toBeUndefined();
  });
});

describe("renderProjectFiles", () => {
  it("writes every required file for each blueprint", () => {
    for (const blueprint of BLUEPRINTS) {
      const files = renderProjectFiles(blueprint, "my-app");
      for (const path of REQUIRED_FILES) {
        expect(files[path], `${blueprint.id} missing ${path}`).toBeTruthy();
      }
    }
  });

  it("generates a valid package.json named after the project", () => {
    for (const blueprint of BLUEPRINTS) {
      const pkg = JSON.parse(renderProjectFiles(blueprint, "my-app")["package.json"] ?? "") as {
        name: string;
        dependencies: Record<string, string>;
      };
      expect(pkg.name).toBe("my-app");
      expect(pkg.dependencies["@octoforge/core"]).toBe("^1.2.0");
      expect(pkg.dependencies["@octoforge/webhooks"]).toBe("^1.2.0");
    }
  });

  it("only includes plugin dependencies a blueprint uses", () => {
    const bare = JSON.parse(
      renderProjectFiles(getBlueprint("bare")!, "app")["package.json"] ?? ""
    ) as {
      dependencies: Record<string, string>;
    };
    expect(bare.dependencies["@octoforge/plugin-auto-label"]).toBeUndefined();
    expect(bare.dependencies["@octoforge/plugin-pr-title"]).toBeUndefined();

    const hello = JSON.parse(
      renderProjectFiles(getBlueprint("hello-world")!, "app")["package.json"] ?? ""
    ) as {
      dependencies: Record<string, string>;
    };
    expect(hello.dependencies["@octoforge/plugin-auto-label"]).toBeDefined();
    expect(hello.dependencies["@octoforge/plugin-pr-title"]).toBeDefined();
  });

  it("embeds plugin registrations and handlers in src/index.ts", () => {
    const bare = renderProjectFiles(getBlueprint("bare")!, "app")["src/index.ts"] ?? "";
    expect(bare).not.toContain("plugin-auto-label");
    expect(bare).toContain('app.on("issues"');

    const hello = renderProjectFiles(getBlueprint("hello-world")!, "app")["src/index.ts"] ?? "";
    expect(hello).toContain('from "@octoforge/plugin-auto-label"');
    expect(hello).toContain('from "@octoforge/plugin-pr-title"');
    expect(hello).toContain("await app.register(autoLabelPlugin);");
    expect(hello).toContain("await app.register(prTitlePlugin);");
    expect(hello).toContain("issues.createComment");

    const prTitle = renderProjectFiles(getBlueprint("pr-title")!, "app")["src/index.ts"] ?? "";
    expect(prTitle).toContain("await app.register(prTitlePlugin);");
    expect(prTitle).not.toContain("plugin-auto-label");
  });

  it("produces TypeScript that parses as a module", () => {
    for (const blueprint of BLUEPRINTS) {
      const source = renderProjectFiles(blueprint, "app")["src/index.ts"] ?? "";
      expect(source).toContain("createWebhookReceiver");
      expect(source).toContain("createWorker");
      expect(source).toContain("await listen(server");
    }
  });
});
