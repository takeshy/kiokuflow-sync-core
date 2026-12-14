// Only these standalone modules can be copied without Obsidian-specific changes.
import { readFileSync, writeFileSync } from "node:fs";

for (const name of ["protocol/registry", "protocol/sync-plan", "hash/index", "drive/transfer"]) {
  const source = readFileSync(new URL(`../src/${name}.ts`, import.meta.url));
  const target = new URL(`../../obsidian-kiokuflow/vendor/kiokuflow-sync-core/src/${name}.ts`, import.meta.url);
  if (process.argv.includes("--check")) {
    if (!source.equals(readFileSync(target))) throw new Error(`Outdated sync helper: ${target.pathname}`);
  } else {
    writeFileSync(target, source);
  }
}
