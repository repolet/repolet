import { BLUEPRINTS } from "../blueprints.js";

export function printHelp(version: string): void {
  process.stdout.write(`
ProHook app scaffolder v${version}

Usage:
  create-prohook-app <name> [--blueprint <id>]
  npm create @prohook/app@latest <name>
  pnpm create @prohook/app <name>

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
