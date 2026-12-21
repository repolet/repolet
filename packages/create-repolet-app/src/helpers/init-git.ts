import { spawn } from "node:child_process";

function run(command: string, args: string[], cwd: string): Promise<number | null> {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, { cwd, stdio: "ignore" });
    child.once("error", rejectPromise);
    child.once("close", (code) => resolvePromise(code));
  });
}

/** Runs `git init` in the scaffolded project. Returns false when git is unavailable or fails. */
export async function initializeGitRepository(directory: string): Promise<boolean> {
  try {
    return (await run("git", ["init"], directory)) === 0;
  } catch {
    return false;
  }
}
