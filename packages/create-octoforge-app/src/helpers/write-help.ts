import { BLUEPRINTS } from "../blueprints.js";

export function printHelp(version: string): void {
  process.stdout.write(`
OctoForge app scaffolder v${version}

Usage:
  create-octoforge-app <name> [--blueprint <id>]
  npm create @octoforge/app@latest <name>
  pnpm create @octoforge/app <name>

Options:
  --blueprint, -b <id>   Blueprint to scaffold: ${BLUEPRINTS.map((b) => b.id).join(", ")}
  --list                 List available blueprints
  --help, -h             Show this help
  --version, -v          Print the version

When --blueprint is omitted on an interactive terminal, a blueprint picker is shown.
`);
}

export function printBlueprintList(): void {
  for (const blueprint of BLUEPRINTS) {
    process.stdout.write(`${blueprint.id.padEnd(12)} ${blueprint.description}\n`);
  }
}
