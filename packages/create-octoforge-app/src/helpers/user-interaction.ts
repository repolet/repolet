import { createInterface } from "node:readline/promises";
import { BLUEPRINTS, type Blueprint } from "../blueprints.js";

export function isInteractive(): boolean {
  return Boolean(process.stdin.isTTY && process.stdout.isTTY);
}

export async function prompt(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}

/** Interactive blueprint picker. Requires a TTY; throws otherwise. */
export async function chooseBlueprint(): Promise<Blueprint> {
  if (!isInteractive()) {
    throw new Error(
      `A blueprint is required when not running interactively. Choose one of: ${BLUEPRINTS.map((b) => b.id).join(", ")}`
    );
  }
  process.stdout.write("\nChoose a blueprint:\n");
  BLUEPRINTS.forEach((blueprint, index) => {
    process.stdout.write(`  ${index + 1}) ${blueprint.name.padEnd(12)} ${blueprint.description}\n`);
  });
  const answer = await prompt("Blueprint [1]: ");
  const selected = answer === "" ? BLUEPRINTS[0] : BLUEPRINTS[Number(answer) - 1];
  if (!selected) throw new Error(`Invalid blueprint selection: ${answer}`);
  return selected;
}
