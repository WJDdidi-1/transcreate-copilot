import { describe, expect, it } from "vitest";
import {
  createGithubIssue,
  fetchDevtoComments,
  pollMentions,
  postDevtoComment,
  postThread,
  postTweet,
  publishDevtoArticle,
  submitRedditPost,
  updateDevtoArticle,
} from "../src";
import type { FetchLike } from "../src";

interface MockResponse {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
}

function mockFetch(responses: MockResponse[]): {
  fetchImpl: FetchLike;
  calls: Array<{ url: string; init: RequestInit }>;
} {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  let index = 0;
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    calls.push({ url, init: init ?? {} });
    const response = responses[Math.min(index, responses.length - 1)] ?? {};
    index += 1;
    return new Response(JSON.stringify(response.body ?? {}), {
      status: response.status ?? 200,
      headers: { "Content-Type": "application/json", ...(response.headers ?? {}) },
    });
  }) as FetchLike;
  return { fetchImpl, calls };
}

const xConfig = {
  apiKey: "key",
  apiSecret: "secret",
  accessToken: "token",
  accessTokenSecret: "token-secret",
};

describe("X connector", () => {
  it("shapes a tweet with OAuth 1.0a and JSON body", async () => {
    const { fetchImpl, calls } = mockFetch([{ body: { data: { id: "1", text: "hello" } } }]);
    const result = await postTweet(xConfig, "hello", { fetchImpl });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toEqual({ id: "1", text: "hello" });
    }
    expect(calls[0]?.url).toBe("https://api.x.com/2/tweets");
    expect(calls[0]?.init.method).toBe("POST");
    const headers = new Headers(calls[0]?.init.headers);
    expect(headers.get("Authorization")?.startsWith("OAuth ")).toBe(true);
    expect(headers.get("Authorization")).toContain("oauth_signature=");
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ text: "hello" });
  });

  it("does not call fetch in DRY_RUN", async () => {
    const { fetchImpl, calls } = mockFetch([]);
    const result = await postTweet(xConfig, "hello", { dryRun: true, fetchImpl });
    expect(result.ok).toBe(true);
    expect(result.dryRun).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it("chains a thread as replies to the previous tweet", async () => {
    const { fetchImpl, calls } = mockFetch([
      { body: { data: { id: "1", text: "one" } } },
      { body: { data: { id: "2", text: "two" } } },
    ]);
    const result = await postThread(xConfig, ["one", "two"], { fetchImpl });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.map((tweet) => tweet.id)).toEqual(["1", "2"]);
    }
    expect(JSON.parse(String(calls[1]?.init.body))).toEqual({
      text: "two",
      reply: { in_reply_to_tweet_id: "1" },
    });
  });

  it("returns a readable error for missing credentials", async () => {
    const result = await postTweet(
      { apiKey: "", apiSecret: "", accessToken: "", accessTokenSecret: "" },
      "hello",
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("MISSING_CREDENTIALS");
    }
  });

  it("shapes mention polling with fields and since_id", async () => {
    const { fetchImpl, calls } = mockFetch([
      {
        body: {
          data: [{ id: "9", text: "nice", author_id: "42", created_at: "2026-12-09T00:00:00Z" }],
        },
      },
    ]);
    const result = await pollMentions(
      { ...xConfig, userId: "42", bearerToken: "bearer" },
      { sinceId: "8", fetchImpl },
    );
    expect(result.ok).toBe(true);
    const url = calls[0]?.url ?? "";
    expect(url).toContain("https://api.x.com/2/users/42/mentions?");
    expect(url).toContain("since_id=8");
    expect(url).toContain("tweet.fields=created_at%2Cauthor_id");
    expect(new Headers(calls[0]?.init.headers).get("Authorization")).toBe("Bearer bearer");
  });
});

