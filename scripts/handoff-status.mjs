#!/usr/bin/env node
/**
 * Cross-tab handoff bus status.
 *
 * Scans the four queues under .orca/handoff/, parses each task's YAML
 * frontmatter with a deliberately small parser (no dependency), validates the
 * protocol's required fields, and prints per-queue counts, the oldest pending
 * age, and every task's id/model/status.
 *
 * Usage:
 *   node scripts/handoff-status.mjs [--json] [--root <dir>] [--help]
 *
 * Exit codes: 0 healthy (an empty queue is healthy, so this is CI-safe),
 * 1 a task file is malformed, 2 bad usage.
 *
 * Local files only: this script reads the filesystem and PATH. It never runs
 * an agent CLI, and never talks to the network.
 */
import { accessSync, constants, existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const HANDOFF_DIR = ".orca/handoff";

const QUEUES = [
  { name: "to-antigravity", target: "antigravity" },
  { name: "to-opencode", target: "opencode" },
  { name: "to-zcode", target: "zcode" },
  { name: "archive", target: null },
];

const REQUIRED_FIELDS = [
  "id",
  "from_agent",
  "target_agent",
  "preferred_model",
  "task_type",
  "context_files",
  "output_path",
  "status",
];

const OPTIONAL_FIELDS = [
  "priority",
  "created_at",
  "claimed_by",
  "claimed_at",
  "completed_at",
  "notes",
];

const TASK_TYPES = new Set([
  "copywriting",
  "architecture_review",
  "security_review",
  "coding",
  "research",
  "release",
]);

const STATUSES = new Set(["pending", "claimed", "completed", "blocked"]);

const PREFERRED_MODELS = new Set([
  "Gemini 4 Hydrogen",
  "Claude/GPT",
  "opencode-go",
  "zcode-max",
  "local-static-fallback",
]);

const FILENAME_PATTERN = /^(\d{8}T\d{6})-([a-z0-9]{4,12})\.md$/;
const HEADLESS_CLIS = ["claude", "codex", "gemini"];

const args = process.argv.slice(2);
const options = { json: false, root: ROOT, help: false };

for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg === "--") {
    // pnpm may pass the separator through; it is not an argument.
    continue;
  } else if (arg === "--json") {
    options.json = true;
  } else if (arg === "--root") {
    const value = args[index + 1];
    if (!value) {
      console.error("handoff-status: --root needs a directory.");
      process.exit(2);
    }
    options.root = resolve(value);
    index += 1;
  } else if (arg === "--help" || arg === "-h") {
    options.help = true;
  } else {
    console.error(`handoff-status: unknown argument "${arg}". See --help.`);
    process.exit(2);
  }
}

if (options.help) {
  console.log(
    [
      "Usage: pnpm handoff:status [--json] [--root <dir>]",
      "",
      "Scans .orca/handoff/{to-antigravity,to-opencode,to-zcode,archive},",
      "validates task frontmatter, and reports pending work plus headless CLIs.",
      "",
      "Exit codes: 0 healthy, 1 malformed task file, 2 bad usage.",
    ].join("\n"),
  );
  process.exit(0);
}

const handoffDir = resolve(options.root, HANDOFF_DIR);

/** Strip surrounding matching quotes, and a trailing " # comment". */
function cleanScalar(raw) {
  let value = raw.trim();
  const hashIndex = value.indexOf(" #");
  if (hashIndex > 0 && !value.startsWith('"') && !value.startsWith("'")) {
    value = value.slice(0, hashIndex).trim();
  }
  if (value.length >= 2) {
    const first = value[0];
    const last = value[value.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      value = value.slice(1, -1);
    }
  }
  return value;
}

function parseInlineList(raw) {
  const inner = raw.trim().slice(1, -1).trim();
  if (inner === "") {
    return [];
  }
  return inner
    .split(",")
    .map((item) => cleanScalar(item))
    .filter((item) => item.length > 0);
}

/**
 * Parse the safe YAML subset used by task frontmatter.
 * Returns { data, errors }. Errors are structural, not policy.
 */
