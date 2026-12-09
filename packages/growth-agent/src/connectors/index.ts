export { AUTO_FEEDBACK_LABEL, commentOnGithubIssue, createGithubIssue, pollGithubDiscussions, pollGithubIssues } from "./github.js";
export type { CreateIssueInput, GithubDiscussion, GithubIssue } from "./github.js";

export { pollDevtoComments, postDevtoComment, publishDevtoArticle } from "./devto.js";
export type {
  DevtoArticleInput,
  DevtoComment,
  PollDevtoOptions,
  PublishedArticle,
} from "./devto.js";

export {
  pollRedditComments,
  replyToRedditThing,
  submitRedditPost,
} from "./reddit.js";
export type {
  PollCommentsOptions,
  RedditComment,
  RedditOptions,
  RedditSubmission,
  SubmittedPost,
} from "./reddit.js";

export { pollMentions, postThread, postTweet } from "./x.js";
export type { PollMentionsOptions, PostedTweet, TweetOptions, XMention } from "./x.js";
