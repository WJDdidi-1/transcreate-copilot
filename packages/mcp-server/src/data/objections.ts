import type { Objection } from "../types.js";
import { excerptAt, findAll } from "../lib/text.js";

interface ObjectionEntry {
  id: string;
  pattern: RegExp;
  premise: string;
  replyHint: string;
}

/**
 * Technical objections that recur in Show HN and developer threads. Each entry turns a
 * phrase into the assumption behind it, so the host agent can answer the premise instead
 * of arguing with the wording.
 */
export const OBJECTION_ENTRIES: readonly ObjectionEntry[] = [
  {
    id: "prompt-wrapper",
    pattern:
      /\b(?:ai|chatgpt|gpt(?:-?\d+(?:\.\d+)?)?|llm|prompt|thin|api)\s+wrapper\b|\bjust (?:an? )?(?:thin |prompt |api |ai )?wrapper\b|\bwrapper (?:around|over|on top of) (?:openai|gpt|chatgpt|an? llm|an? api)\b|\b(?:3|three)[- ]line system prompt\b|\bsystem prompt\b|\bprompt wrapper\b|\bjust (?:calls|wraps|hits) (?:the )?(?:openai|gpt|chatgpt|llm|api)\b|\bglorified (?:prompt|chatgpt|wrapper)\b/giu,
    premise: "the product is only a prompt or API wrapper around a general model",
    replyHint:
      "Name the deterministic mechanism, data, or workflow that the model does not supply, and one case where the wrapper alone fails.",
  },
  {
    id: "no-demand",
    pattern:
      /\bnobody (?:actually )?(?:has|needs|wants|asked for)\b|\bwho (?:actually )?asked for this\b|\bsolution (?:in search of|looking for) a problem\b|\bno one (?:needs|wants|asked for)\b/giu,
    premise: "the problem is invented and there is no demonstrated demand",
    replyHint:
      "Give the concrete person, the workflow that exists today, and the evidence (a number, a quote, a paid user) that the problem is real.",
  },
  {
    id: "reinventing-the-wheel",
    pattern:
      /\breinvent(?:ing)? the wheel\b|\bwhy not just\b|\bjust use (?:excel|notion|a spreadsheet|the existing)\b|\balready (?:exists|solved)\b/giu,
    premise: "an existing tool already solves this, so the work duplicates it",
    replyHint:
      "Name the existing tool, the constraint it does not cover, and the measured difference for that constraint.",
  },
  {
    id: "no-moat",
    pattern:
      /\b(?:no|any|what'?s the|where'?s the) moat\b|\bnot (?:technically )?defensible\b|\banyone can (?:build|copy|clone) (?:this|it)\b|\beasy to clone\b/giu,
    premise: "there is no durable technical advantage; anyone can copy it",
    replyHint:
      "Name what compounds: proprietary data, distribution, workflow depth, or switching cost. If none exists yet, say so and describe the plan.",
  },
  {
    id: "toy-project",
    pattern:
      /\btoy (?:project|demo)\b|\bweekend project\b|\bjust a (?:demo|prototype|hack)\b|\bthin veneer\b/giu,
    premise: "this is a demo rather than a product that survives real use",
    replyHint:
      "Show the production constraint it already handles (load, failure, cost, edge case) or state the honest limit and the next test.",
  },
  {
    id: "accuracy",
    pattern:
      /\bhallucinat\w+\b|\bnot (?:reliable|accurate) enough\b|\bwill (?:get|be) (?:things )?wrong\b/giu,
    premise: "the model output cannot be trusted on the cases that matter",
    replyHint:
      "Give the accuracy measurement, the failure mode, and what the tool does instead of guessing (refusal, citation, deterministic check).",
  },
];

/**
 * Find technical objections in a post. Results are ordered by where they appear so the
 * first entry is the one the thread raises first.
 */
export function detectObjections(text: string): Objection[] {
  const found: { index: number; objection: Objection }[] = [];
  const seen = new Set<string>();
  for (const entry of OBJECTION_ENTRIES) {
    const matches = findAll(text, entry.pattern);
    if (matches.length === 0 || seen.has(entry.id)) {
      continue;
    }
    const first = matches[0]!;
    seen.add(entry.id);
    found.push({
      index: first.index,
      objection: {
        id: entry.id,
        quote: excerptAt(text, first.index, first.value.length),
        premise: entry.premise,
        replyHint: entry.replyHint,
      },
    });
  }
  return found.sort((a, b) => a.index - b.index).map((entry) => entry.objection);
}
