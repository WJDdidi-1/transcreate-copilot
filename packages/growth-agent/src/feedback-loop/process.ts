import {
  AUTO_FEEDBACK_LABEL,
  commentOnGithubIssue,
  createGithubIssue,
  postDevtoComment,
  postThread,
  postTweet,
  replyToBlueskyPost,
  replyToRedditThing,
} from "../connectors/index.js";
import type {
  Classification,
  ConnectorError,
  ConnectorResult,
  DraftedReply,
  FeedbackItem,
  FeedbackIntent,
  FetchLike,
  GrowthConfig,
} from "../types.js";
import { classifyWithEscalation } from "./classify.js";
import { draftReply, isActionable } from "./replies.js";
import {
  appendRegressionCase,
  buildFeedbackIssue,
  DEFAULT_INBOX_DIR,
  DEFAULT_REGRESSION_FIXTURE,
  writeFixTask,
} from "./writers.js";

export interface ProcessedFeedback extends DraftedReply {
  fixTaskPath?: string;
  issueUrl?: string;
  regressionAdded?: boolean;
}

export interface ProcessFeedbackOptions {
  config: GrowthConfig;
  /** Defaults to config.dryRun. */
  dryRun?: boolean;
  /** Defaults to config.autoReply. */
  autoReply?: boolean;
  fixturePath?: string;
  inboxDir?: string;
  fetchImpl?: FetchLike;
  now?: Date;
  llm?: (text: string) => Promise<FeedbackIntent | null>;
  canUseLlm?: () => boolean | Promise<boolean>;
  /** Injection points for tests. */
  send?: (item: FeedbackItem, body: string) => Promise<ConnectorResult<{ id: string | number }>>;
  openIssue?: (
    item: FeedbackItem,
    classification: Classification,
  ) => Promise<ConnectorResult<{ number: number; url: string }>>;
}

async function defaultSend(
  config: GrowthConfig,
  item: FeedbackItem,
  body: string,
  fetchImpl: FetchLike,
): Promise<ConnectorResult<{ id: string | number }>> {
  switch (item.platform) {
    case "x": {
      const result = await postTweet(config.x, body, {
        replyTo: item.id,
        fetchImpl,
      });
      return result.ok ? { ok: true, dryRun: result.dryRun, data: { id: result.data.id } } : result;
    }
    case "reddit": {
      return replyToRedditThing(config.reddit, item.id, body, { fetchImpl });
    }
    case "devto": {
      const articleId = item.context?.articleId ?? config.devto.articleId ?? "";
      return postDevtoComment(config.devto, articleId, body, {
        fetchImpl,
        parentId: item.context?.commentId,
      });
    }
    case "bluesky": {
      const parentUri = item.context?.replyParentUri ?? item.id;
      const parentCid = item.context?.replyParentCid ?? "";
      if (!parentCid) {
        return {
          ok: false,
          dryRun: false,
          error: {
            code: "INVALID_INPUT",
            message: "Bluesky reply needs the notification cid in the feedback context.",
          },
        };
      }
      const rootUri = item.context?.replyRootUri;
      const rootCid = item.context?.replyRootCid;
      const result = await replyToBlueskyPost(
        config.bluesky,
        { uri: parentUri, cid: parentCid },
        body,
        {
          fetchImpl,
          ...(rootUri && rootCid ? { root: { uri: rootUri, cid: rootCid } } : {}),
        },
      );
      return result.ok
        ? { ok: true, dryRun: result.dryRun, data: { id: result.data.uri } }
        : result;
    }
    case "github": {
      if (item.context?.discussionNumber) {
        return {
          ok: false,
          dryRun: false,
          error: {
            code: "NOT_CONFIGURED",
            message: "GitHub Discussion replies are read-only in v0.1; reply manually.",
          },
        };
      }
      const issueNumber = Number(item.context?.issueNumber ?? item.id);
      if (!Number.isFinite(issueNumber)) {
        return {
          ok: false,
          dryRun: false,
          error: {
            code: "INVALID_INPUT",
            message: `Cannot derive an issue number from ${item.id}.`,
          },
        };
      }
      return commentOnGithubIssue(config.github, issueNumber, body, { fetchImpl });
    }
  }
}

/**
 * Classify feedback, draft replies, and run the side effects:
 * - local regression fixture + `.orca/inbox` task for actionable reports (always, safe);
 * - GitHub issue (only when not DRY_RUN);
 * - reply (only when not DRY_RUN and AUTO_REPLY=true).
 */
export async function processFeedback(
  items: readonly FeedbackItem[],
  options: ProcessFeedbackOptions,
): Promise<{ processed: ProcessedFeedback[]; errors: ConnectorError[] }> {
  const config = options.config;
  const dryRun = options.dryRun ?? config.dryRun;
  const autoReply = options.autoReply ?? config.autoReply;
  const fixturePath = options.fixturePath ?? DEFAULT_REGRESSION_FIXTURE;
  const inboxDir = options.inboxDir ?? DEFAULT_INBOX_DIR;
  const now = options.now ?? new Date();
  const fetchImpl = options.fetchImpl ?? fetch;
  const send = options.send ?? ((item, body) => defaultSend(config, item, body, fetchImpl));

  const processed: ProcessedFeedback[] = [];
  const errors: ConnectorError[] = [];

  for (const item of items) {
    const classification = await classifyWithEscalation(item.text, {
      llm: options.llm,
      canUseLlm: options.canUseLlm,
    });
    const body = draftReply(item, classification);
    const entry: ProcessedFeedback = {
      item,
      classification,
      body,
      sent: false,
      dryRun,
    };

    if (isActionable(classification.intent)) {
      const appended = appendRegressionCase(item, classification, fixturePath, now);
      entry.regressionAdded = appended.added;
      entry.fixTaskPath = writeFixTask(item, classification, inboxDir, now);

      if (!dryRun) {
        const issue = options.openIssue
          ? await options.openIssue(item, classification)
          : await createGithubIssue(config.github, buildFeedbackIssue(item, classification), {
              fetchImpl,
            });
        if (issue.ok) {
          entry.issueUrl = issue.data.url;
        } else {
          errors.push(issue.error);
        }
      }
    }

    if (!dryRun && autoReply && classification.intent !== "spam" && body.length > 0) {
      const sent = await send(item, body);
      if (sent.ok) {
        entry.sent = true;
      } else {
        entry.error = sent.error.message;
        errors.push(sent.error);
      }
    }

    processed.push(entry);
  }

  return { processed, errors };
}

export { AUTO_FEEDBACK_LABEL };