describe("Reddit connector", () => {
  it("exchanges the password grant then submits a self post", async () => {
    const { fetchImpl, calls } = mockFetch([
      { body: { access_token: "reddit-token", token_type: "bearer" } },
      { body: { json: { errors: [], data: { id: "abc", url: "https://reddit.com/r/test/abc" } } } },
    ]);
    const config = {
      clientId: "id",
      clientSecret: "secret",
      username: "user",
      password: "pass",
      userAgent: "test-agent",
      subreddit: "SideProject",
    };
    const result = await submitRedditPost(
      config,
      { subreddit: "SideProject", title: "A title", kind: "self", text: "Body" },
      { fetchImpl },
    );
    expect(result.ok).toBe(true);
    expect(calls).toHaveLength(2);
    expect(calls[0]?.url).toBe("https://www.reddit.com/api/v1/access_token");
    expect(new Headers(calls[0]?.init.headers).get("Authorization")).toMatch(/^Basic /);

    const submit = calls[1];
    expect(submit?.url).toBe("https://oauth.reddit.com/api/submit");
    expect(new Headers(submit?.init.headers).get("Authorization")).toBe("Bearer reddit-token");
    const body = new URLSearchParams(String(submit?.init.body));
    expect(body.get("sr")).toBe("SideProject");
    expect(body.get("title")).toBe("A title");
    expect(body.get("kind")).toBe("self");
    expect(body.get("text")).toBe("Body");
  });

  it("skips the token exchange in DRY_RUN", async () => {
    const { fetchImpl, calls } = mockFetch([]);
    const result = await submitRedditPost(
      {
        clientId: "id",
        clientSecret: "secret",
        username: "user",
        password: "pass",
        userAgent: "ua",
        subreddit: "test",
      },
      { subreddit: "test", title: "t", kind: "self", text: "b" },
      { dryRun: true, fetchImpl },
    );
    expect(result.ok).toBe(true);
    expect(result.dryRun).toBe(true);
    expect(calls).toHaveLength(0);
  });
});

