import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import type { UsageLogRecord } from "./types.js";

/** Append one JSON line. The log is append-only; callers never rewrite it. */
export function appendUsageRecord(logPath: string, record: UsageLogRecord): void {
  mkdirSync(dirname(logPath), { recursive: true });
  appendFileSync(logPath, `${JSON.stringify(record)}\n`, { encoding: "utf8", flag: "a" });
}

/** Read all records, ignoring blank lines. Used by quota:check and tests. */
export function readUsageLog(logPath: string): UsageLogRecord[] {
  if (!existsSync(logPath)) {
    return [];
  }
  return readFileSync(logPath, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as UsageLogRecord);
}
