import {
  pollDevtoComments,
  pollGithubDiscussions,
  pollGithubIssues,
  pollMentions,
  pollRedditComments,
} from "../connectors/index.js";
import type {
  ConnectorError,
  FeedbackItem,
  FetchLike,
  GrowthConfig,
} from "../types.js";

export interface PollOptions {
  config: GrowthConfig;
  /** Reads are safe; DRY_RUN only gates writes. */
  fetchImpl?: FetchLike;
  platforms?: readonly ("x" | "reddit" | "devto" | "github")[];
}

export interface PollResult {
  items: FeedbackItem[];
  errors: ConnectorError[];
}

/**
 * Poll every configured platform. Missing credentials become readable errors,
 * not crashes, so the owner can register platforms one at a time.
 */
export async function pollFeedback(options: PollOptions): Promise<PollResult> {
  const { config } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const platforms = options.platforms ?? ["x", "reddit", "devto", "github"];
  const items: FeedbackItem[] = [];
  const errors: ConnectorError[] = [];

  if (platforms.includes("x")) {
    const result = await pollMentions(config.x, { fetchImpl });
    if (result.ok) {
      for (const mention of result.data) {
        items.push({
          platform: "x",
          id: mention.id,
          author: mention.authorId || "unknown",
          text: mention.text,
          url: mention.url,
          createdAt: mention.createdAt,
        });
      }
    } else {
      errors.push(result.error);
    }
  }

  if (platforms.includes("reddit")) {
    const result = await pollRedditComments(config.reddit, { fetchImpl });
    if (result.ok) {
      for (const comment of result.data) {
        items.push({
          platform: "reddit",
          id: comment.id,
          author: comment.author,
          text: comment.body,
          url: comment.url,
          createdAt: comment.createdAt,
          context: { subreddit: config.reddit.subreddit, parentId: comment.parentId ?? "" },
        });
      }
    } else {
      errors.push(result.error);
    }
  }

  if (platforms.includes("devto")) {
    const result = await pollDevtoComments(config.devto, { fetchImpl });
    if (result.ok) {
      for (const comment of result.data) {
        items.push({
          platform: "devto",
          id: comment.id,
          author: comment.author,
          text: comment.body,
          url: comment.url,
          createdAt: comment.createdAt,
          context: { articleId: config.devto.articleId ?? "" },
        });
      }
    } else {
      errors.push(result.error);
    }
  }

  if (platforms.includes("github")) {
    const issues = await pollGithubIssues(config.github, { fetchImpl });
    if (issues.ok) {
      for (const issue of issues.data) {
        items.push({
          platform: "github",
          id: String(issue.number),
          author: issue.author,
          text: `${issue.title}\n\n${issue.body}`.trim(),
          url: issue.url,
          createdAt: issue.createdAt,
          context: { issueNumber: String(issue.number) },
        });
      }
    } else {
      errors.push(issues.error);
    }

    const discussions = await pollGithubDiscussions(config.github, { fetchImpl });
    if (discussions.ok) {
      for (const discussion of discussions.data) {
        items.push({
          platform: "github",
          id: String(discussion.number),
          author: discussion.author,
          text: `${discussion.title}\n\n${discussion.body}`.trim(),
          url: discussion.url,
          createdAt: discussion.createdAt,
          context: { discussionNumber: String(discussion.number) },
        });
      }
    } else {
      errors.push(discussions.error);
    }
  }

  return { items, errors };
}