function parseFrontmatter(text) {
  const errors = [];
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");

  if (!normalized.startsWith("---\n")) {
    return { data: {}, errors: ["missing YAML frontmatter (file must start with ---)"] };
  }
  const end = normalized.indexOf("\n---", 3);
  if (end === -1) {
    return { data: {}, errors: ["unterminated YAML frontmatter (no closing ---)"] };
  }

  const block = normalized.slice(4, end);
  const data = {};
  let lastKey = null;
  let lastWasList = false;

  for (const [offset, line] of block.split("\n").entries()) {
    const lineNumber = offset + 2;
    if (line.trim() === "" || line.trimStart().startsWith("#")) {
      continue;
    }
    const listItem = /^\s+-\s*(.*)$/.exec(line);
    if (listItem) {
      if (lastKey === null || !lastWasList) {
        errors.push(`line ${lineNumber}: list item without a list key`);
        continue;
      }
      data[lastKey].push(cleanScalar(listItem[1]));
      continue;
    }
    const pair = /^([A-Za-z_][\w-]*):(.*)$/.exec(line);
    if (!pair) {
      errors.push(`line ${lineNumber}: unexpected syntax (nested maps are not supported)`);
      continue;
    }
    const key = pair[1];
    const rest = pair[2].trim();
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      errors.push(`line ${lineNumber}: duplicate field "${key}"`);
      continue;
    }
    if (rest === "") {
      data[key] = [];
      lastKey = key;
      lastWasList = true;
      continue;
    }
    if (rest.startsWith("[")) {
      if (!rest.endsWith("]")) {
        errors.push(`line ${lineNumber}: unterminated inline list for "${key}"`);
        continue;
      }
      data[key] = parseInlineList(rest);
      lastKey = key;
      lastWasList = false;
      continue;
    }
    data[key] = cleanScalar(rest);
    lastKey = key;
    lastWasList = false;
  }

  // A key declared with no items ("context_files:" then nothing) is an empty list.
  return { data, errors };
}

const LIST_FIELDS = new Set(["context_files"]);

/** Why a required field is unusable, or null when it is fine. */
function fieldProblem(data, field) {
  if (!Object.prototype.hasOwnProperty.call(data, field)) {
    return "missing";
  }
  const value = data[field];
  if (LIST_FIELDS.has(field)) {
    return Array.isArray(value) ? null : "not-a-list";
  }
  if (Array.isArray(value) || typeof value !== "string" || value.trim() === "") {
    return "empty";
  }
  return null;
}

