import { readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const docsDir = path.join(here, "../src/docs");
await rm(path.join(here, "../_site"), { recursive: true, force: true });
for (const entry of await readdir(docsDir, { withFileTypes: true }).catch(() => [])) {
  if (entry.isFile() && entry.name.endsWith(".md")) {
    await rm(path.join(docsDir, entry.name), { force: true });
  }
}
console.log("Cleaned generated website output and synced Markdown copies.");
