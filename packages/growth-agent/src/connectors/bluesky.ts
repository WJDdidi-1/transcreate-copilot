import { fromHttp, missingCredentials, requestJson } from "../http.js";
import type { BlueskyConfig, ConnectorResult, FetchLike } from "../types.js";

/**
 * Bluesky / AT Protocol connector using fetch only.
 *
 * Flow:
 * 1. `com.atproto.server.createSession` with handle + app password → accessJwt + did.
 * 2. `com.atproto.repo.createRecord` into `app.bsky.feed.post` for posts, threads,
 *    and replies.
 * 3. `app.bsky.notification.listNotifications` for mentions and replies.
 * 4. `app.bsky.notification.updateSeen` to advance `seenAt`.
 *
 * App passwords are revoked independently from the account password and should
 * never be the login password: https://bsky.app/settings/app-passwords
 */

const DEFAULT_SERVICE = "https://bsky.social";
const POST_COLLECTION = "app.bsky.feed.post";
/** `app.bsky.feed.post` allows 300 graphemes; count code points as a conservative guard. */
export const BLUESKY_MAX_POST_CHARS = 300;

export interface BlueskyOptions {
  /** Safe default: true. Reads are explicit and never require it. */
  dryRun?: boolean;
  fetchImpl?: FetchLike;
  now?: Date;
}

export interface BlueskyRef {
  uri: string;
  cid: string;
}

export interface BlueskyPost {
  uri: string;
  cid: string;
  url: string;
  text: string;
  createdAt: string;
}

export interface BlueskyNotification {
  uri: string;
  cid: string;
  authorHandle: string;
  authorDid: string;
  text: string;
  /** `mention`, `reply`, or another AT Protocol reason. */
  reason: string;
  createdAt: string;
  indexedAt?: string;
  isRead: boolean;
  /** Web URL for the notification's post. */
  url: string;
  /** Reply refs carried by the notified post, when it is itself a reply. */
  reply?: { root: BlueskyRef; parent: BlueskyRef };
  /** Subject the notification is about (for example the liked or replied-to post). */
  reasonSubject?: string;
}

interface Session {
  accessJwt: string;
  refreshJwt?: string;
  did: string;
  handle: string;
}

interface SessionResponse {
  accessJwt?: string;
  refreshJwt?: string;
  did?: string;
  handle?: string;
}

interface CreateRecordResponse {
  uri?: string;
  cid?: string;
}

interface NotificationRecord {
  text?: string;
  createdAt?: string;
  reply?: { root?: Partial<BlueskyRef>; parent?: Partial<BlueskyRef> };
}

interface NotificationResponse {
  cursor?: string;
  seenAt?: string;
  notifications?: Array<{
    uri?: string;
    cid?: string;
    author?: { handle?: string; did?: string };
    reason?: string;
    reasonSubject?: string;
    record?: NotificationRecord;
    isRead?: boolean;
    indexedAt?: string;
  }>;
}

/** Per-instance session cache keyed by service + handle; never persisted. */
const sessionCache = new Map<string, Session>();

/** Tests only: drop cached JWTs so a mock server starts from scratch. */
export function clearBlueskySessions(): void {
  sessionCache.clear();
}

function serviceUrl(config: BlueskyConfig): string {
  const raw = config.service?.trim() || DEFAULT_SERVICE;
  return raw.replace(/\/+$/, "");
}

function sessionKey(config: BlueskyConfig): string {
  return `${serviceUrl(config)}|${config.handle.trim().toLowerCase()}`;
}

function hasCredentials(config: BlueskyConfig): boolean {
  return Boolean(config.handle.trim() && config.appPassword.trim());
}

function invalidInput(message: string, dryRun: boolean): ConnectorResult<never> {
  return { ok: false, dryRun, error: { code: "INVALID_INPUT", message } };
}

/** Conservative character count: code points, not bytes or UTF-16 units. */
export function blueskyTextLength(text: string): number {
  return [...text].length;
}

function validateText(text: string, dryRun: boolean): ConnectorResult<never> | null {
  if (text.trim().length === 0) {
    return invalidInput("Bluesky post text is empty.", dryRun);
  }
  const length = blueskyTextLength(text);
  if (length > BLUESKY_MAX_POST_CHARS) {
    return invalidInput(
      `Bluesky post is ${length} characters; the limit is ${BLUESKY_MAX_POST_CHARS}.`,
      dryRun,
    );
  }
  return null;
}

