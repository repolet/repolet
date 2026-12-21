import {
  definePlugin,
  RuntimeError,
  type EventContext,
  type PluginDefinition
} from "@octoforge/core";
import type { InstallationOctokit } from "@octoforge/github";

export interface PrTitlePluginOptions {
  /** Allowed Conventional Commit types. Defaults to feat, fix, docs, style, refactor, perf, test, build, ci, chore and revert. */
  types?: readonly string[];
  /** GitHub Check Run display name. */
  checkName?: string;
}

export interface PrTitleValidation {
  valid: boolean;
  reason?: string;
}

const DEFAULT_TYPES = [
  "feat",
  "fix",
  "docs",
  "style",
  "refactor",
  "perf",
  "test",
  "build",
  "ci",
  "chore",
  "revert"
] as const;
const TYPE_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;
const CONVENTIONAL_TITLE_PATTERN = /^([a-z][a-z0-9-]{0,31})(?:\([A-Za-z0-9._/-]{1,50}\))?!?: .+$/;

type PullRequestEvent = "pull_request.opened" | "pull_request.edited" | "pull_request.reopened";

function validateAllowedTypes(types: readonly string[]): void {
  if (
    !Array.isArray(types) ||
    types.length === 0 ||
    types.length > 50 ||
    new Set(types).size !== types.length ||
    types.some((type) => typeof type !== "string" || !TYPE_PATTERN.test(type))
  ) {
    throw new TypeError(
      "Allowed Conventional Commit types must be unique lowercase identifiers (1-50 values)"
    );
  }
}

/** Validates a Conventional Commit-style pull request title without executing user-provided regular expressions. */
export function validatePrTitle(
  title: string,
  allowedTypes: readonly string[] = DEFAULT_TYPES
): PrTitleValidation {
  if (typeof title !== "string" || title.trim().length === 0) {
    return { valid: false, reason: "The pull request title must not be empty." };
  }
  if (title.length > 200) {
    return { valid: false, reason: "The pull request title must be 200 characters or fewer." };
  }

  validateAllowedTypes(allowedTypes);
  const match = CONVENTIONAL_TITLE_PATTERN.exec(title.trim());
  if (!match) {
    return {
      valid: false,
      reason: 'Use the format "type(scope): description", for example "feat(api): add pagination".'
    };
  }

  const type = match[1];
  if (!type || !allowedTypes.includes(type)) {
    return { valid: false, reason: `Allowed title types: ${[...allowedTypes].join(", ")}.` };
  }
  return { valid: true };
}

export function createPrTitlePlugin(
  options: PrTitlePluginOptions = {}
): PluginDefinition<InstallationOctokit> {
  const types = Object.freeze([...(options.types ?? DEFAULT_TYPES)]);
  validateAllowedTypes(types);

  const checkName = options.checkName ?? "OctoForge / PR title";
  if (typeof checkName !== "string" || checkName.trim().length === 0 || checkName.length > 100) {
    throw new TypeError("Check Run name must contain between 1 and 100 characters");
  }

  const run = async (
    context: EventContext<PullRequestEvent, InstallationOctokit>
  ): Promise<void> => {
    if (!context.octokit) {
      throw new RuntimeError("PR title validation requires an installation-scoped GitHub client");
    }

    const { repository, pull_request: pullRequest } = context.payload;
    if (
      !repository?.owner?.login ||
      !repository.name ||
      !Number.isSafeInteger(pullRequest?.number) ||
      !pullRequest?.head?.sha
    ) {
      throw new RuntimeError("PR title validation received an incomplete pull request payload");
    }

    const result = validatePrTitle(pullRequest.title, types);
    const summary = result.valid
      ? "The pull request title follows the configured Conventional Commit format."
      : `${result.reason}\n\nExpected format: \`type(scope): description\`. Example: \`feat(api): add pagination\`.`;

    await context.octokit.rest.checks.create({
      owner: repository.owner.login,
      repo: repository.name,
      name: checkName,
      head_sha: pullRequest.head.sha,
      external_id: `octoforge:pr-title:${pullRequest.number}`,
      status: "completed",
      conclusion: result.valid ? "success" : "failure",
      completed_at: new Date().toISOString(),
      output: {
        title: result.valid ? "Pull request title is valid" : "Pull request title needs attention",
        summary
      }
    });

    context.log.info("Pull request title checked", {
      checkName,
      pullRequest: pullRequest.number,
      valid: result.valid
    });
  };

  return definePlugin<InstallationOctokit>({
    manifest: {
      name: "pr-title",
      version: "1.2.0",
      events: ["pull_request.opened", "pull_request.edited", "pull_request.reopened"],
      permissions: { checks: "write" }
    },
    setup(app) {
      app.on("pull_request.opened", run);
      app.on("pull_request.edited", run);
      app.on("pull_request.reopened", run);
    }
  });
}

export const prTitlePlugin: PluginDefinition<InstallationOctokit> = createPrTitlePlugin();
