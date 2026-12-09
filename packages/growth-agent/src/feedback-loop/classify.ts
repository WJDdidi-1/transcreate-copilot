import { route } from "@transcreate/quota-router";
import type { Classification, FeedbackIntent } from "../types.js";

interface LocalRule {
  intent: FeedbackIntent;
  weight: number;
  patterns: readonly RegExp[];
}

/**
 * Local rules run first and cost nothing. Order is a tie-breaker, not a
 * priority override: the highest total weight wins.
 */
const LOCAL_RULES: readonly LocalRule[] = [
  {
    intent: "spam",
    weight: 3,
    patterns: [
      /\b(buy|cheap|free)\b[^.!?]{0,30}\b(followers|likes|views|subscribers)\b/i,
      /\b(airdrop|crypto|nft|forex|casino)\b/i,
      /\b(dm|pm) me\b/i,
      /check (out )?my (profile|bio|channel)/i,
      /\b(telegram|whatsapp)\b[^.!?]{0,20}\b(contact|join|group)\b/i,
      /(加微信|私信我|刷单|免费领取|推广引流)/,
    ],
  },
  {
    intent: "translation_feels_off",
    weight: 3,
    patterns: [
      /\btranslation(ese)?\b/i,
      /\btranslat(e|ed|ing)\b[^.!?]{0,40}\b(weird|off|wrong|unnatural|stiff)\b/i,
      /\b(sounds?|reads?)\s+(weird|off|unnatural|stiff|like a translation)\b/i,
      /\bdoesn'?t sound (native|natural|right)\b/i,
      /(机翻|翻译腔|不自然|中式英语|语感|本地化|读起来怪)/,
    ],
  },
  {
    intent: "bug_report",
    weight: 2,
    patterns: [
      /\bbug\b/i,
      /\bcrash(es|ed|ing)?\b/i,
      /\b(error|exception|stack trace)\b/i,
      /\bbroken\b/i,
      /\b(doesn'?t|does not|won'?t) work\b/i,
      /\bnot working\b/i,
      /\b(fail(s|ed|ing)?|regression)\b/i,
      /(报错|崩溃|闪退|打不开|坏了|失败|用不了)/,
    ],
  },
  {
    intent: "feature_request",
    weight: 2,
    patterns: [
      /\bfeature request\b/i,
      /\b(please|can you|could you) add\b/i,
      /\bwould (be nice|love|be great) (to|if)\b/i,
      /\bsupport for\b/i,
      /\b(requesting|i wish|it would help if)\b/i,
      /(希望(能)?(增加|支持|加入)|功能(建议|需求)|能不能加|可不可以加)/,
    ],
  },
  {
    intent: "praise",
    weight: 2,
    patterns: [
      /\blove (it|this|the|how)\b/i,
      /\b(great|awesome|excellent|brilliant|helpful)\b/i,
      /\bthank(s| you)\b/i,
      /\bnice (work|one|job)\b/i,
      /(好用|谢谢|太棒了|很喜欢|不错|感谢)/,
    ],
  },
  {
    intent: "question",
    weight: 1,
    patterns: [
      /\?\s*$/,
      /？\s*$/,
      /\bhow (do|can|does|to|should)\b/i,
      /\bwhat (is|does|about|happens)\b/i,
      /\bwhy (does|is|do)\b/i,
      /(怎么|如何|可以吗|支持吗|有没有)/,
    ],
  },
];

const PRIORITY: Record<FeedbackIntent, number> = {
  spam: 70,
  translation_feels_off: 60,
  bug_report: 50,
  feature_request: 40,
  question: 30,
  praise: 20,
  other: 0,
};

/** Classify with local rules only. No network, no quota spend. */
export function classifyFeedback(text: string): Classification {
  const normalized = text.trim();
  if (normalized.length === 0) {
    return {
      intent: "other",
      confidence: 0,
      matched: [],
      needsLlm: true,
      source: "local",
    };
  }

  const scores = new Map<FeedbackIntent, number>();
  const matched: string[] = [];
  for (const rule of LOCAL_RULES) {
    for (const pattern of rule.patterns) {
      const match = normalized.match(pattern);
      if (match) {
        scores.set(rule.intent, (scores.get(rule.intent) ?? 0) + rule.weight);
        matched.push(match[0]);
      }
    }
  }

  if (scores.size === 0) {
    return {
      intent: "other",
      confidence: 0,
      matched: [],
      needsLlm: true,
      source: "local",
    };
  }

  const ranked = [...scores.entries()].sort(
    ([aIntent, aScore], [bIntent, bScore]) =>
      bScore - aScore || PRIORITY[bIntent] - PRIORITY[aIntent],
  );
  const [intent, score] = ranked[0] ?? ["other", 0];
  const tied = ranked.filter(([, candidate]) => candidate === score).length > 1;
  const confidence = Math.min(0.95, 0.45 + score * 0.1);

  return {
    intent,
    confidence,
    matched: [...new Set(matched)],
    needsLlm: tied && score < 3,
    source: "local",
  };
}

export interface EscalationOptions {
  /** Optional OpenCode Go classifier. Only called when local rules are unsure. */
  llm?: (text: string) => Promise<FeedbackIntent | null>;
  /** Quota gate. Defaults to a T1_ROUTINE route decision. */
  canUseLlm?: () => boolean | Promise<boolean>;
  /** Precomputed local result, for tests. */
  local?: Classification;
}

/**
 * Local rules first. Only an ambiguous classification may escalate to OpenCode
 * Go, and only while the quota router still routes T1_ROUTINE there.
 */
export async function classifyWithEscalation(
  text: string,
  options: EscalationOptions = {},
): Promise<Classification> {
  const local = options.local ?? classifyFeedback(text);
  if (!local.needsLlm || !options.llm) {
    return local;
  }

  const allowed = options.canUseLlm
    ? await options.canUseLlm()
    : route("T1_ROUTINE", { appendLog: true }).decision === "opencode-go";

  if (!allowed) {
    return {
      ...local,
      matched: [...local.matched, "llm skipped: quota router did not allow T1_ROUTINE"],
    };
  }

  const intent = await options.llm(text);
  if (!intent || intent === "other") {
    return local;
  }
  return {
    intent,
    confidence: 0.7,
    matched: [...local.matched, "llm classification"],
    needsLlm: false,
    source: "llm",
  };
}
