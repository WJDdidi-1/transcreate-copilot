import type { PlatformRule } from "./types.js";

/**
 * Phrases that are banned on every community in the registry.
 *
 * This is the shared floor, not the whole list: each platform rule may add residue that is
 * specific to its audience (Product Hunt launch-speak, X engagement bait, HN growth jargon).
 */
export const BASE_BANNED_AI_PHRASES: readonly string[] = [
  "thrilled to announce",
  "we're excited to share",
  "game-changer",
  "game changer",
  "delve into",
  "elevate your workflow",
  "in today's fast-paced world",
  "in the ever-evolving landscape",
  "revolutionary",
  "cutting-edge",
  "seamless integration",
  "unlock the power",
  "supercharge",
  "take it to the next level",
  "best-in-class",
  "robust solution",
  "empower your team",
  "leverage",
  "synergy",
  "effortless",
  "state-of-the-art",
  "transformative",
  "innovative solution",
  "without further ado",
  "it's worth noting",
  "a testament to",
  "look no further",
  "unparalleled",
  "world-class",
  "dive deep",
  "harness the power",
  "as an AI language model",
] as const;

export function withBasePhrases(extra: readonly string[]): string[] {
  return [...new Set([...BASE_BANNED_AI_PHRASES, ...extra])];
}

export type { PlatformRule };
