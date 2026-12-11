#!/usr/bin/env node
/**
 * Terminal demo used by docs/demo.tape.
 * Runs the real MCP server over stdio and audits two drafts: a press-release
 * translation and a plain rewrite. No network, no model, deterministic.
 */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const bin = path.join(here, "..", "packages", "mcp-server", "dist", "bin.js");

const bad = `We are thrilled to announce our game-changing AI writing tool! In today's fast-paced world, it elevates your workflow and empowers creators to delve into global markets. Try it now: https://example.com`;

const good = `I built a small tool that audits launch posts before you publish. It flags the phrases that make a draft read like a press release, then suggests a plainer version. The rules are open source and the audit runs locally on your machine.`;

const dim = "\x1b[2m";
const bold = "\x1b[1m";
const red = "\x1b[31m";
const green = "\x1b[32m";
const yellow = "\x1b[33m";
const reset = "\x1b[0m";

const p = spawn(process.execPath, [bin], { stdio: ["pipe", "pipe", "inherit"] });
let buf = "";
const pending = new Map();
p.stdout.on("data", (chunk) => {
  buf += chunk;
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    try {
      const msg = JSON.parse(line);
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    } catch {
      // ignore the "ready" banner
    }
  }
});
let id = 0;
const rpc = (method, params) =>
  new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: mid, method, params }) + "\n");
  });

await rpc("initialize", {
  protocolVersion: "2025-06-18",
  capabilities: {},
  clientInfo: { name: "demo", version: "1" },
});
p.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

const audit = async (text) => {
  const res = await rpc("tools/call", {
    name: "audit_social_post",
    arguments: { text, platform: "reddit" },
  });
  return JSON.parse(res.result.content[0].text);
};

const show = (draft, result, label) => {
  console.log(`\n${bold}${label}${reset}`);
  console.log(`${dim}${draft.split("\n")[0].slice(0, 92)}${reset}`);
  const color = result.pass ? green : red;
  console.log(`${color}${bold}score ${result.score}/100  ${result.pass ? "PASS" : "FAIL"}${reset}`);
  for (const issue of result.issues.slice(0, 4)) {
    const c = issue.severity === "critical" ? red : yellow;
    console.log(`${c}  ${issue.severity.padEnd(8)} ${issue.ruleId}${reset}`);
    console.log(`${dim}           ${issue.message.slice(0, 96)}${reset}`);
  }
  if (result.issues.length > 4) console.log(`${dim}           + ${result.issues.length - 4} more${reset}`);
};

console.log(`${dim}transcreate-mcp · deterministic, no API key${reset}`);
show(bad, await audit(bad), "1. Draft: translated press-release tone");
await new Promise((r) => setTimeout(r, 900));
show(good, await audit(good), "2. Rewrite: plain, specific, native");
await new Promise((r) => setTimeout(r, 600));
console.log(`\n${green}${bold}Same rules, no model call.${reset} ${dim}Audit again until pass.${reset}`);
p.kill();
