import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export interface Blueprint {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** Extra runtime dependencies beyond the OctoForge platform packages. */
  readonly dependencies: Readonly<Record<string, string>>;
  /** Plugin imports, `app.register(...)` calls and direct handlers injected into `src/index.ts`. */
  readonly pluginImports: string;
  readonly registrations: string;
  readonly handlers: string;
  /** Value for `requiredPermissions` in the generated `Application` options, if any. */
  readonly requiredPermissions?: string;
}

const BASE_DEPENDENCIES: Record<string, string> = {
  "@octoforge/adapter-node": "^1.2.0",
  "@octoforge/config": "^1.2.0",
  "@octoforge/core": "^1.2.0",
  "@octoforge/github": "^1.2.0",
  "@octoforge/queue": "^1.2.0",
  "@octoforge/webhooks": "^1.2.0"
};

const DEV_DEPENDENCIES: Record<string, string> = {
  "@types/node": "^26.6.12",
  tsx: "^4.20.6",
  typescript: "^5.9.3"
};

const WELCOME_HANDLER = `app.on("issues.opened", async (context) => {
  if (!context.octokit) throw new Error("Issue event is missing its GitHub App installation context");
  const { repository, issue } = context.payload;
  await context.octokit.rest.issues.createComment({
    owner: repository.owner.login,
    repo: repository.name,
    issue_number: issue.number,
    body: "Thanks for opening this issue! The OctoForge app has received it."
  });
  context.log.info("Welcome comment posted", { issueNumber: issue.number });
});

app.on("installation.deleted", (context) => {
  installationClients.evictInstallation(context.payload.installation.id);
  context.log.info("Evicted cached GitHub installation client");
});`;

const LOG_HANDLER = `app.on("issues", (context) => {
  context.log.info("GitHub event received", { eventName: context.eventName, action: context.action });
});`;

export const BLUEPRINTS: readonly Blueprint[] = [
  {
    id: "bare",
    name: "Bare",
    description:
      "Minimal webhook receiver, durable queue and worker with a logging handler. Start here and add your own logic.",
    dependencies: {},
    pluginImports: "",
    registrations: "",
    handlers: LOG_HANDLER,
    requiredPermissions: '{ issues: "read" }'
  },
  {
    id: "hello-world",
    name: "Hello World",
    description:
      "The full getting-started app: auto-labels issues and pull requests, validates PR titles and posts a welcome comment.",
    dependencies: {
      "@octoforge/plugin-auto-label": "^1.2.0",
      "@octoforge/plugin-pr-title": "^1.2.0"
    },
    pluginImports: `import { autoLabelPlugin } from "@octoforge/plugin-auto-label";
import { prTitlePlugin } from "@octoforge/plugin-pr-title";`,
    registrations: `await app.register(autoLabelPlugin);
await app.register(prTitlePlugin);`,
    handlers: WELCOME_HANDLER,
    requiredPermissions: '{ issues: "write" }'
  },
  {
    id: "auto-label",
    name: "Auto Label",
    description:
      "Labels new issues and pull requests from configurable title rules in .github/octoforge.yml.",
    dependencies: {
      "@octoforge/plugin-auto-label": "^1.2.0"
    },
    pluginImports: `import { autoLabelPlugin } from "@octoforge/plugin-auto-label";`,
    registrations: "await app.register(autoLabelPlugin);",
    handlers: "",
    requiredPermissions: '{ issues: "write", pull_requests: "write" }'
  },
  {
    id: "pr-title",
    name: "PR Title",
    description:
      "Validates pull request titles against Conventional Commits and reports a GitHub Check Run.",
    dependencies: {
      "@octoforge/plugin-pr-title": "^1.2.0"
    },
    pluginImports: `import { prTitlePlugin } from "@octoforge/plugin-pr-title";`,
    registrations: "await app.register(prTitlePlugin);",
    handlers: "",
    requiredPermissions: '{ checks: "write" }'
  }
];

export function getBlueprint(id: string): Blueprint | undefined {
  return BLUEPRINTS.find((blueprint) => blueprint.id === id);
}

const TEMPLATES_ROOT = fileURLToPath(new URL("../templates/", import.meta.url));
const templateCache = new Map<string, Record<string, string>>();

function collectTemplates(dir: string): Record<string, string> {
  const root = join(TEMPLATES_ROOT, dir);
  const files: Record<string, string> = {};
  const walk = (relative: string): void => {
    for (const entry of readdirSync(join(root, relative), { withFileTypes: true })) {
      const child = relative ? `${relative}/${entry.name}` : entry.name;
      const absolute = join(root, child);
      if (entry.isDirectory()) walk(child);
      else if (entry.isFile() || statSync(absolute).isFile())
        files[child] = readFileSync(absolute, "utf8");
    }
  };
  walk("");
  return files;
}

function templatesFor(dir: string): Record<string, string> {
  let templates = templateCache.get(dir);
  if (!templates) {
    templates = collectTemplates(dir);
    templateCache.set(dir, templates);
  }
  return templates;
}

/**
 * Minimal template engine: `{{ name }}` interpolates a context value and
 * `{{#if name}}...{{/if}}` renders its block only when the value is truthy.
 * Blocks may not nest.
 */
export function renderTemplate(source: string, context: Record<string, unknown>): string {
  return source.replace(
    /\{\{#if\s+(\w+)\}\}([\s\S]*?)\{\{\/if\}\}|\{\{\s*(\w+)\s*\}\}/g,
    (
      match,
      condition: string | undefined,
      block: string | undefined,
      variable: string | undefined
    ) => {
      if (condition !== undefined)
        return context[condition] ? renderTemplate(block ?? "", context) : "";
      const value = context[variable ?? ""];
      return value === undefined || value === null ? "" : String(value);
    }
  );
}

function packageJson(blueprint: Blueprint, projectName: string): string {
  return `${JSON.stringify(
    {
      name: projectName,
      private: true,
      type: "module",
      engines: { node: ">=24.0.0" },
      scripts: {
        dev: "node --env-file-if-exists=.env --import tsx src/index.ts",
        build: "tsc -b",
        start: "node --env-file-if-exists=.env dist/index.js",
        typecheck: "tsc -b --pretty"
      },
      dependencies: { ...BASE_DEPENDENCIES, ...blueprint.dependencies },
      devDependencies: { ...DEV_DEPENDENCIES }
    },
    null,
    2
  )}\n`;
}

/** Returns every file the blueprint writes for a new project, keyed by relative path. */
export function renderProjectFiles(
  blueprint: Blueprint,
  projectName: string
): Record<string, string> {
  const registrations = blueprint.registrations.trim();
  const handlers = blueprint.handlers.trim();
  const pluginSection = [registrations, handlers].filter((part) => part.length > 0).join("\n\n");
  const context: Record<string, unknown> = {
    appName: projectName,
    blueprintName: blueprint.name,
    blueprintDescription: blueprint.description,
    toBuild: true,
    pluginImports: blueprint.pluginImports ? `${blueprint.pluginImports}\n` : "",
    pluginSection: pluginSection ? `\n${pluginSection}\n\n` : "\n",
    requiredPermissions: blueprint.requiredPermissions
  };

  const files: Record<string, string> = { "package.json": packageJson(blueprint, projectName) };
  const templates = { ...templatesFor("__common__"), ...templatesFor(blueprint.id) };
  for (const [path, template] of Object.entries(templates)) {
    files[path] = renderTemplate(template, context);
  }
  return files;
}