describe("Dev.to connector", () => {
  it("publishes with the api-key header and article envelope", async () => {
    const { fetchImpl, calls } = mockFetch([
      { body: { id: 11, url: "https://dev.to/x/y", title: "Title" } },
    ]);
    const result = await publishDevtoArticle(
      { apiKey: "dev-key" },
      { title: "Title", bodyMarkdown: "Body", tags: ["opensource"], published: false },
      { fetchImpl },
    );
    expect(result.ok).toBe(true);
    expect(calls[0]?.url).toBe("https://dev.to/api/articles");
    expect(new Headers(calls[0]?.init.headers).get("api-key")).toBe("dev-key");
    const body = JSON.parse(String(calls[0]?.init.body)) as {
      article: { title: string; body_markdown: string; published: boolean };
    };
    expect(body.article.title).toBe("Title");
    expect(body.article.body_markdown).toBe("Body");
    expect(body.article.published).toBe(false);
  });

  it("updates an existing article with PUT and the api-key header", async () => {
    const { fetchImpl, calls } = mockFetch([
      { body: { id: 5237347, url: "https://dev.to/u/slug", title: "New title" } },
    ]);
    const result = await updateDevtoArticle(
      { apiKey: "dev-key" },
      5237347,
      { title: "New title", bodyMarkdown: "New body", tags: ["mcp"], published: true },
      { fetchImpl },
    );
    expect(result.ok).toBe(true);
    expect(calls[0]?.url).toBe("https://dev.to/api/articles/5237347");
    expect(calls[0]?.init.method).toBe("PUT");
    expect(new Headers(calls[0]?.init.headers).get("api-key")).toBe("dev-key");
    const body = JSON.parse(String(calls[0]?.init.body)) as {
      article: { title: string; body_markdown: string; published: boolean };
    };
    expect(body.article.title).toBe("New title");
    expect(body.article.body_markdown).toBe("New body");
    expect(body.article.published).toBe(true);
  });

  it("does not call Dev.to when an update is a dry run", async () => {
    const { fetchImpl, calls } = mockFetch([]);
    const result = await updateDevtoArticle(
      { apiKey: "k" },
      "5237347",
      { title: "T", bodyMarkdown: "B" },
      { dryRun: true, fetchImpl },
    );
    expect(result.ok).toBe(true);
    expect(result.dryRun).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it("rejects a Dev.to update without an api key or a numeric id", async () => {
    const missing = await updateDevtoArticle({ apiKey: "" }, "5237347", {
      title: "T",
      bodyMarkdown: "B",
    });
    expect(missing.ok).toBe(false);
    const invalid = await updateDevtoArticle({ apiKey: "k" }, "not-a-number", {
      title: "T",
      bodyMarkdown: "B",
    });
    expect(invalid.ok).toBe(false);
  });

  it("fetches a threaded comment list and flattens replies with parents", async () => {
    const { fetchImpl, calls } = mockFetch([
      {
        body: [
          {
            id_code: "c1",
            body_html: "<p>Top &amp; level</p>",
            created_at: "2026-12-10T00:00:00Z",
            user: { username: "alice" },
            children: [
              {
                id_code: "c2",
                body_html: "<p>Nested</p>",
                user: { username: "bob" },
                children: [],
              },
            ],
          },
        ],
      },
    ]);
    const result = await fetchDevtoComments({ apiKey: "k" }, { articleId: "42", fetchImpl });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toHaveLength(2);
      expect(result.data[0]).toMatchObject({
        id: "c1",
        author: "alice",
        body: "Top & level",
        depth: 0,
      });
      expect(result.data[1]).toMatchObject({
        id: "c2",
        author: "bob",
        body: "Nested",
        parentId: "c1",
        depth: 1,
      });
    }
    expect(calls[0]?.url).toBe("https://dev.to/api/comments?a_id=42");
  });

  it("rejects a non-numeric article id instead of calling fetch", async () => {
    const { fetchImpl, calls } = mockFetch([]);
    const result = await fetchDevtoComments({ apiKey: "k" }, { articleId: "abc", fetchImpl });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("NOT_CONFIGURED");
    }
    expect(calls).toHaveLength(0);
  });

  it("posts a reply with the commentable envelope and parent id", async () => {
    const { fetchImpl, calls } = mockFetch([{ body: { id_code: "new1" } }]);
    const result = await postDevtoComment({ apiKey: "dev-key" }, "42", "Thanks", {
      fetchImpl,
      parentId: "7",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.id).toBe("new1");
    }
    expect(calls[0]?.url).toBe("https://dev.to/api/comments");
    expect(new Headers(calls[0]?.init.headers).get("api-key")).toBe("dev-key");
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      comment: {
        body_markdown: "Thanks",
        commentable_id: 42,
        commentable_type: "Article",
        parent_id: 7,
      },
    });
  });

  it("converts a base-26 id_code into the numeric parent_id", async () => {
    const { fetchImpl, calls } = mockFetch([{ body: { id_code: "new2" } }]);
    const result = await postDevtoComment({ apiKey: "k" }, "42", "Reply", {
      fetchImpl,
      parentId: "1cc",
    });
    expect(result.ok).toBe(true);
    expect(JSON.parse(String(calls[0]?.init.body))).toMatchObject({
      comment: { parent_id: 1000 },
    });
  });

  it("validates the reply body and parent before calling fetch", async () => {
    const { fetchImpl, calls } = mockFetch([]);
    const empty = await postDevtoComment({ apiKey: "k" }, "42", "  ", { fetchImpl });
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.error.code).toBe("INVALID_INPUT");
    }
    const badParent = await postDevtoComment({ apiKey: "k" }, "42", "hi", {
      fetchImpl,
      parentId: "!!",
    });
    expect(badParent.ok).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it("requires the API key for replies but not for reads", async () => {
    const { fetchImpl } = mockFetch([]);
    const missing = await postDevtoComment({ apiKey: "" }, "42", "hi", { fetchImpl });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error.code).toBe("MISSING_CREDENTIALS");
    }
    const read = await fetchDevtoComments({ apiKey: "" }, { articleId: "42", fetchImpl });
    expect(read.ok).toBe(true);
  });

  it("skips the network in DRY_RUN", async () => {
    const { fetchImpl, calls } = mockFetch([]);
    const result = await postDevtoComment({ apiKey: "k" }, "42", "hi", {
      fetchImpl,
      dryRun: true,
    });
    expect(result.ok).toBe(true);
    expect(result.dryRun).toBe(true);
    expect(calls).toHaveLength(0);
  });
});

describe("GitHub connector", () => {
  it("creates an issue with the Auto-Feedback label", async () => {
    const { fetchImpl, calls } = mockFetch([
      { body: { number: 12, html_url: "https://github.com/o/r/issues/12" } },
    ]);
    const result = await createGithubIssue(
      { token: "gh", repo: "o/r" },
      { title: "[Auto-Feedback] bug", body: "details" },
      { fetchImpl },
    );
    expect(result.ok).toBe(true);
    expect(calls[0]?.url).toBe("https://api.github.com/repos/o/r/issues");
    expect(new Headers(calls[0]?.init.headers).get("Authorization")).toBe("Bearer gh");
    const body = JSON.parse(String(calls[0]?.init.body)) as { labels: string[] };
    expect(body.labels).toEqual(["[Auto-Feedback]"]);
  });

  it("maps HTTP failures to a typed error", async () => {
    const { fetchImpl } = mockFetch([{ status: 422, body: { message: "Validation Failed" } }]);
    const result = await createGithubIssue(
      { token: "gh", repo: "o/r" },
      { title: "x", body: "y" },
      { fetchImpl },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("HTTP_ERROR");
      expect(result.error.status).toBe(422);
      expect(result.error.message).toBe("Validation Failed");
    }
  });
});
