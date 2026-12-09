import type { Classification, FeedbackItem, FeedbackIntent } from "../types.js";

const ACTIONABLE: readonly FeedbackIntent[] = [
  "bug_report",
  "feature_request",
  "translation_feels_off",
];

export function isActionable(intent: FeedbackIntent): boolean {
  return ACTIONABLE.includes(intent);
}

/**
 * Draft a short reply in the platform's register. No invented facts, no
 * promises, no template gratitude beyond one line.
 */
export function draftReply(item: FeedbackItem, classification: Classification): string {
  const platform = item.platform;

  switch (classification.intent) {
    case "bug_report":
      return [
        "Thanks for the report. Can you share the version, the platform, and the exact draft you used?",
        "I'll reproduce it and reply here with either a fix or what I need.",
      ].join("\n\n");
    case "feature_request":
      return [
        "That's a reasonable use case. It isn't in v0.1, but I'll track it.",
        "What workflow would it replace for you? That decides whether it's a small rule or a real feature.",
      ].join("\n\n");
    case "translation_feels_off":
      return [
        "Useful catch. Can you paste the source draft and the sentence that landed wrong?",
        "I'll add it to the regression fixtures and fix the rule that missed it.",
      ].join("\n\n");
    case "praise":
      return platform === "x"
        ? "Thanks. If you hit a case where the output still sounds translated, send it over."
        : "Thanks, glad it helped. If you hit a case where the output still sounds translated, paste it here and I'll fix the rule.";
    case "question":
      return "Good question. Which platform and source language are you using? I don't want to guess at the answer.";
    case "spam":
      return "";
    case "other":
      return "I'm not sure I follow. Which draft and platform do you mean? I'll take a concrete look.";
  }
}

/** A short operator note: what to fix and where to start. */
export function buildFixHint(classification: Classification): string {
  switch (classification.intent) {
    case "bug_report":
      return "Reproduce, add a failing test, then fix. Escalate to Antigravity Pro only after two failures on the same error.";
    case "feature_request":
      return "Decide in or out. If in, add a platform rule or a prompt constraint; do not add a new dependency for a copy fix.";
    case "translation_feels_off":
      return "Add the source/target pair to the regression fixture, update the platform blacklist or writing-voice rule, and keep the core browser-safe.";
    default:
      return "Classify, answer, and close. No code change unless the thread reveals a reproducible defect.";
  }
}
