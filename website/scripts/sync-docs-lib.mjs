import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const source = path.join(root, "docs");
const destination = path.join(here, "../src/docs");

export async function syncDocs() {
  await mkdir(destination, { recursive: true });
  const sourceEntries = (await readdir(source, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .sort((a, b) => a.name.localeCompare(b.name));
  const sourceNames = new Set(sourceEntries.map((entry) => entry.name));

  // Remove stale generated Markdown only; preserve docs.11tydata.js and authored templates.
  for (const entry of await readdir(destination, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith(".md") && !sourceNames.has(entry.name)) {
      await rm(path.join(destination, entry.name), { force: true });
    }
  }

  let changed = 0;
  for (const entry of sourceEntries) {
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    const sourceText = await readFile(from, "utf8");
    let destinationText = null;
    try {
      destinationText = await readFile(to, "utf8");
    } catch (error) {
      if (!error || typeof error !== "object" || !("code" in error) || error.code !== "ENOENT")
        throw error;
    }
    if (sourceText !== destinationText) {
      await writeFile(to, sourceText, "utf8");
      changed += 1;
    }
  }

  return { count: sourceEntries.length, changed };
}
