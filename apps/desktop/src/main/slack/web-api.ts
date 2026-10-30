import type { SlackRead } from "./sync";

const PAGE_SIZE = 100;
const MAX_PAGES = 50;
const UNREAD = /^0+\.0+$/;
const AUTH_ERRORS = new Set([
  "not_authed",
  "invalid_auth",
  "token_revoked",
  "token_expired",
  "account_inactive",
]);

export class SlackAuthExpired extends Error {}

export interface SlackResponse {
  readonly json: unknown;
  readonly ok: boolean;
  readonly status: number;
}

export type SlackPost = (
  method: string,
  body: URLSearchParams
) => Promise<SlackResponse>;

type Json = Record<string, unknown>;
const asRecord = (value: unknown): Json =>
  typeof value === "object" && value !== null ? (value as Json) : {};

const call = async (
  post: SlackPost,
  token: string,
  method: string,
  params: Record<string, string>
): Promise<Json> => {
  const body = new URLSearchParams({ ...params, token });
  const response = await post(method, body);
  if (!response.ok) {
    throw new SlackAuthExpired(`http_${response.status}`);
  }
  const json = asRecord(response.json);
  if (json.ok === false) {
    const error = String(json.error ?? "unknown");
    if (AUTH_ERRORS.has(error)) {
      throw new SlackAuthExpired(error);
    }
  }
  return json;
};

interface Thread {
  conversationId: string;
  lastReadId: string | null;
  rootId: string;
}

const toThread = (entry: unknown): Thread => {
  const sub = asRecord(entry);
  const lastRead = typeof sub.last_read === "string" ? sub.last_read : "";
  return {
    conversationId: String(sub.channel_id),
    rootId: String(sub.timestamp),
    lastReadId: lastRead && !UNREAD.test(lastRead) ? lastRead : null,
  };
};

const page = (post: SlackPost, token: string, cursor: string) =>
  call(post, token, "subscriptions.thread.getTimestamps", {
    mode: "all_subscriptions",
    limit: String(PAGE_SIZE),
    priority_mode: "all",
    fetch_threads_state: "false",
    ...(cursor ? { cursor } : {}),
  });

// Reads followed threads directly from the main process. Throws
// SlackAuthExpired when the token is stale so the caller can refresh it.
export const readFollowedThreads = async (
  post: SlackPost,
  token: string
): Promise<SlackRead> => {
  const auth = await call(post, token, "auth.test", {});
  if (auth.ok !== true) {
    return { ok: false, error: String(auth.error ?? "auth") };
  }
  const threads: Thread[] = [];
  let cursor = "";
  for (let i = 0; i < MAX_PAGES; i++) {
    const result = await page(post, token, cursor);
    if (result.ok !== true) {
      return { ok: false, error: String(result.error ?? "threads") };
    }
    const subs = Array.isArray(result.subscriptions)
      ? result.subscriptions
      : [];
    threads.push(...subs.map(toThread));
    cursor = String(asRecord(result.response_metadata).next_cursor ?? "");
    if (!cursor) {
      return {
        ok: true,
        memberId: String(auth.user_id),
        teamId: String(auth.team_id),
        threads,
      };
    }
  }
  return { ok: false, error: "too_many_threads" };
};
