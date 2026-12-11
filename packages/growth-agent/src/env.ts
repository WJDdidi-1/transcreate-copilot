import type { GrowthConfig } from "./types.js";

function value(env: Record<string, string | undefined>, key: string): string {
  return env[key]?.trim() ?? "";
}

/** `DRY_RUN` defaults to true: no connector writes anything unless explicitly disabled. */
export function parseBoolean(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === "") {
    return fallback;
  }
  const normalized = raw.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) {
    return true;
  }
  if (["0", "false", "no", "off"].includes(normalized)) {
    return false;
  }
  return fallback;
}

export function loadGrowthConfig(
  env: Record<string, string | undefined> = process.env,
): GrowthConfig {
  return {
    dryRun: parseBoolean(env.DRY_RUN, true),
    autoReply: parseBoolean(env.AUTO_REPLY, false),
    x: {
      apiKey: value(env, "X_API_KEY"),
      apiSecret: value(env, "X_API_SECRET"),
      accessToken: value(env, "X_ACCESS_TOKEN"),
      accessTokenSecret: value(env, "X_ACCESS_TOKEN_SECRET"),
      bearerToken: value(env, "X_BEARER_TOKEN") || undefined,
      userId: value(env, "X_USER_ID") || undefined,
    },
    reddit: {
      clientId: value(env, "REDDIT_CLIENT_ID"),
      clientSecret: value(env, "REDDIT_CLIENT_SECRET"),
      username: value(env, "REDDIT_USERNAME"),
      password: value(env, "REDDIT_PASSWORD"),
      userAgent: value(env, "REDDIT_USER_AGENT") || "transcreate-copilot/0.1",
      subreddit: value(env, "REDDIT_SUBREDDIT") || "SideProject",
    },
    devto: {
      apiKey: value(env, "DEVTO_API_KEY"),
      articleId: value(env, "DEVTO_ARTICLE_ID") || undefined,
    },
    bluesky: {
      handle: value(env, "BLUESKY_HANDLE"),
      appPassword: value(env, "BLUESKY_APP_PASSWORD"),
      service: value(env, "BLUESKY_SERVICE") || undefined,
    },
    github: {
      token: value(env, "GITHUB_TOKEN"),
      repo: value(env, "GITHUB_REPO"),
    },
    ollamaUrl: value(env, "OLLAMA_URL") || undefined,
  };
}

function missing(names: readonly (readonly [string, string])[]): string[] {
  return names.filter(([, current]) => current.length === 0).map(([label]) => label);
}

export interface MissingCredentials {
  x: string[];
  reddit: string[];
  devto: string[];
  bluesky: string[];
  github: string[];
}

/** Readable, secret-free missing-credential list for startup logs. */
export function describeMissingCredentials(config: GrowthConfig): MissingCredentials {
  return {
    x: missing([
      ["X_API_KEY", config.x.apiKey],
      ["X_API_SECRET", config.x.apiSecret],
      ["X_ACCESS_TOKEN", config.x.accessToken],
      ["X_ACCESS_TOKEN_SECRET", config.x.accessTokenSecret],
    ]),
    reddit: missing([
      ["REDDIT_CLIENT_ID", config.reddit.clientId],
      ["REDDIT_CLIENT_SECRET", config.reddit.clientSecret],
      ["REDDIT_USERNAME", config.reddit.username],
      ["REDDIT_PASSWORD", config.reddit.password],
    ]),
    devto: missing([["DEVTO_API_KEY", config.devto.apiKey]]),
    bluesky: missing([
      ["BLUESKY_HANDLE", config.bluesky.handle],
      ["BLUESKY_APP_PASSWORD", config.bluesky.appPassword],
    ]),
    github: missing([
      ["GITHUB_TOKEN", config.github.token],
      ["GITHUB_REPO", config.github.repo],
    ]),
  };
}

export function redditCredentialsPresent(config: GrowthConfig): boolean {
  return describeMissingCredentials(config).reddit.length === 0;
}

export function devtoCredentialsPresent(config: GrowthConfig): boolean {
  return describeMissingCredentials(config).devto.length === 0;
}

export function blueskyCredentialsPresent(config: GrowthConfig): boolean {
  return describeMissingCredentials(config).bluesky.length === 0;
}

export function githubCredentialsPresent(config: GrowthConfig): boolean {
  return describeMissingCredentials(config).github.length === 0;
}
