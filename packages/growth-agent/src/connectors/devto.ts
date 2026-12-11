import { fromHttp, missingCredentials, requestJson } from "../http.js";
import type { ConnectorResult, DevtoConfig, FetchLike } from "../types.js";

const DEVTO_API = "https://dev.to/api";

/** Conservative comment length guard; Dev.to has no documented hard limit. */
const MAX_COMMENT_LENGTH = 25_000;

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

/**
 * Update an existing Dev.to article.
 * Endpoint: `PUT https://dev.to/api/articles/:id` with the same `article`
 * envelope as publishing. Returns the refreshed id, url and title.
 */
export async function updateDevtoArticle(
  config: DevtoConfig,
  articleId: string | number,
  article: DevtoArticleInput,
  options: DevtoOptions = {},
): Promise<ConnectorResult<PublishedArticle>> {
  if (!config.apiKey) {
    return missingCredentials("Dev.to");
  }
  const normalizedId = normalizeArticleId(articleId);
  if (!normalizedId) {
    return {
      ok: false,
      dryRun: options.dryRun ?? false,
      error: {
        code: "INVALID_INPUT",
        message: `Dev.to update needs a numeric article id, got "${articleId}".`,
      },
    };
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
      data: { id: Number(normalizedId), url: "https://dev.to/dry-run", title: article.title },
    };
  }

  const outcome = await requestJson<ArticleResponse>(
    options.fetchImpl ?? fetch,
    `${DEVTO_API}/articles/${normalizedId}`,
    {
      method: "PUT",
      headers: { "api-key": config.apiKey },
      body: JSON.stringify({
        article: {
          title: article.title,
          body_markdown: article.bodyMarkdown,
          published: article.published ?? true,
          tags: article.tags,
          description: article.description,
          canonical_url: article.canonicalUrl,
        },
      }),
    },
  );
  const result = fromHttp(outcome, false);
  if (!result.ok) {
    return result;
  }
  return {
    ok: true,
    dryRun: false,
    data: {
      id: result.data.id ?? Number(normalizedId),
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
  /** Parent comment id (`id_code`) when this comment is a reply. */
  parentId?: string;
  /** 0 for a top-level comment, 1+ for a nested reply. */
  depth?: number;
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
  /** 1-based page of top-level comments. */
  page?: number;
}

function normalizeArticleId(raw: string | number | undefined): string | null {
  const trimmed = raw === undefined ? "" : String(raw).trim();
  if (!/^\d+$/.test(trimmed) || Number(trimmed) <= 0) {
    return null;
  }
  return trimmed;
}

/**
 * Comment ids are base-26 `id_code`s (`1000.to_s(26)` → "1cc") while the
 * creation payload wants the numeric `parent_id`. Accept either form and
 * convert; pure digits are always treated as an already-numeric id.
 */
function normalizeParentId(raw: string | undefined): string | null {
  const trimmed = raw?.trim() ?? "";
  if (trimmed.length === 0) {
    return null;
  }
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed) > 0 ? trimmed : null;
  }
  if (!/^[0-9a-p]+$/i.test(trimmed)) {
    return null;
  }
  const numeric = Number.parseInt(trimmed.toLowerCase(), 26);
  return Number.isFinite(numeric) && numeric > 0 ? String(numeric) : null;
}

/**
 * Fetch an article's comments (`GET /api/comments?a_id=<articleId>`).
 *
 * Dev.to returns a threaded tree: top-level comments carry `children` arrays.
 * The connector flattens it depth-first and keeps the parent id so the feedback
 * loop can reply to the right thread. The endpoint is public, so no API key is
 * required to read.
 */
