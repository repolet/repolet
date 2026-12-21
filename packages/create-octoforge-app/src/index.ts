#!/usr/bin/env node
import { resolve } from "node:path";
import { BLUEPRINTS, getBlueprint, type Blueprint } from "./blueprints.js";
import { scaffoldProject } from "./helpers/filesystem.js";
import { initializeGitRepository } from "./helpers/init-git.js";
import { chooseBlueprint, isInteractive, prompt } from "./helpers/user-interaction.js";
import { printBlueprintList, printHelp } from "./helpers/write-help.js";

const VERSION = "1.2.0";

interface Options {
  name?: string;
  blueprint?: string;
  list: boolean;
  help: boolean;
  version: boolean;
}

function parseArgs(argv: string[]): Options {
  const options: Options = { list: false, help: false, version: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === undefined) continue;
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--version" || arg === "-v") options.version = true;
    else if (arg === "--list") options.list = true;
    else if (arg === "--blueprint" || arg === "-b") {
      const value = argv[index + 1];
      if (!value || value.startsWith("-")) throw new Error("--blueprint requires a blueprint id");
      options.blueprint = value;
      index += 1;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (options.name === undefined) {
      options.name = arg;
    } else {
      throw new Error(`Unexpected argument: ${arg}`);
    }
  }
  return options;
}

function resolveBlueprint(id: string): Blueprint {
  const blueprint = getBlueprint(id);
  if (!blueprint) {
    throw new Error(
      `Unknown blueprint: ${id}. Available: ${BLUEPRINTS.map((b) => b.id).join(", ")}`
    );
  }
  return blueprint;
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  if (options.version) {
    process.stdout.write(`${VERSION}\n`);
    return;
  }
  if (options.help) {
    printHelp(VERSION);
    return;
  }
  if (options.list) {
    printBlueprintList();
    return;
  }

  let name = options.name;
  if (name === undefined) {
    if (!isInteractive()) throw new Error("Usage: create-octoforge-app <name> [--blueprint <id>]");
    name = await prompt("Project name: ");
    if (name === "") throw new Error("Project name is required");
  }

  const blueprint =
    options.blueprint !== undefined ? resolveBlueprint(options.blueprint) : await chooseBlueprint();

  const target = await scaffoldProject(name, blueprint);
  if (await initializeGitRepository(target)) {
    process.stdout.write("Initialized a git repository.\n");
  } else {
    process.stdout.write("Tip: run `git init` inside the project to start version control.\n");
  }
  process.stdout.write(`\nCreated ${name} with the ${blueprint.name} blueprint.\n`);
  process.stdout.write(`Next: cd ${name} && cp .env.example .env && npm install && npm run dev\n`);
  process.stdout.write(`See ${resolve(target, "README.md")} for GitHub App setup steps.\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