function normalizeRef(ref: Partial<BlueskyRef> | undefined): BlueskyRef | null {
  if (!ref?.uri || !ref.cid) {
    return null;
  }
  return { uri: ref.uri, cid: ref.cid };
}

/** Create (or reuse) a session. Returns a typed error instead of throwing. */
async function createSession(
  config: BlueskyConfig,
  fetchImpl: FetchLike,
  force: boolean,
): Promise<ConnectorResult<Session>> {
  if (!hasCredentials(config)) {
    return missingCredentials("Bluesky");
  }
  const key = sessionKey(config);
  const cached = sessionCache.get(key);
  if (cached && !force) {
    return { ok: true, dryRun: false, data: cached };
  }

  const outcome = await requestJson<SessionResponse>(
    fetchImpl,
    `${serviceUrl(config)}/xrpc/com.atproto.server.createSession`,
    {
      method: "POST",
      body: JSON.stringify({
        identifier: config.handle.trim(),
        password: config.appPassword,
      }),
    },
  );
  const result = fromHttp(outcome, false);
  if (!result.ok) {
    return result;
  }
  if (!result.data.accessJwt || !result.data.did) {
    return {
      ok: false,
      dryRun: false,
      error: {
        code: "HTTP_ERROR",
        message: "Bluesky createSession returned no accessJwt or did.",
      },
    };
  }
  const session: Session = {
    accessJwt: result.data.accessJwt,
    refreshJwt: result.data.refreshJwt,
    did: result.data.did,
    handle: result.data.handle ?? config.handle.trim(),
  };
  sessionCache.set(key, session);
  return { ok: true, dryRun: false, data: session };
}

/**
 * Authenticated XRPC call with one session refresh on 401. The cached JWT is
 * dropped, a new session is created, and the call is retried exactly once.
 */
async function authedRequest<T>(
  config: BlueskyConfig,
  path: string,
  init: RequestInit,
  options: BlueskyOptions,
): Promise<ConnectorResult<T>> {
  const fetchImpl = options.fetchImpl ?? fetch;
  let session = await createSession(config, fetchImpl, false);
  if (!session.ok) {
    return session;
  }

  const call = (jwt: string) =>
    requestJson<T>(fetchImpl, `${serviceUrl(config)}/xrpc/${path}`, {
      ...init,
      headers: {
        ...(init.headers as Record<string, string> | undefined),
        Authorization: `Bearer ${jwt}`,
      },
    });

  let outcome = await call(session.data.accessJwt);
  if (outcome.status === 401) {
    sessionCache.delete(sessionKey(config));
    session = await createSession(config, fetchImpl, true);
    if (!session.ok) {
      return session;
    }
    outcome = await call(session.data.accessJwt);
  }
  const result = fromHttp(outcome, options.dryRun ?? false);
  if (!result.ok) {
    return result;
  }
  return { ok: true, dryRun: false, data: result.data };
}

function postUrl(handle: string, uri: string): string {
  const rkey = uri.split("/").pop() ?? "";
  return `https://bsky.app/profile/${handle}/post/${rkey}`;
}

interface CreatePostOptions extends BlueskyOptions {
  /** Strong refs for a reply. Omit for a new top-level post. */
  reply?: { root: BlueskyRef; parent: BlueskyRef };
  /** BCP-47 language tags, up to three. */
  langs?: string[];
}

