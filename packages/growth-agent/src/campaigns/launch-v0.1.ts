import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { findRepoRoot } from "@transcreate/quota-router";
import { LAUNCH_FILES } from "./content.js";

/** Write the real campaign files and return their paths. */
export function writeLaunchCampaign(
  outDir: string = join(findRepoRoot(), "campaigns", "v0.1-launch"),
): string[] {
  mkdirSync(outDir, { recursive: true });
  const written: string[] = [];
  for (const file of LAUNCH_FILES) {
    const path = join(outDir, file.path);
    writeFileSync(path, file.content, "utf8");
    written.push(path);
  }
  return written;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const written = writeLaunchCampaign();
  console.log(`Wrote ${written.length} campaign file(s):`);
  for (const path of written) {
    console.log(`  ${path}`);
  }
}
