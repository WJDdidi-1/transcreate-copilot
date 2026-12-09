import { fromHttp, missingCredentials, requestJson } from "../http.js";
import type { ConnectorResult, FetchLike, RedditConfig } from "../types.js";

const REDDIT_OAUTH = "https://oauth.reddit.com";
const REDDIT_TOKEN = "https://www.reddit.com/api/v1/access_token";

export interface RedditOptions {
  dryRun?: boolean;
  fetchImpl?: FetchLike;
}

function hasCredentials(config: RedditConfig): boolean {
  return Boolean(config.clientId && config.clientSecret && config.username && config.password);
}

interface TokenResponse {
  access_token?: string;
  token_type?: string;
  expires_in?: number;
  error?: string;
}

async function getAccessToken(
  config: RedditConfig,
  options: RedditOptions,
): Promise<ConnectorResult<string>> {
  if (!hasCredentials(config)) {
    return missingCredentials("Reddit");
  }
  const basic = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64");
  const body = new URLSearchParams({
    grant_type: "password",
    username: config.username,
    password: config.password,
  });
  const outcome = await requestJson<TokenResponse>(
    options.fetchImpl ?? fetch,
    REDDIT_TOKEN,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "User-Agent": config.userAgent,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    },
  );
  const result = fromHttp(outcome, false);
  if (!result.ok) {
    return result;
  }
  if (!result.data.access_token) {
    return {
      ok: false,
      dryRun: false,
      error: {
        code: "HTTP_ERROR",
        message: result.data.error ?? "Reddit did not return an access token.",
      },
    };
  }
  return { ok: true, dryRun: false, data: result.data.access_token };
}

export interface RedditSubmission {
  subreddit: string;
  title: string;
  kind: "self" | "link";
  text?: string;
  url?: string;
}

export interface SubmittedPost {
  id: string;
  url: string;
}

interface SubmitResponse {
  json?: {
    errors?: unknown[];
    data?: { id?: string; url?: string };
  };
}

/** Submit a self or link post. Requires a Reddit OAuth2 password grant. */
export async function submitRedditPost(
  config: RedditConfig,
  submission: RedditSubmission,
  options: RedditOptions = {},
): Promise<ConnectorResult<SubmittedPost>> {
  if (!hasCredentials(config)) {
    return missingCredentials("Reddit");
  }
  if (submission.title.trim().length === 0) {
    return {
      ok: false,
      dryRun: options.dryRun ?? false,
      error: { code: "INVALID_INPUT", message: "Reddit title is empty." },
    };
  }
  if (options.dryRun) {
    return {
      ok: true,
      dryRun: true,
      data: {
        id: `dry-run-${Date.now()}`,
        url: `https://www.reddit.com/r/${submission.subreddit}/comments/dry-run`,
      },
    };
  }

  const token = await getAccessToken(config, options);
  if (!token.ok) {
    return token;
  }

  const form = new URLSearchParams({
    api_type: "json",
    sr: submission.subreddit,
    title: submission.title,
    kind: submission.kind,
    resubmit: "true",
  });
  if (submission.kind === "self") {
    form.set("text", submission.text ?? "");
  } else {
    form.set("url", submission.url ?? "");
  }

  const outcome = await requestJson<SubmitResponse>(
    options.fetchImpl ?? fetch,
    `${REDDIT_OAUTH}/api/submit`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token.data}`,
        "User-Agent": config.userAgent,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    },
  );
  const result = fromHttp(outcome, false);
  if (!result.ok) {
    return result;
  }
  const errors = result.data.json?.errors ?? [];
  if (errors.length > 0) {
    return {
      ok: false,
      dryRun: false,
      error: {
        code: "HTTP_ERROR",
        message: `Reddit rejected the post: ${JSON.stringify(errors)}`,
        details: JSON.stringify(errors),
      },
    };
  }
  return {
    ok: true,
    dryRun: false,
    data: {
      id: result.data.json?.data?.id ?? "",
      url: result.data.json?.data?.url ?? "",
    },
  };
}

export interface RedditComment {
  id: string;
  author: string;
  body: string;
  createdAt?: string;
  url: string;
  parentId?: string;
}

interface CommentsResponse {
  data?: {
    children?: Array<{
      data?: {
        id?: string;
        author?: string;
        body?: string;
        created_utc?: number;
        permalink?: string;
        link_id?: string;
        parent_id?: string;
      };
    }>;
  };
}

export interface PollCommentsOptions extends RedditOptions {
  subreddit?: string;
  limit?: number;
  sinceId?: string;
}

/** Poll the newest comments on a subreddit. */
export async function pollRedditComments(
  config: RedditConfig,
  options: PollCommentsOptions = {},
): Promise<ConnectorResult<RedditComment[]>> {
  if (!hasCredentials(config)) {
    return missingCredentials("Reddit");
  }
  if (options.dryRun) {
    return { ok: true, dryRun: true, data: [] };
  }
  const token = await getAccessToken(config, options);
  if (!token.ok) {
    return token;
  }

  const subreddit = options.subreddit ?? config.subreddit;
  const params = new URLSearchParams({
    limit: String(Math.min(Math.max(options.limit ?? 25, 1), 100)),
    sort: "new",
  });
  const outcome = await requestJson<CommentsResponse>(
    options.fetchImpl ?? fetch,
    `${REDDIT_OAUTH}/r/${encodeURIComponent(subreddit)}/comments?${params.toString()}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token.data}`,
        "User-Agent": config.userAgent,
      },
    },
  );
  const result = fromHttp(outcome, false);
  if (!result.ok) {
    return result;
  }

  const comments = (result.data.data?.children ?? [])
    .map((child) => child.data)
    .filter((data): data is NonNullable<typeof data> => Boolean(data?.id && data.body))
    .map((data) => ({
      id: data.id ?? "",
      author: data.author ?? "[deleted]",
      body: data.body ?? "",
      createdAt: data.created_utc ? new Date(data.created_utc * 1000).toISOString() : undefined,
      url: data.permalink ? `https://www.reddit.com${data.permalink}` : "",
      parentId: data.parent_id,
    }));
  return { ok: true, dryRun: false, data: comments };
}

/** Reply to a comment or post. */
export async function replyToRedditThing(
  config: RedditConfig,
  parentId: string,
  text: string,
  options: RedditOptions = {},
): Promise<ConnectorResult<{ id: string }>> {
  if (!hasCredentials(config)) {
    return missingCredentials("Reddit");
  }
  if (options.dryRun) {
    return { ok: true, dryRun: true, data: { id: `dry-run-${Date.now()}` } };
  }
  const token = await getAccessToken(config, options);
  if (!token.ok) {
    return token;
  }
  const form = new URLSearchParams({
    api_type: "json",
    parent_id: parentId.startsWith("t1_") || parentId.startsWith("t3_") ? parentId : `t1_${parentId}`,
    text,
  });
  const outcome = await requestJson<{ json?: { data?: { things?: Array<{ data?: { id?: string } }> } } }>(
    options.fetchImpl ?? fetch,
    `${REDDIT_OAUTH}/api/comment`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token.data}`,
        "User-Agent": config.userAgent,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    },
  );
  const result = fromHttp(outcome, false);
  if (!result.ok) {
    return result;
  }
  return {
    ok: true,
    dryRun: false,
    data: { id: result.data.json?.data?.things?.[0]?.data?.id ?? "" },
  };
}
