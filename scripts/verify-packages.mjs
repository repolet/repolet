import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const roots = ["packages", "plugins"];
const packageFiles = [];
for (const root of roots) {
  for (const name of await readdir(root)) {
    const path = join(root, name, "package.json");
    try {
      packageFiles.push([path, JSON.parse(await readFile(path, "utf8"))]);
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "ENOENT")
        continue;
      throw error;
    }
  }
}

const names = new Set();
for (const [path, pkg] of packageFiles) {
  if (typeof pkg.name !== "string" || !pkg.name.startsWith("@octoforge/"))
    throw new Error(`${path}: missing scoped package name`);
  if (names.has(pkg.name)) throw new Error(`${path}: duplicate package name ${pkg.name}`);
  names.add(pkg.name);
  if (pkg.version !== "1.2.0")
    throw new Error(`${path}: expected version 1.2.0, received ${pkg.version}`);
  if (pkg.engines?.node !== ">=24.0.0")
    throw new Error(`${path}: Node.js engine range must be >=24.0.0`);
  if (!pkg.exports?.["."]?.types || !pkg.exports?.["."]?.import)
    throw new Error(`${path}: package must expose ESM and declarations`);
  if (!Array.isArray(pkg.files) || !pkg.files.includes("dist"))
    throw new Error(`${path}: package files must include dist`);
  for (const group of ["dependencies", "peerDependencies", "optionalDependencies"]) {
    for (const [dependency, range] of Object.entries(pkg[group] ?? {})) {
      if (
        dependency.startsWith("@octoforge/") &&
        range === "workspace:*" &&
        !packageFiles.some(([, candidate]) => candidate.name === dependency)
      ) {
        throw new Error(`${path}: unresolved workspace dependency ${dependency}`);
      }
    }
  }
}

const root = JSON.parse(await readFile("package.json", "utf8"));
if (!root.packageManager?.startsWith("pnpm@12."))
  throw new Error("Root packageManager must pin pnpm 12.x");
if (root.engines?.node !== ">=24.0.0")
  throw new Error("Root Node.js engine range must be >=24.0.0");
if (packageFiles.length !== 15)
  throw new Error(`Expected 15 publishable packages, found ${packageFiles.length}`);
console.log(`Verified ${packageFiles.length} publishable OctoForge packages.`);