export async function fetchDevtoComments(
  config: DevtoConfig,
  options: PollDevtoOptions = {},
): Promise<ConnectorResult<DevtoComment[]>> {
  const articleId = normalizeArticleId(options.articleId ?? config.articleId);
  if (!articleId) {
    return {
      ok: false,
      dryRun: options.dryRun ?? false,
      error: {
        code: "NOT_CONFIGURED",
        message: "Set DEVTO_ARTICLE_ID (or pass a numeric articleId) to fetch Dev.to comments.",
      },
    };
  }
  if (options.dryRun) {
    return { ok: true, dryRun: true, data: [] };
  }

  const params = new URLSearchParams({ a_id: articleId });
  if (options.page !== undefined && options.page > 0) {
    params.set("page", String(Math.floor(options.page)));
  }
  const outcome = await requestJson<CommentResponse[] | CommentResponse>(
    options.fetchImpl ?? fetch,
    `${DEVTO_API}/comments?${params.toString()}`,
    { method: "GET" },
  );
  const result = fromHttp(outcome, false);
  if (!result.ok) {
    return result;
  }
  const roots = Array.isArray(result.data) ? result.data : [result.data];
  const flat: DevtoComment[] = [];

  const visit = (comment: CommentResponse, depth: number, parentId?: string): void => {
    const id = comment.id_code ?? "";
    flat.push({
      id,
      author: comment.user?.username ?? "unknown",
      body: stripHtml(comment.body_html ?? ""),
      createdAt: comment.created_at,
      url: `https://dev.to/${comment.user?.username ?? "unknown"}/comment/${id}`,
      ...(parentId ? { parentId } : {}),
      depth,
    });
    for (const child of comment.children ?? []) {
      visit(child, depth + 1, id || parentId);
    }
  };

  for (const root of roots) {
    visit(root, 0);
  }
  return { ok: true, dryRun: false, data: flat };
}

/** Backwards-compatible name used by the feedback poller. */
export async function pollDevtoComments(
  config: DevtoConfig,
  options: PollDevtoOptions = {},
): Promise<ConnectorResult<DevtoComment[]>> {
  return fetchDevtoComments(config, options);
}

/**
 * Post a comment on a Dev.to article, or reply inside a thread.
 *
 * Payload shape (Forem comments API):
 * ```json
 * {
 *   "comment": {
 *     "body_markdown": "text",
 *     "commentable_id": 123,
 *     "commentable_type": "Article",
 *     "parent_id": 456
 *   }
 * }
 * ```
 * `parent_id` is omitted for a top-level comment. As of December 2026 the public
 * Forem OpenAPI spec documents `GET /api/comments` and `GET /api/comments/{id}`
 * but not comment creation; this is the payload the Forem comment form posts,
 * implemented defensively with local validation and readable HTTP errors.
 */
export async function postDevtoComment(
  config: DevtoConfig,
  articleId: string,
  bodyMarkdown: string,
  options: DevtoOptions & { parentId?: string } = {},
): Promise<ConnectorResult<{ id: string }>> {
  if (!config.apiKey) {
    return missingCredentials("Dev.to");
  }
  const normalizedArticleId = normalizeArticleId(articleId);
  if (!normalizedArticleId) {
    return {
      ok: false,
      dryRun: options.dryRun ?? false,
      error: {
        code: "INVALID_INPUT",
        message: `Dev.to comment needs a numeric article id, got "${articleId}".`,
      },
    };
  }
  const body = bodyMarkdown.trim();
  if (body.length === 0) {
    return {
      ok: false,
      dryRun: options.dryRun ?? false,
      error: { code: "INVALID_INPUT", message: "Dev.to comment body is empty." },
    };
  }
  if (body.length > MAX_COMMENT_LENGTH) {
    return {
      ok: false,
      dryRun: options.dryRun ?? false,
      error: {
        code: "INVALID_INPUT",
        message: `Dev.to comment is ${body.length} characters; keep it under ${MAX_COMMENT_LENGTH}.`,
      },
    };
  }
  let parentId: string | undefined;
  if (options.parentId !== undefined) {
    const normalizedParent = normalizeParentId(options.parentId);
    if (!normalizedParent) {
      return {
        ok: false,
        dryRun: options.dryRun ?? false,
        error: {
          code: "INVALID_INPUT",
          message: `Dev.to reply needs a numeric or base-26 parent comment id, got "${options.parentId}".`,
        },
      };
    }
    parentId = normalizedParent;
  }
  if (options.dryRun) {
    return { ok: true, dryRun: true, data: { id: `dry-run-${Date.now()}` } };
  }

  const outcome = await requestJson<{ id_code?: string; id?: number }>(
    options.fetchImpl ?? fetch,
    `${DEVTO_API}/comments`,
    {
      method: "POST",
      headers: { "api-key": config.apiKey },
      body: JSON.stringify({
        comment: {
          body_markdown: body,
          commentable_id: Number(normalizedArticleId),
          commentable_type: "Article",
          ...(parentId ? { parent_id: Number(parentId) } : {}),
        },
      }),
    },
  );
  const result = fromHttp(outcome, false);
  if (!result.ok) {
    return result;
  }
  return {
    ok: true,
    dryRun: false,
    data: { id: String(result.data.id_code ?? result.data.id ?? "") },
  };
}
