export const CONNECTOR_NAMES = ["x", "reddit", "devto", "bluesky", "github"] as const;
export type ConnectorName = (typeof CONNECTOR_NAMES)[number];

export const FEEDBACK_INTENTS = [
  "bug_report",
  "feature_request",
  "translation_feels_off",
  "praise",
  "spam",
  "question",
  "other",
] as const;
export type FeedbackIntent = (typeof FEEDBACK_INTENTS)[number];

export interface Classification {
  intent: FeedbackIntent;
  /** 0–1 confidence from the local rules, or 0.7 when an LLM resolved it. */
  confidence: number;
  /** Local rule fragments that matched. */
  matched: string[];
  /** True when local rules were not confident enough and an LLM may decide. */
  needsLlm: boolean;
  source: "local" | "llm";
}

export interface FeedbackItem {
  platform: ConnectorName;
  id: string;
  author: string;
  text: string;
  url?: string;
  createdAt?: string;
  /** Platform-specific context: subreddit, article id, issue number, parent comment. */
  context?: Record<string, string>;
}

export interface DraftedReply {
  item: FeedbackItem;
  classification: Classification;
  body: string;
  sent: boolean;
  dryRun: boolean;
  error?: string;
}

export interface ConnectorError {
  code:
    | "MISSING_CREDENTIALS"
    | "NOT_CONFIGURED"
    | "INVALID_INPUT"
    | "HTTP_ERROR"
    | "NETWORK_ERROR"
    | "RATE_LIMITED";
  message: string;
  status?: number;
  retryAfterSeconds?: number;
  details?: string;
}

export type ConnectorResult<T> =
  | { ok: true; dryRun: boolean; data: T }
  | { ok: false; dryRun: boolean; error: ConnectorError };

export type FetchLike = typeof fetch;

export interface XConfig {
  apiKey: string;
  apiSecret: string;
  accessToken: string;
  accessTokenSecret: string;
  /** User-context token for reads; OAuth 1.0a creds are used when absent. */
  bearerToken?: string;
  /** X user id for mention polling. */
  userId?: string;
}

export interface RedditConfig {
  clientId: string;
  clientSecret: string;
  username: string;
  password: string;
  userAgent: string;
  /** Default subreddit for polling and launch posts. */
  subreddit: string;
}

export interface DevtoConfig {
  apiKey: string;
  /** Optional article id for comment polling. */
  articleId?: string;
}

export interface BlueskyConfig {
  handle: string;
  /** App password from https://bsky.app/settings/app-passwords, not the account password. */
  appPassword: string;
  /** Defaults to https://bsky.social; set for a self-hosted PDS. */
  service?: string;
}

export interface GithubConfig {
  token: string;
  /** `owner/repo`. */
  repo: string;
}

export interface GrowthConfig {
  dryRun: boolean;
  autoReply: boolean;
  x: XConfig;
  reddit: RedditConfig;
  devto: DevtoConfig;
  bluesky: BlueskyConfig;
  github: GithubConfig;
  ollamaUrl?: string;
}

export interface CampaignFile {
  path: string;
  platform: string;
  title: string;
  content: string;
}
