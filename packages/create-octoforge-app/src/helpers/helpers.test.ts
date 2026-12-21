import { mkdir, mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getBlueprint } from "../blueprints.js";
import { isErrno, scaffoldProject, validateProjectName } from "./filesystem.js";
import { initializeGitRepository } from "./init-git.js";

let workdir: string | undefined;

async function tempDir(): Promise<string> {
  workdir = await mkdtemp(join(tmpdir(), "octoforge-create-"));
  return workdir;
}

afterEach(async () => {
  if (workdir) await rm(workdir, { recursive: true, force: true });
  workdir = undefined;
});

describe("validateProjectName", () => {
  it("accepts npm-style names and rejects unsafe ones", () => {
    expect(() => validateProjectName("my-app")).not.toThrow();
    expect(() => validateProjectName("App_2.0")).not.toThrow();
    expect(() => validateProjectName("")).toThrow();
    expect(() => validateProjectName(".")).toThrow();
    expect(() => validateProjectName("..")).toThrow();
    expect(() => validateProjectName("-bad")).toThrow();
    expect(() => validateProjectName("bad name")).toThrow();
  });
});

describe("scaffoldProject", () => {
  it("writes all blueprint files into a new directory", async () => {
    const dir = await tempDir();
    const target = await scaffoldProject("demo-app", getBlueprint("bare")!, dir);
    expect(target).toBe(join(dir, "demo-app"));
    const pkg = JSON.parse(await readFile(join(target, "package.json"), "utf8")) as {
      name: string;
    };
    expect(pkg.name).toBe("demo-app");
    await expect(stat(join(target, "src/index.ts"))).resolves.toBeTruthy();
    await expect(stat(join(target, ".github/octoforge.yml"))).resolves.toBeTruthy();
  });

  it("refuses to overwrite an existing directory", async () => {
    const dir = await tempDir();
    await scaffoldProject("demo-app", getBlueprint("bare")!, dir);
    await expect(scaffoldProject("demo-app", getBlueprint("bare")!, dir)).rejects.toThrow(
      "already exists"
    );
  });

  it("detects errno-coded errors", () => {
    expect(isErrno({ code: "ENOENT" }, "ENOENT")).toBe(true);
    expect(isErrno({ code: "ENOENT" }, "EEXIST")).toBe(false);
    expect(isErrno(new Error("x"), "ENOENT")).toBe(false);
    expect(isErrno(null, "ENOENT")).toBe(false);
  });
});

describe("initializeGitRepository", () => {
  it("creates a .git directory when git is available", async () => {
    const dir = await tempDir();
    const target = join(dir, "git-app");
    await mkdir(target);
    const ok = await initializeGitRepository(target);
    if (!ok) return; // git not installed; helper reports false by design
    await expect(stat(join(target, ".git"))).resolves.toBeTruthy();
  });
});
