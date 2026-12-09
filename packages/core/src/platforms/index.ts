import { productHuntRule } from "./producthunt.js";
import { redditRule } from "./reddit.js";
import type { PlatformId, PlatformRule } from "./types.js";
import { xRule } from "./x.js";

export {
  getPlatformLengthLimits,
  platformLengthLimits,
  renderPlatformLengthLimits,
} from "./limits.js";
export type { PlatformLengthLimit } from "./limits.js";
export { productHuntRule } from "./producthunt.js";
export { redditRule } from "./reddit.js";
export { platformIdSchema, platformRuleListSchema, platformRuleSchema } from "./types.js";
export type { PlatformId, PlatformRule } from "./types.js";
export { xRule } from "./x.js";

/** The canonical rule registry. Order only matters for overlapping host patterns. */
export const platformRules: readonly PlatformRule[] = [redditRule, xRule, productHuntRule];

export function getPlatformById(id: PlatformId): PlatformRule {
  const rule = platformRules.find((candidate) => candidate.id === id);
  if (!rule) {
    throw new Error(`Unknown platform id: ${id}`);
  }
  return rule;
}

function normalizeHost(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\.+$/, "")
    .replace(/^www\./, "");
}

/** Extract a normalized hostname from a full URL, bare host, or host + path. */
export function extractHostname(input: string): string | undefined {
  const trimmed = input.trim();
  if (!trimmed) {
    return undefined;
  }

  const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const url = new URL(withScheme);
    if (!url.hostname) {
      return undefined;
    }
    return normalizeHost(url.hostname);
  } catch {
    return undefined;
  }
}

/** True when `host` equals the pattern or is a subdomain of it. */
export function hostMatchesPattern(host: string, pattern: string): boolean {
  const normalizedHost = normalizeHost(host);
  const normalizedPattern = normalizeHost(pattern);
  if (!normalizedHost || !normalizedPattern) {
    return false;
  }
  return normalizedHost === normalizedPattern || normalizedHost.endsWith(`.${normalizedPattern}`);
}

/**
 * Resolve any URL, hostname, or hostname + path to its platform rule.
 * Handles `www.`, arbitrary subdomains, and Twitter's alias of X.
 * Returns undefined for malformed input or hosts outside the registry.
 */
export function resolvePlatform(input: string): PlatformRule | undefined {
  const host = extractHostname(input);
  if (!host) {
    return undefined;
  }

  return platformRules.find((rule) =>
    rule.hostPatterns.some((pattern) => hostMatchesPattern(host, pattern)),
  );
}

/** Convenience alias for callers that already have a `URL` object. */
export function resolvePlatformFromUrl(url: URL): PlatformRule | undefined {
  return resolvePlatform(url.href);
}
