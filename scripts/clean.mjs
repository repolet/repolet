import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";

const roots = ["packages", "plugins", "examples", "apps"];

async function removeDist(directory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return;
    throw error;
  }
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory() && entry.name === "dist") {
      await rm(path, { recursive: true, force: true });
      continue;
    }
    if (entry.isDirectory() && entry.name !== "node_modules") await removeDist(path);
  }
}

for (const root of roots) await removeDist(root);
