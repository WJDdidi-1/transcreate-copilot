import { fromHttp, missingCredentials, requestJson } from "../http.js";
import type { ConnectorResult, FetchLike, GithubConfig } from "../types.js";

const GITHUB_API = "https://api.github.com";
const GITHUB_GRAPHQL = "https://api.github.com/graphql";
export const AUTO_FEEDBACK_LABEL = "[Auto-Feedback]";

export interface GithubOptions {
  dryRun?: boolean;
  fetchImpl?: FetchLike;
}

function headers(config: GithubConfig): Record<string, string> {
  return {
    Authorization: `Bearer ${config.token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "transcreate-copilot-growth-agent",
  };
}

function hasCredentials(config: GithubConfig): boolean {
  return Boolean(config.token && config.repo.includes("/"));
}

export interface GithubIssue {
  number: number;
  title: string;
  body: string;
  author: string;
  url: string;
  createdAt?: string;
  labels: string[];
}

interface IssueResponse {
  number?: number;
  title?: string;
  body?: string | null;
  html_url?: string;
  created_at?: string;
  user?: { login?: string };
  labels?: Array<{ name?: string } | string>;
  pull_request?: unknown;
}

export interface PollIssuesOptions extends GithubOptions {
  labels?: string[];
  limit?: number;
}

/** Poll open issues (pull requests are filtered out). */
export async function pollGithubIssues(
  config: GithubConfig,
  options: PollIssuesOptions = {},
): Promise<ConnectorResult<GithubIssue[]>> {
  if (!hasCredentials(config)) {
    return missingCredentials("GitHub");
  }
  if (options.dryRun) {
    return { ok: true, dryRun: true, data: [] };
  }
  const params = new URLSearchParams({
    state: "open",
    sort: "updated",
    direction: "desc",
    per_page: String(Math.min(Math.max(options.limit ?? 20, 1), 100)),
  });
  if (options.labels && options.labels.length > 0) {
    params.set("labels", options.labels.join(","));
  }
  const outcome = await requestJson<IssueResponse[]>(
    options.fetchImpl ?? fetch,
    `${GITHUB_API}/repos/${config.repo}/issues?${params.toString()}`,
    { method: "GET", headers: headers(config) },
  );
  const result = fromHttp(outcome, false);
  if (!result.ok) {
    return result;
  }
  const issues = (Array.isArray(result.data) ? result.data : [])
    .filter((issue) => issue.pull_request === undefined)
    .map((issue) => ({
      number: issue.number ?? 0,
      title: issue.title ?? "",
      body: issue.body ?? "",
      author: issue.user?.login ?? "unknown",
      url: issue.html_url ?? "",
      createdAt: issue.created_at,
      labels: (issue.labels ?? []).map((label) => (typeof label === "string" ? label : label.name ?? "")),
    }));
  return { ok: true, dryRun: false, data: issues };
}

export interface GithubDiscussion {
  number: number;
  title: string;
  body: string;
  author: string;
  url: string;
  createdAt?: string;
}

interface DiscussionGraphqlResponse {
  data?: {
    repository?: {
      discussions?: {
        nodes?: Array<{
          number?: number;
          title?: string;
          body?: string;
          url?: string;
          createdAt?: string;
          author?: { login?: string } | null;
        }>;
      };
    };
  };
  errors?: Array<{ message?: string }>;
}

const DISCUSSIONS_QUERY = `query($owner: String!, $name: String!, $first: Int!) {
  repository(owner: $owner, name: $name) {
    discussions(first: $first, orderBy: { field: UPDATED_AT, direction: DESC }) {
      nodes { number title body url createdAt author { login } }
    }
  }
}`;

/** Poll GitHub Discussions through the GraphQL API. */
export async function pollGithubDiscussions(
  config: GithubConfig,
  options: GithubOptions & { limit?: number } = {},
): Promise<ConnectorResult<GithubDiscussion[]>> {
  if (!hasCredentials(config)) {
    return missingCredentials("GitHub");
  }
  const [owner, name] = config.repo.split("/");
  if (!owner || !name) {
    return {
      ok: false,
      dryRun: options.dryRun ?? false,
      error: { code: "INVALID_INPUT", message: "GITHUB_REPO must be owner/repo." },
    };
  }
  if (options.dryRun) {
    return { ok: true, dryRun: true, data: [] };
  }

  const outcome = await requestJson<DiscussionGraphqlResponse>(
    options.fetchImpl ?? fetch,
    GITHUB_GRAPHQL,
    {
      method: "POST",
      headers: headers(config),
      body: JSON.stringify({
        query: DISCUSSIONS_QUERY,
        variables: { owner, name, first: Math.min(Math.max(options.limit ?? 10, 1), 50) },
      }),
    },
  );
  const result = fromHttp(outcome, false);
  if (!result.ok) {
    return result;
  }
  if (result.data.errors && result.data.errors.length > 0) {
    return {
      ok: false,
      dryRun: false,
      error: {
        code: "HTTP_ERROR",
        message: result.data.errors.map((error) => error.message).join("; ") || "GraphQL error",
      },
    };
  }
  const nodes = result.data.data?.repository?.discussions?.nodes ?? [];
  return {
    ok: true,
    dryRun: false,
    data: nodes.map((node) => ({
      number: node.number ?? 0,
      title: node.title ?? "",
      body: node.body ?? "",
      author: node.author?.login ?? "unknown",
      url: node.url ?? "",
      createdAt: node.createdAt,
    })),
  };
}

export interface CreateIssueInput {
  title: string;
  body: string;
  labels?: string[];
}

/** Create an issue. Used for `[Auto-Feedback]` reports. */
export async function createGithubIssue(
  config: GithubConfig,
  input: CreateIssueInput,
  options: GithubOptions = {},
): Promise<ConnectorResult<{ number: number; url: string }>> {
  if (!hasCredentials(config)) {
    return missingCredentials("GitHub");
  }
  if (options.dryRun) {
    return { ok: true, dryRun: true, data: { number: 0, url: "https://github.com/dry-run" } };
  }
  const outcome = await requestJson<IssueResponse>(
    options.fetchImpl ?? fetch,
    `${GITHUB_API}/repos/${config.repo}/issues`,
    {
      method: "POST",
      headers: headers(config),
      body: JSON.stringify({
        title: input.title,
        body: input.body,
        labels: input.labels ?? [AUTO_FEEDBACK_LABEL],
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
    data: { number: result.data.number ?? 0, url: result.data.html_url ?? "" },
  };
}

/** Comment on an issue or pull request. */
export async function commentOnGithubIssue(
  config: GithubConfig,
  issueNumber: number,
  body: string,
  options: GithubOptions = {},
): Promise<ConnectorResult<{ id: number; url: string }>> {
  if (!hasCredentials(config)) {
    return missingCredentials("GitHub");
  }
  if (options.dryRun) {
    return { ok: true, dryRun: true, data: { id: 0, url: "https://github.com/dry-run" } };
  }
  const outcome = await requestJson<{ id?: number; html_url?: string }>(
    options.fetchImpl ?? fetch,
    `${GITHUB_API}/repos/${config.repo}/issues/${issueNumber}/comments`,
    {
      method: "POST",
      headers: headers(config),
      body: JSON.stringify({ body }),
    },
  );
  const result = fromHttp(outcome, false);
  if (!result.ok) {
    return result;
  }
  return {
    ok: true,
    dryRun: false,
    data: { id: result.data.id ?? 0, url: result.data.html_url ?? "" },
  };
}
