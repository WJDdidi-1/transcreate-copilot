#!/usr/bin/env node
/**
 * Docs truth guard.
 *
 * The weekly review found README claiming "305 tests" when the suite had grown to 315, and a
 * launch checklist still unticked for steps that were already done. A number in prose is only a
 * claim; this script turns it into a check that CI fails on.
 *
 * It runs each package's vitest suite with the JSON reporter, sums `numTotalTests`, and compares
 * the result with the four per-package counts and the total printed in README.md and README_ZH.md.
 * Nothing else in the docs is asserted here on purpose: this guards the numbers that rot silently.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Packages that run vitest. The Skill is prose-only. */
const PACKAGES = [
  { dir: "packages/core", label: "core" },
  { dir: "packages/mcp-server", label: "MCP server" },
  { dir: "packages/quota-router", label: "quota router" },
  { dir: "packages/growth-agent", label: "growth agent" },
];

const tmp = mkdtempSync(path.join(tmpdir(), "transcreate-docs-truth-"));

const countTests = ({ dir, label }) => {
  const out = path.join(tmp, `${label.replace(/\s+/g, "-")}.json`);
  // pnpm keeps each package's bin in its own node_modules/.bin, so run that copy, not a hoisted one.
  execFileSync(
    path.join(repo, dir, "node_modules", ".bin", "vitest"),
    ["run", "--reporter=json", `--outputFile=${out}`],
    { cwd: path.join(repo, dir), stdio: "pipe" },
  );
  const report = JSON.parse(readFileSync(out, "utf8"));
  return report.numTotalTests ?? 0;
};

const actual = {};
for (const pkg of PACKAGES) actual[pkg.label] = countTests(pkg);
const actualTotal = Object.values(actual).reduce((a, b) => a + b, 0);

/**
 * README.md: `Current suite: **315 tests** (core 119, MCP server 69, quota router 46, growth agent 81;`
 * README_ZH.md: `当前共 **315 个测试**（core 119、MCP server 69、quota router 46、growth agent 81；`
 */
const TOTAL_RE = /\*\*(\d+)\s*(?:tests|个测试)\*\*/;
const perPackageRe = (label) => new RegExp(`${label}\\s+(\\d+)`);

const problems = [];
for (const file of ["README.md", "README_ZH.md"]) {
  const text = readFileSync(path.join(repo, file), "utf8");
  const totalMatch = text.match(TOTAL_RE);
  if (!totalMatch) {
    problems.push(`${file}: no "**N tests**" / "**N 个测试**" total found`);
    continue;
  }
  const claimedTotal = Number(totalMatch[1]);
  if (claimedTotal !== actualTotal) {
    problems.push(`${file}: total says ${claimedTotal}, suite has ${actualTotal}`);
  }
  for (const { label } of PACKAGES) {
    const m = text.match(perPackageRe(label));
    if (!m) {
      problems.push(`${file}: no count found for "${label}"`);
      continue;
    }
    if (Number(m[1]) !== actual[label]) {
      problems.push(`${file}: ${label} says ${m[1]}, package has ${actual[label]}`);
    }
  }
}

rmSync(tmp, { recursive: true, force: true });

const breakdown = PACKAGES.map((p) => `${p.label} ${actual[p.label]}`).join(", ");
if (problems.length > 0) {
  console.error(`docs-truth: FAIL (${actualTotal} tests: ${breakdown})`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`docs-truth: OK (${actualTotal} tests: ${breakdown})`);
