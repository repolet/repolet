import { syncDocs } from "./sync-docs-lib.mjs";

const result = await syncDocs();
console.log(`Synced ${result.count} canonical docs (${result.changed} changed).`);
