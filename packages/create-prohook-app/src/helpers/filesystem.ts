import { mkdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { renderProjectFiles, type Blueprint } from "../blueprints.js";

export const PROJECT_NAME_PATTERN = /^[a-z0-9][a-z0-9._-]*$/i;

export function isErrno(error: unknown, code: string): boolean {
  return error !== null && typeof error === "object" && "code" in error && error.code === code;
}

export function validateProjectName(name: string): void {
  if (!PROJECT_NAME_PATTERN.test(name) || name === "." || name === "..") {
    throw new Error(
      "Project name must start with a letter or number and contain only letters, numbers, dots, underscores and hyphens."
    );
  }
}

/** Creates the target directory and writes every blueprint file. Removes the directory on failure. */
export async function scaffoldProject(
  name: string,
  blueprint: Blueprint,
  cwd: string = process.cwd()
): Promise<string> {
  validateProjectName(name);
  const target = resolve(cwd, name);
  try {
    await mkdir(target);
  } catch (error) {
    if (isErrno(error, "EEXIST")) throw new Error(`Target already exists: ${target}`);
    throw error;
  }

  try {
    for (const [relative, content] of Object.entries(renderProjectFiles(blueprint, name))) {
      const path = resolve(target, relative);
      await mkdir(resolve(path, ".."), { recursive: true });
      await writeFile(path, content, { flag: "wx" });
    }
  } catch (error) {
    await rm(target, { recursive: true, force: true });
    throw error;
  }
  return target;
}
