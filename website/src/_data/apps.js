export default [
  {
    slug: "auto-label",
    name: "Auto Label",
    kind: "Official plugin",
    package: "@octoforge/plugin-auto-label",
    category: "Issue & PR triage",
    summary:
      "Apply consistent labels to new issues and pull requests using clear, literal title rules.",
    description:
      "A small, predictable triage assistant for repositories that want labels applied consistently without a heavyweight rules engine.",
    icon: "#",
    accent: "mint",
    events: ["issues.opened", "pull_request.opened"],
    permissions: ["issues: write"],
    features: [
      "Literal, case-insensitive title matching",
      "Multiple labels per rule",
      "No repository-supplied regular expressions",
      "Deduplicates and validates label names"
    ],
    install: "pnpm add @octoforge/plugin-auto-label@^1.2.0",
    example: `plugins:
  auto-label:
    enabled: true
    rules:
      - pattern: "bug"
        labels: [bug, needs-triage]`,
    docs: "/docs/plugin-authoring/"
  },
  {
    slug: "pr-title",
    name: "PR Title Check",
    kind: "Official plugin",
    package: "@octoforge/plugin-pr-title",
    category: "Pull request quality",
    summary:
      "Validate pull request titles against a constrained Conventional Commit format and publish a GitHub Check Run.",
    description:
      "Keep pull request titles readable and release-friendly with a predictable, configurable set of commit types.",
    icon: "✓",
    accent: "violet",
    events: ["pull_request.opened", "pull_request.edited", "pull_request.reopened"],
    permissions: ["checks: write"],
    features: [
      "Conventional Commit-style validation",
      "GitHub Check Run output",
      "Configurable allowed commit types",
      "No repository-supplied regular expressions"
    ],
    install: "pnpm add @octoforge/plugin-pr-title@^1.2.0",
    example: `import { prTitlePlugin } from "@octoforge/plugin-pr-title";

await app.register(prTitlePlugin);`,
    docs: "/docs/plugin-authoring/"
  }
];