async function createPost(
  config: BlueskyConfig,
  initialSession: Session,
  text: string,
  options: CreatePostOptions,
): Promise<ConnectorResult<BlueskyPost>> {
  const fetchImpl = options.fetchImpl ?? fetch;
  let session = initialSession;
  const createdAt = (options.now ?? new Date()).toISOString();
  const record: Record<string, unknown> = {
    $type: POST_COLLECTION,
    text,
    createdAt,
  };
  if (options.reply) {
    record.reply = options.reply;
  }
  if (options.langs && options.langs.length > 0) {
    record.langs = options.langs.slice(0, 3);
  }

  const call = (jwt: string, did: string) =>
    requestJson<CreateRecordResponse>(
      fetchImpl,
      `${serviceUrl(config)}/xrpc/com.atproto.repo.createRecord`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${jwt}` },
        body: JSON.stringify({
          repo: did,
          collection: POST_COLLECTION,
          record,
        }),
      },
    );

  let outcome = await call(session.accessJwt, session.did);
  if (outcome.status === 401) {
    sessionCache.delete(sessionKey(config));
    const refreshed = await createSession(config, fetchImpl, true);
    if (!refreshed.ok) {
      return refreshed;
    }
    session = refreshed.data;
    outcome = await call(session.accessJwt, session.did);
  }
  const result = fromHttp(outcome, false);
  if (!result.ok) {
    return result;
  }
  if (!result.data.uri || !result.data.cid) {
    return {
      ok: false,
      dryRun: false,
      error: {
        code: "HTTP_ERROR",
        message: "Bluesky createRecord returned no uri or cid.",
      },
    };
  }
  return {
    ok: true,
    dryRun: false,
    data: {
      uri: result.data.uri,
      cid: result.data.cid,
      url: postUrl(session.handle, result.data.uri),
      text,
      createdAt,
    },
  };
}

/** Publish one post. Dry run is the default and never touches the network. */
export async function postBluesky(
  config: BlueskyConfig,
  text: string,
  options: BlueskyOptions = {},
): Promise<ConnectorResult<BlueskyPost>> {
  const dryRun = options.dryRun ?? true;
  if (!hasCredentials(config)) {
    return missingCredentials("Bluesky");
  }
  const invalid = validateText(text, dryRun);
  if (invalid) {
    return invalid;
  }
  const createdAt = (options.now ?? new Date()).toISOString();
  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      data: {
        uri: "at://dry-run/app.bsky.feed.post/0",
        cid: "dry-run-cid-0",
        url: "https://bsky.app/dry-run",
        text,
        createdAt,
      },
    };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const session = await createSession(config, fetchImpl, false);
  if (!session.ok) {
    return session;
  }
  return createPost(config, session.data, text, { ...options, dryRun: false });
}

/**
 * Publish a thread in order. Each reply carries `reply: { root, parent }`:
 * `root` is the first post, `parent` is the immediately previous post.
 */
export async function postBlueskyThread(
  config: BlueskyConfig,
  posts: readonly string[],
  options: BlueskyOptions = {},
): Promise<ConnectorResult<BlueskyPost[]>> {
  const dryRun = options.dryRun ?? true;
  if (!hasCredentials(config)) {
    return missingCredentials("Bluesky");
  }
  if (posts.length === 0) {
    return invalidInput("Bluesky thread needs at least one post.", dryRun);
  }
  for (const post of posts) {
    const invalid = validateText(post, dryRun);
    if (invalid) {
      return invalid;
    }
  }

  const createdAt = (options.now ?? new Date()).toISOString();

  if (dryRun) {
    const published = posts.map((text, index) => ({
      uri: `at://dry-run/app.bsky.feed.post/${index}`,
      cid: `dry-run-cid-${index}`,
      url: `https://bsky.app/dry-run/${index}`,
      text,
      createdAt,
    }));
    return { ok: true, dryRun: true, data: published };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const session = await createSession(config, fetchImpl, false);
  if (!session.ok) {
    return session;
  }

  const published: BlueskyPost[] = [];
  let root: BlueskyRef | null = null;
  let parent: BlueskyRef | null = null;

  for (const text of posts) {
    const posted = await createPost(config, session.data, text, {
      ...options,
      dryRun: false,
      ...(root && parent ? { reply: { root, parent } } : {}),
    });
    if (!posted.ok) {
      return posted;
    }
    published.push(posted.data);
    const ref: BlueskyRef = { uri: posted.data.uri, cid: posted.data.cid };
    root ??= ref;
    parent = ref;
  }

  return { ok: true, dryRun: false, data: published };
}

/**
 * Reply to a post. `root` defaults to the target, which is right for a mention;
 * pass the thread root when answering a nested reply.
 */
export async function replyToBlueskyPost(
  config: BlueskyConfig,
  target: BlueskyRef,
  text: string,
  options: BlueskyOptions & { root?: BlueskyRef } = {},
): Promise<ConnectorResult<BlueskyPost>> {
  const dryRun = options.dryRun ?? true;
  if (!hasCredentials(config)) {
    return missingCredentials("Bluesky");
  }
  if (!target.uri || !target.cid) {
    return invalidInput("Bluesky reply needs the target uri and cid.", dryRun);
  }
  const invalid = validateText(text, dryRun);
  if (invalid) {
    return invalid;
  }

  const reply = { root: options.root ?? target, parent: target };
  const createdAt = (options.now ?? new Date()).toISOString();
  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      data: {
        uri: "at://dry-run/app.bsky.feed.post/reply",
        cid: "dry-run-cid-reply",
        url: "https://bsky.app/dry-run",
        text,
        createdAt,
      },
    };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const session = await createSession(config, fetchImpl, false);
  if (!session.ok) {
    return session;
  }
  return createPost(config, session.data, text, { ...options, dryRun: false, reply });
}