function parseTimestamp(value) {
  if (typeof value !== "string" || value.trim() === "") {
    return null;
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

function timestampFromFilename(name) {
  const match = FILENAME_PATTERN.exec(name);
  if (!match) {
    return null;
  }
  const stamp = match[1];
  const year = Number(stamp.slice(0, 4));
  const month = Number(stamp.slice(4, 6));
  const day = Number(stamp.slice(6, 8));
  const hours = Number(stamp.slice(9, 11));
  const minutes = Number(stamp.slice(11, 13));
  const seconds = Number(stamp.slice(13, 15));
  if ([year, month, day, hours, minutes, seconds].some((part) => Number.isNaN(part))) {
    return null;
  }
  return Date.UTC(year, month - 1, day, hours, minutes, seconds);
}

function humanDuration(seconds) {
  if (seconds === null || seconds === undefined) {
    return "?";
  }
  if (seconds < 60) {
    return `${Math.max(0, Math.round(seconds))}s`;
  }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 48) {
    return `${hours}h${String(minutes % 60).padStart(2, "0")}m`;
  }
  return `${Math.floor(hours / 24)}d${hours % 24}h`;
}

function readTask(queueName, filePath, fileName, now) {
  const errors = [];
  const warnings = [];
  let text;
  try {
    text = readFileSync(filePath, "utf8");
  } catch (error) {
    return { file: `${queueName}/${fileName}`, errors: [`unreadable: ${error.message}`], warnings };
  }

  const { data, errors: parseErrors } = parseFrontmatter(text);
  errors.push(...parseErrors);

  if (!text.replace(/^\uFEFF/, "").trimStart().startsWith("---")) {
    // No frontmatter at all: reporting every missing field adds noise, not signal.
    return { file: `${queueName}/${fileName}`, errors, warnings };
  }

  const fileNameMatch = FILENAME_PATTERN.exec(fileName);
  if (!fileNameMatch) {
    warnings.push("filename does not match <UTC yyyymmddThhmmss>-<short-id>.md");
  }

  for (const field of REQUIRED_FIELDS) {
    const problem = fieldProblem(data, field);
    if (problem === "missing") {
      errors.push(`missing required field: ${field}`);
    } else if (problem === "not-a-list") {
      errors.push(`${field} must be a list; wrap the value in [ ] or use "- item" lines`);
    } else if (problem === "empty") {
      errors.push(`${field} must be a non-empty value`);
    }
  }

  for (const field of Object.keys(data)) {
    if (!REQUIRED_FIELDS.includes(field) && !OPTIONAL_FIELDS.includes(field)) {
      warnings.push(`unknown field: ${field}`);
    }
  }

  const status = typeof data.status === "string" ? data.status : "";
  if (status && !STATUSES.has(status)) {
    errors.push(`invalid status "${status}" (expected pending|claimed|completed|blocked)`);
  }

  const taskType = typeof data.task_type === "string" ? data.task_type : "";
  if (taskType && !TASK_TYPES.has(taskType)) {
    errors.push(`invalid task_type "${taskType}"`);
  }

  const preferredModel = typeof data.preferred_model === "string" ? data.preferred_model : "";
  if (preferredModel && !PREFERRED_MODELS.has(preferredModel)) {
    warnings.push(`unrecognised preferred_model "${preferredModel}"`);
  }

  const target = QUEUES.find((queue) => queue.name === queueName)?.target;
  const declaredTarget = typeof data.target_agent === "string" ? data.target_agent : "";
  if (target && declaredTarget && declaredTarget !== target) {
    errors.push(`target_agent "${declaredTarget}" does not match queue "${queueName}"`);
  }

  if (fileNameMatch && typeof data.id === "string" && data.id !== fileNameMatch[2]) {
    warnings.push(`id "${data.id}" does not match filename short id "${fileNameMatch[2]}"`);
  }

  const outputPath = typeof data.output_path === "string" ? data.output_path : "";
  if (outputPath.startsWith("/") || outputPath.split("/").includes("..")) {
    warnings.push("output_path should be repo-relative and stay inside the repository");
  }

  const createdAt = parseTimestamp(data.created_at);
  if (data.created_at !== undefined && createdAt === null) {
    warnings.push("created_at is not a parseable timestamp");
  }

  const startedAt =
    createdAt ??
    timestampFromFilename(fileName) ??
    statSync(filePath, { throwIfNoEntry: false })?.mtimeMs ??
    null;
  const ageSeconds = startedAt === null ? null : Math.max(0, (now - startedAt) / 1000);

  const contextFiles = Array.isArray(data.context_files) ? data.context_files : [];

  return {
    file: `${queueName}/${fileName}`,
    queue: queueName,
    errors,
    warnings,
    task: {
      id: typeof data.id === "string" ? data.id : "",
      file: `${queueName}/${fileName}`,
      status: status || "unknown",
      taskType: taskType || "unknown",
      preferredModel: preferredModel || "unknown",
      fromAgent: typeof data.from_agent === "string" ? data.from_agent : "",
      targetAgent: declaredTarget,
      priority: typeof data.priority === "string" ? data.priority : "normal",
      outputPath: typeof data.output_path === "string" ? data.output_path : "",
      contextFiles,
      notes: typeof data.notes === "string" ? data.notes : "",
      claimedBy: typeof data.claimed_by === "string" ? data.claimed_by : "",
      createdAt: createdAt === null ? null : new Date(createdAt).toISOString(),
      ageSeconds,
      age: humanDuration(ageSeconds),
    },
  };
}

function scanQueue(queue, now) {
  const directory = resolve(handoffDir, queue.name);
  const result = {
    queue: queue.name,
    path: `${HANDOFF_DIR}/${queue.name}`,
    tasks: [],
    malformed: [],
    counts: { pending: 0, claimed: 0, completed: 0, blocked: 0, other: 0 },
    oldestPendingAgeSeconds: null,
  };

  if (!existsSync(directory)) {
    result.missing = true;
    return result;
  }

  const files = readdirSync(directory)
    .filter((name) => name.endsWith(".md") && !name.startsWith("."))
    .sort();

  for (const name of files) {
    const record = readTask(queue.name, resolve(directory, name), name, now);
    if (record.errors.length > 0) {
      result.malformed.push({ file: record.file, errors: record.errors, warnings: record.warnings });
      continue;
    }
    const task = record.task;
    task.warnings = record.warnings;
    result.tasks.push(task);
    const bucket = STATUSES.has(task.status) ? task.status : "other";
    result.counts[bucket] += 1;
    if (task.status === "pending" && task.ageSeconds !== null) {
      if (result.oldestPendingAgeSeconds === null || task.ageSeconds > result.oldestPendingAgeSeconds) {
        result.oldestPendingAgeSeconds = task.ageSeconds;
      }
    }
  }

  return result;
}

function isExecutable(path) {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function findCli(name) {
  const pathValue = process.env.PATH ?? "";
  const extensions = process.platform === "win32" ? ["", ".exe", ".cmd", ".bat"] : [""];
  for (const directory of pathValue.split(delimiter)) {
    if (directory === "") {
      continue;
    }
    for (const extension of extensions) {
      const candidate = join(directory, `${name}${extension}`);
      if (existsSync(candidate) && isExecutable(candidate)) {
        return candidate;
      }
    }
  }
  return null;
}

const now = Date.now();
const queues = QUEUES.map((queue) => scanQueue(queue, now));

const summary = { total: 0, pending: 0, claimed: 0, completed: 0, blocked: 0, malformed: 0 };
for (const queue of queues) {
  summary.total += queue.tasks.length;
  summary.pending += queue.counts.pending;
  summary.claimed += queue.counts.claimed;
  summary.completed += queue.counts.completed;
  summary.blocked += queue.counts.blocked;
  summary.malformed += queue.malformed.length;
}

const headlessClis = HEADLESS_CLIS.map((name) => {
  const path = findCli(name);
  return { name, available: path !== null, path };
});

const report = {
  generatedAt: new Date(now).toISOString(),
  root: options.root,
  handoffDir,
  queues,
  summary,
  headlessClis,
  ok: summary.malformed === 0,
};

if (options.json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const lines = [];
  lines.push(`handoff bus — ${HANDOFF_DIR} (${handoffDir})`);
  lines.push("");

  for (const queue of queues) {
    const countLabel = queue.tasks.length === 1 ? "1 task" : `${queue.tasks.length} tasks`;
    const details = [];
    if (queue.missing) {
      details.push("directory missing");
    } else if (queue.tasks.length === 0) {
      details.push("empty");
    } else {
      details.push(`${queue.counts.pending} pending`);
      if (queue.counts.claimed > 0) {
        details.push(`${queue.counts.claimed} claimed`);
      }
      if (queue.counts.completed > 0) {
        details.push(`${queue.counts.completed} completed`);
      }
      if (queue.counts.blocked > 0) {
        details.push(`${queue.counts.blocked} blocked`);
      }
      if (queue.oldestPendingAgeSeconds !== null) {
        details.push(`oldest pending ${humanDuration(queue.oldestPendingAgeSeconds)}`);
      }
    }
    lines.push(`${queue.queue.padEnd(18)}${countLabel.padEnd(10)}${details.join(", ")}`);

    const tasks = [...queue.tasks].sort((left, right) => {
      const order = (task) => (task.status === "pending" ? 0 : task.status === "claimed" ? 1 : 2);
      return order(left) - order(right) || left.file.localeCompare(right.file);
    });
    for (const task of tasks) {
      const claim = task.status === "claimed" && task.claimedBy ? ` by ${task.claimedBy}` : "";
      lines.push(
        `  ${task.status.padEnd(10)}${task.age.padEnd(9)}${task.taskType.padEnd(20)}` +
          `${task.preferredModel.padEnd(24)}${task.id.padEnd(14)}${task.outputPath}${claim}`,
      );
    }
    for (const bad of queue.malformed) {
      lines.push(`  MALFORMED ${bad.file}`);
    }
    lines.push("");
  }

  const cliLine = headlessClis
    .map((cli) => `${cli.name} ${cli.available ? "yes" : "no"}`)
    .join("  ·  ");
  lines.push(`headless CLIs (not executed): ${cliLine}`);

  if (summary.malformed > 0) {
    lines.push("");
    lines.push(`malformed: ${summary.malformed} file(s) — fix these before relying on the queue`);
    for (const queue of queues) {
      for (const bad of queue.malformed) {
        lines.push(`  ${bad.file}`);
        for (const error of bad.errors) {
          lines.push(`    ${error}`);
        }
        for (const warning of bad.warnings ?? []) {
          lines.push(`    warning: ${warning}`);
        }
      }
    }
  }

  const warnings = queues.flatMap((queue) =>
    queue.tasks.flatMap((task) =>
      (task.warnings ?? []).map((warning) => `${task.file}: ${warning}`),
    ),
  );
  if (warnings.length > 0) {
    lines.push("");
    lines.push(`warnings: ${warnings.length}`);
    for (const warning of warnings) {
      lines.push(`  ${warning}`);
    }
  }

  console.log(lines.join("\n"));
}

process.exit(report.ok ? 0 : 1);
