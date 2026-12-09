import { fromHttp, missingCredentials, requestJson } from "../http.js";
import type { ConnectorResult, FetchLike, XConfig } from "../types.js";
import { oauth1AuthorizationHeader } from "./oauth1.js";

const X_API = "https://api.x.com/2";

export interface TweetOptions {
  dryRun?: boolean;
  replyTo?: string;
  fetchImpl?: FetchLike;
}

export interface PostedTweet {
  id: string;
  text: string;
}

interface TweetResponse {
  data: { id: string; text: string };
}

function credentials(config: XConfig) {
  return {
    consumerKey: config.apiKey,
    consumerSecret: config.apiSecret,
    accessToken: config.accessToken,
    accessTokenSecret: config.accessTokenSecret,
  };
}

function hasCredentials(config: XConfig): boolean {
  return Boolean(
    config.apiKey && config.apiSecret && config.accessToken && config.accessTokenSecret,
  );
}

/** Post one tweet, optionally as a reply. Dry run never calls the network. */
export async function postTweet(
  config: XConfig,
  text: string,
  options: TweetOptions = {},
): Promise<ConnectorResult<PostedTweet>> {
  if (!hasCredentials(config)) {
    return missingCredentials("X");
  }
  if (text.trim().length === 0) {
    return {
      ok: false,
      dryRun: options.dryRun ?? false,
      error: { code: "INVALID_INPUT", message: "Tweet text is empty." },
    };
  }
  if (options.dryRun) {
    return { ok: true, dryRun: true, data: { id: `dry-run-${Date.now()}`, text } };
  }

  const url = `${X_API}/tweets`;
  const outcome = await requestJson<TweetResponse>(
    options.fetchImpl ?? fetch,
    url,
    {
      method: "POST",
      headers: {
        Authorization: oauth1AuthorizationHeader("POST", url, credentials(config)),
      },
      body: JSON.stringify({
        text,
        ...(options.replyTo ? { reply: { in_reply_to_tweet_id: options.replyTo } } : {}),
      }),
    },
  );
  const result = fromHttp(outcome, false);
  if (!result.ok) {
    return result;
  }
  return { ok: true, dryRun: false, data: { id: result.data.data.id, text: result.data.data.text } };
}

/** Post a thread in order. Each post replies to the previous one. */
export async function postThread(
  config: XConfig,
  posts: readonly string[],
  options: TweetOptions = {},
): Promise<ConnectorResult<PostedTweet[]>> {
  if (posts.length === 0) {
    return {
      ok: false,
      dryRun: options.dryRun ?? false,
      error: { code: "INVALID_INPUT", message: "Thread needs at least one post." },
    };
  }

  const published: PostedTweet[] = [];
  let replyTo = options.replyTo;
  let dryRun = options.dryRun ?? false;
  for (const post of posts) {
    const result = await postTweet(config, post, { ...options, replyTo });
    if (!result.ok) {
      return result;
    }
    dryRun = result.dryRun;
    published.push(result.data);
    replyTo = result.data.id;
  }
  return { ok: true, dryRun, data: published };
}

export interface XMention {
  id: string;
  text: string;
  authorId: string;
  createdAt?: string;
  url: string;
}

interface MentionsResponse {
  data?: Array<{ id: string; text: string; author_id?: string; created_at?: string }>;
}

export interface PollMentionsOptions {
  sinceId?: string;
  maxResults?: number;
  dryRun?: boolean;
  fetchImpl?: FetchLike;
}

/** Poll recent mentions. Requires X_USER_ID and either a bearer token or OAuth1 creds. */
export async function pollMentions(
  config: XConfig,
  options: PollMentionsOptions = {},
): Promise<ConnectorResult<XMention[]>> {
  if (!config.userId) {
    return {
      ok: false,
      dryRun: options.dryRun ?? false,
      error: {
        code: "NOT_CONFIGURED",
        message: "Set X_USER_ID to poll mentions (GET /2/users/:id/mentions).",
      },
    };
  }
  if (!config.bearerToken && !hasCredentials(config)) {
    return missingCredentials("X");
  }
  if (options.dryRun) {
    return { ok: true, dryRun: true, data: [] };
  }

  const params = new URLSearchParams({
    max_results: String(Math.min(Math.max(options.maxResults ?? 10, 5), 100)),
    "tweet.fields": "created_at,author_id",
  });
  if (options.sinceId) {
    params.set("since_id", options.sinceId);
  }
  const url = `${X_API}/users/${encodeURIComponent(config.userId)}/mentions?${params.toString()}`;
  const authorization =
    config.bearerToken !== undefined
      ? `Bearer ${config.bearerToken}`
      : oauth1AuthorizationHeader("GET", url, credentials(config));

  const outcome = await requestJson<MentionsResponse>(options.fetchImpl ?? fetch, url, {
    method: "GET",
    headers: { Authorization: authorization },
  });
  const result = fromHttp(outcome, false);
  if (!result.ok) {
    return result;
  }

  const mentions = (result.data.data ?? []).map((tweet) => ({
    id: tweet.id,
    text: tweet.text,
    authorId: tweet.author_id ?? "",
    createdAt: tweet.created_at,
    url: `https://x.com/i/web/status/${tweet.id}`,
  }));
  return { ok: true, dryRun: false, data: mentions };
}
