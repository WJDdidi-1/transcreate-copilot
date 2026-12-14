#!/usr/bin/env node
/**
 * Zero-cost de-AI / marketing-language scan.
 *
 * Reuses the single blacklist source in @transcreate/core (platform rules plus
 * the merged writing-voice extras) instead of duplicating phrases in shell.
 *
 * Usage:
 *   node scripts/deai-scan.mjs [files-or-directories...]
 *
 * Default target: campaigns/ (the public launch copy). Pass explicit paths to
 * scan other publishable copy. Exit codes: 0 clean, 1 hits, 2 core not built.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const TEXT_EXTENSIONS = new Set([
  ".md",
  ".mdx",
  ".txt",
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".json",
  ".yml",
  ".yaml",
  ".html",
  ".css",
]);
const SKIP_DIRECTORIES = new Set(["node_modules", ".git", "dist", ".output", "coverage", ".wxt"]);

const requested = process.argv.slice(2);
const targets = requested.length > 0 ? requested : ["campaigns"];

function collect(path, files) {
  if (!existsSync(path)) {
    return;
  }
  const stats = statSync(path);
  if (stats.isDirectory()) {
    for (const entry of readdirSync(path)) {
      if (SKIP_DIRECTORIES.has(entry)) {
        continue;
      }
      collect(join(path, entry), files);
    }
    return;
  }
  if (TEXT_EXTENSIONS.has(extname(path).toLowerCase())) {
    files.push(path);
  }
}

let core;
try {
  core = await import("../packages/core/dist/index.js");
} catch {
  console.error(
    "deai-scan: @transcreate/core is not built. Run `pnpm --filter @transcreate/core build` first.",
  );
  process.exit(2);
}

const { ALL_BANNED_PHRASES, scanBannedPhrases } = core;
const files = [];
for (const target of targets) {
  collect(resolve(ROOT, target), files);
}

if (files.length === 0) {
  console.log(`deai-scan: no text files found in ${targets.join(", ")}; nothing to scan.`);
  process.exit(0);
}

let hitCount = 0;
let fileCount = 0;
let illustrativeSkips = 0;
for (const file of files) {
  const text = readFileSync(file, "utf8");
  // Quoted examples, inline code, and blockquotes illustrate a phrase instead of using it.
  // The audit already exempts them; this scan must make the same judgement or it flags the very
  // drafts that teach the rule.
  const hits = scanBannedPhrases(text, ALL_BANNED_PHRASES, { ignoreIllustrative: true });
  illustrativeSkips +=
    scanBannedPhrases(text, ALL_BANNED_PHRASES).length - hits.length;
  if (hits.length === 0) {
    continue;
  }
  fileCount += 1;
  hitCount += hits.length;
  const display = relative(ROOT, file) || file;
  for (const hit of hits) {
    console.error(`${display}:${hit.line}:${hit.column}  "${hit.phrase}"  ${hit.excerpt}`);
  }
}

if (hitCount > 0) {
  console.error(
    `\nFAIL: ${hitCount} banned AI/marketing phrase(s) in ${fileCount} file(s). Fix before review.`,
  );
  process.exit(1);
}

console.log(
  `PASS: zero banned AI/marketing phrases in ${files.length} file(s)` +
    `${illustrativeSkips > 0 ? ` (${illustrativeSkips} quoted or illustrative match(es) exempt)` : ""}.`,
);
