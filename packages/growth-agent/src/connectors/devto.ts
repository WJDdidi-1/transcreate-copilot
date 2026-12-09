import { fromHttp, missingCredentials, requestJson } from "../http.js";
import type { ConnectorResult, DevtoConfig, FetchLike } from "../types.js";

const DEVTO_API = "https://dev.to/api";

export interface DevtoOptions {
  dryRun?: boolean;
  fetchImpl?: FetchLike;
}

export interface DevtoArticleInput {
  title: string;
  bodyMarkdown: string;
  tags?: string[];
  published?: boolean;
  description?: string;
  canonicalUrl?: string;
}

export interface PublishedArticle {
  id: number;
  url: string;
  title: string;
}

interface ArticleResponse {
  id?: number;
  url?: string;
  title?: string;
}

/** Publish a Dev.to article. Requires DEVTO_API_KEY. */
export async function publishDevtoArticle(
  config: DevtoConfig,
  article: DevtoArticleInput,
  options: DevtoOptions = {},
): Promise<ConnectorResult<PublishedArticle>> {
  if (!config.apiKey) {
    return missingCredentials("Dev.to");
  }
  if (article.title.trim().length === 0 || article.bodyMarkdown.trim().length === 0) {
    return {
      ok: false,
      dryRun: options.dryRun ?? false,
      error: { code: "INVALID_INPUT", message: "Dev.to article needs a title and body." },
    };
  }
  if (options.dryRun) {
    return {
      ok: true,
      dryRun: true,
      data: { id: 0, url: "https://dev.to/dry-run", title: article.title },
    };
  }

  const outcome = await requestJson<ArticleResponse>(options.fetchImpl ?? fetch, `${DEVTO_API}/articles`, {
    method: "POST",
    headers: { "api-key": config.apiKey },
    body: JSON.stringify({
      article: {
        title: article.title,
        body_markdown: article.bodyMarkdown,
        published: article.published ?? false,
        tags: article.tags,
        description: article.description,
        canonical_url: article.canonicalUrl,
      },
    }),
  });
  const result = fromHttp(outcome, false);
  if (!result.ok) {
    return result;
  }
  return {
    ok: true,
    dryRun: false,
    data: {
      id: result.data.id ?? 0,
      url: result.data.url ?? "",
      title: result.data.title ?? article.title,
    },
  };
}

export interface DevtoComment {
  id: string;
  author: string;
  body: string;
  createdAt?: string;
  url: string;
}

interface CommentResponse {
  id_code?: string;
  body_html?: string;
  created_at?: string;
  user?: { username?: string };
  children?: CommentResponse[];
}

function stripHtml(value: string): string {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export interface PollDevtoOptions extends DevtoOptions {
  articleId?: string;
}

/** Poll comments on an article. Dev.to's comment list is public, so no key is needed. */
export async function pollDevtoComments(
  config: DevtoConfig,
  options: PollDevtoOptions = {},
): Promise<ConnectorResult<DevtoComment[]>> {
  const articleId = options.articleId ?? config.articleId;
  if (!articleId) {
    return {
      ok: false,
      dryRun: options.dryRun ?? false,
      error: {
        code: "NOT_CONFIGURED",
        message: "Set DEVTO_ARTICLE_ID (or pass articleId) to poll Dev.to comments.",
      },
    };
  }
  if (options.dryRun) {
    return { ok: true, dryRun: true, data: [] };
  }

  const outcome = await requestJson<CommentResponse[] | CommentResponse>(
    options.fetchImpl ?? fetch,
    `${DEVTO_API}/comments?a_id=${encodeURIComponent(articleId)}`,
    { method: "GET" },
  );
  const result = fromHttp(outcome, false);
  if (!result.ok) {
    return result;
  }
  const raw = Array.isArray(result.data) ? result.data : [result.data];
  const flat: DevtoComment[] = [];
  for (const comment of raw) {
    flat.push({
      id: comment.id_code ?? "",
      author: comment.user?.username ?? "unknown",
      body: stripHtml(comment.body_html ?? ""),
      createdAt: comment.created_at,
      url: `https://dev.to/${comment.user?.username ?? "unknown"}/comment/${comment.id_code ?? ""}`,
    });
  }
  return { ok: true, dryRun: false, data: flat };
}

/** Post a comment on a Dev.to article. */
export async function postDevtoComment(
  config: DevtoConfig,
  articleId: string,
  bodyMarkdown: string,
  options: DevtoOptions = {},
): Promise<ConnectorResult<{ id: string }>> {
  if (!config.apiKey) {
    return missingCredentials("Dev.to");
  }
  if (options.dryRun) {
    return { ok: true, dryRun: true, data: { id: `dry-run-${Date.now()}` } };
  }
  const outcome = await requestJson<{ id_code?: string }>(options.fetchImpl ?? fetch, `${DEVTO_API}/comments`, {
    method: "POST",
    headers: { "api-key": config.apiKey },
    body: JSON.stringify({ comment: { body_markdown: bodyMarkdown }, a_id: Number(articleId) }),
  });
  const result = fromHttp(outcome, false);
  if (!result.ok) {
    return result;
  }
  return { ok: true, dryRun: false, data: { id: result.data.id_code ?? "" } };
}