/** Reply to a notification's post, reusing its thread root when present. */
export async function replyToBlueskyNotification(
  config: BlueskyConfig,
  notification: BlueskyNotification,
  text: string,
  options: BlueskyOptions = {},
): Promise<ConnectorResult<BlueskyPost>> {
  const target = { uri: notification.uri, cid: notification.cid };
  return replyToBlueskyPost(config, target, text, {
    ...options,
    root: notification.reply?.root,
  });
}

export interface ListNotificationsOptions extends BlueskyOptions {
  limit?: number;
  cursor?: string;
  /** Defaults to ["mention", "reply"]. */
  reasons?: readonly string[];
  /**
   * Client-side seen filter. The server `seenAt` query parameter is deprecated
   * and errors when sent, so the connector reads the response `seenAt` and
   * filters locally instead.
   */
  seenAt?: string;
}

export interface NotificationPage {
  items: BlueskyNotification[];
  cursor?: string;
  seenAt?: string;
}

/** List mention/reply notifications. Requires credentials. */
export async function listBlueskyNotifications(
  config: BlueskyConfig,
  options: ListNotificationsOptions = {},
): Promise<ConnectorResult<NotificationPage>> {
  if (!hasCredentials(config)) {
    return missingCredentials("Bluesky");
  }
  const reasons = options.reasons ?? ["mention", "reply"];
  const params = new URLSearchParams();
  params.set("limit", String(Math.min(Math.max(options.limit ?? 30, 1), 100)));
  for (const reason of reasons) {
    params.append("reasons", reason);
  }
  if (options.cursor) {
    params.set("cursor", options.cursor);
  }

  const result = await authedRequest<NotificationResponse>(
    config,
    `app.bsky.notification.listNotifications?${params.toString()}`,
    { method: "GET" },
    { ...options, dryRun: false },
  );
  if (!result.ok) {
    return result;
  }

  const since = options.seenAt ? Date.parse(options.seenAt) : Number.NaN;
  const items: BlueskyNotification[] = [];
  for (const raw of result.data.notifications ?? []) {
    const reason = raw.reason ?? "";
    if (!reasons.includes(reason)) {
      continue;
    }
    if (Number.isFinite(since) && raw.indexedAt && Date.parse(raw.indexedAt) <= since) {
      continue;
    }
    const uri = raw.uri ?? "";
    const record = raw.record ?? {};
    const replyRoot = normalizeRef(record.reply?.root);
    const replyParent = normalizeRef(record.reply?.parent);
    items.push({
      uri,
      cid: raw.cid ?? "",
      authorHandle: raw.author?.handle ?? "",
      authorDid: raw.author?.did ?? "",
      text: record.text ?? "",
      reason,
      createdAt: record.createdAt ?? raw.indexedAt ?? "",
      indexedAt: raw.indexedAt,
      isRead: raw.isRead ?? false,
      url: postUrl(raw.author?.handle ?? "unknown", uri),
      ...(replyRoot && replyParent ? { reply: { root: replyRoot, parent: replyParent } } : {}),
      reasonSubject: raw.reasonSubject,
    });
  }
  return {
    ok: true,
    dryRun: false,
    data: { items, cursor: result.data.cursor, seenAt: result.data.seenAt },
  };
}

/** Mark notifications seen at `seenAt` (defaults to now). */
export async function markBlueskyNotificationsSeen(
  config: BlueskyConfig,
  seenAt: string = new Date().toISOString(),
  options: BlueskyOptions = {},
): Promise<ConnectorResult<{ seenAt: string }>> {
  if (!hasCredentials(config)) {
    return missingCredentials("Bluesky");
  }
  const timestamp = Date.parse(seenAt);
  if (!Number.isFinite(timestamp)) {
    return invalidInput(`seenAt must be an ISO timestamp, got "${seenAt}".`, options.dryRun ?? true);
  }
  if (options.dryRun ?? true) {
    return { ok: true, dryRun: true, data: { seenAt } };
  }
  const result = await authedRequest<{ seenAt?: string }>(
    config,
    "app.bsky.notification.updateSeen",
    { method: "POST", body: JSON.stringify({ seenAt }) },
    { ...options, dryRun: false },
  );
  if (!result.ok) {
    return result;
  }
  return { ok: true, dryRun: false, data: { seenAt: result.data.seenAt ?? seenAt } };
}
