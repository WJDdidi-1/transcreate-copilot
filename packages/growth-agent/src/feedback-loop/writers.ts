import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Classification, FeedbackItem } from "../types.js";

export const DEFAULT_REGRESSION_FIXTURE = "packages/core/tests/fixtures/feedback-regressions.json";
export const DEFAULT_INBOX_DIR = ".orca/inbox";

export interface RegressionCase {
  id: string;
  platform: string;
  intent: string;
  text: string;
  author: string;
  url?: string;
  recordedAt: string;
  source: "growth-agent";
}

export interface AppendResult {
  added: boolean;
  total: number;
  case: RegressionCase;
}

function readCases(fixturePath: string): RegressionCase[] {
  if (!existsSync(fixturePath)) {
    return [];
  }
  try {
    const parsed = JSON.parse(readFileSync(fixturePath, "utf8")) as unknown;
    return Array.isArray(parsed) ? (parsed as RegressionCase[]) : [];
  } catch {
    return [];
  }
}

/**
 * Append a real complaint to the core regression fixture. Append-only in
 * spirit: existing cases are preserved, duplicates by platform+id are skipped.
 */
export function appendRegressionCase(
  item: FeedbackItem,
  classification: Classification,
  fixturePath: string,
  now: Date = new Date(),
): AppendResult {
  const cases = readCases(fixturePath);
  const id = `${item.platform}:${item.id}`;
  const existing = cases.find((entry) => entry.id === id);
  if (existing) {
    return { added: false, total: cases.length, case: existing };
  }

  const regression: RegressionCase = {
    id,
    platform: item.platform,
    intent: classification.intent,
    text: item.text.slice(0, 4_000),
    author: item.author,
    url: item.url,
    recordedAt: now.toISOString(),
    source: "growth-agent",
  };
  cases.push(regression);

  mkdirSync(join(fixturePath, ".."), { recursive: true });
  writeFileSync(fixturePath, `${JSON.stringify(cases, null, 2)}\n`, "utf8");
  return { added: true, total: cases.length, case: regression };
}

function safeSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "feedback";
}

/** Token-frugal fix task written into `.orca/inbox/`. */
export function buildFixTask(item: FeedbackItem, classification: Classification): string {
  const context = Object.entries(item.context ?? {})
    .map(([key, value]) => `- ${key}: ${value}`)
    .join("\n");
  return `# [Auto-Feedback] ${classification.intent.replace(/_/g, " ")} on ${item.platform}

Quota: T1_ROUTINE on OpenCode Go. Escalate to Antigravity Pro only after two consecutive
failures on the same error. Read only the files this task names.

- Source: ${item.platform} ${item.id}
- Author: ${item.author}
- URL: ${item.url ?? "(none)"}
${context ? `${context}\n` : ""}- Classified: ${classification.intent} (${classification.source}, confidence ${classification.confidence.toFixed(2)})
- Matched signals: ${classification.matched.join(", ") || "(none)"}

## Report

> ${item.text.replace(/\n/g, "\n> ").slice(0, 1_500)}

## Do this

1. Reproduce or decide in one pass; do not ask the reporter for a screenshot first.
2. Add the case to \`packages/core/tests/fixtures/feedback-regressions.json\` if it is not there.
3. Add a failing test before the rule or prompt change.
4. Keep \`@transcreate/core\` browser-safe; no Node imports.
5. Run \`./scripts/multi-model-review.sh\`, then \`./scripts/auto-merge.sh fix/<slug> "<title>"\`.

If the report is not reproducible, close it with the version and platform you tried and the exact
input needed to reopen.
`;
}

export function writeFixTask(
  item: FeedbackItem,
  classification: Classification,
  inboxDir: string = DEFAULT_INBOX_DIR,
  now: Date = new Date(),
): string {
  mkdirSync(inboxDir, { recursive: true });
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  const path = join(
    inboxDir,
    `${stamp}-${safeSlug(item.platform)}-${safeSlug(classification.intent)}-${safeSlug(item.id)}.md`,
  );
  writeFileSync(path, buildFixTask(item, classification), "utf8");
  return path;
}

/** GitHub issue body. The label `[Auto-Feedback]` is applied by the connector. */
export function buildFeedbackIssue(item: FeedbackItem, classification: Classification): {
  title: string;
  body: string;
} {
  const title = `[Auto-Feedback] ${classification.intent.replace(/_/g, " ")}: ${item.text
    .replace(/\s+/g, " ")
    .slice(0, 70)}`;
  return {
    title,
    body: `Reported on ${item.platform} by @${item.author}: ${item.url ?? "(no link)"}

> ${item.text.replace(/\n/g, "\n> ").slice(0, 2_000)}

Classification: \`${classification.intent}\` (${classification.source}, confidence ${classification.confidence.toFixed(2)})
Matched: ${classification.matched.join(", ") || "(none)"}

Checklist:
- [ ] Reproduce or mark not reproducible with the exact input
- [ ] Add a regression fixture under \`packages/core/tests/fixtures/\`
- [ ] Fix the rule or prompt, keep core browser-safe
- [ ] Run the zero-cost gate and the quota-aware review
`,
  };
}
