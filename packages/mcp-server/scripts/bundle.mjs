#!/usr/bin/env node
// Bundle the public entry points so @transcreate/core is inlined.
// The published package then runs from npx without a workspace or a second package.
import { chmod } from "node:fs/promises";
import { build } from "esbuild";

await build({
  entryPoints: ["src/index.ts", "src/bin.ts"],
  outdir: "dist",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  sourcemap: true,
  // These are normal npm dependencies and stay external; core is a workspace
  // package, so esbuild inlines it into dist/index.js and dist/bin.js.
  external: ["@modelcontextprotocol/sdk", "zod"],
  logLevel: "info",
});

await chmod(new URL("../dist/bin.js", import.meta.url), 0o755);
