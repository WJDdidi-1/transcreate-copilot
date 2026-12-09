import type { PlatformRule } from "../platforms/index.js";

export function formatRuleList(items: readonly string[]): string {
  return items.map((item, index) => `${index + 1}. ${item}`).join("\n");
}

/** Render every rule dimension so prompts are driven by data, not vibes. */
export function renderPlatformContext(platform: PlatformRule): string {
  return [
    `Platform: ${platform.name} (${platform.id})`,
    "",
    "Community culture and unwritten rules:",
    formatRuleList(platform.communityCulture),
    "",
    "Banned AI / marketing phrases (never use these, not even in a quote unless the source itself is being critiqued):",
    formatRuleList(platform.bannedAiPhrases),
    "",
    "Preferred structure and formatting rhythm:",
    formatRuleList(platform.structureGuidelines),
    "",
    "Red flags that cause downvotes, reports, or bans:",
    formatRuleList(platform.redFlags),
  ].join("\n");
}
