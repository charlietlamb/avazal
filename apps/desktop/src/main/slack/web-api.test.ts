import { describe, expect, test } from "bun:test";
import {
  readFollowedThreads,
  SlackAuthExpired,
  type SlackPost,
  type SlackResponse,
} from "./web-api";

const ok = (json: unknown): SlackResponse => ({ ok: true, status: 200, json });

const scripted = (
  byMethod: Record<string, SlackResponse[]>
): SlackPost & { readonly tokens: string[] } => {
  const queues = structuredClone(byMethod);
  const tokens: string[] = [];
  const post: SlackPost = (method, body) => {
    tokens.push(body.get("token") ?? "");
    const next = queues[method]?.shift();
    if (!next) {
      throw new Error(`no scripted response for ${method}`);
    }
    return Promise.resolve(next);
  };
  return Object.assign(post, { tokens });
};

describe("slack web-api", () => {
  test("reads one page and maps threads, zero last_read becomes null", async () => {
    const post = scripted({
      "auth.test": [ok({ ok: true, team_id: "T1", user_id: "U1" })],
      "subscriptions.thread.getTimestamps": [
        ok({
          ok: true,
          subscriptions: [
            { channel_id: "C1", timestamp: "1.1", last_read: "1.2" },
            {
              channel_id: "C2",
              timestamp: "2.1",
              last_read: "0000000000.000000",
            },
          ],
        }),
      ],
    });
    expect(await readFollowedThreads(post, "xoxc-abc")).toEqual({
      ok: true,
      memberId: "U1",
      teamId: "T1",
      threads: [
        { conversationId: "C1", rootId: "1.1", lastReadId: "1.2" },
        { conversationId: "C2", rootId: "2.1", lastReadId: null },
      ],
    });
    expect(post.tokens).toEqual(["xoxc-abc", "xoxc-abc"]);
  });

  test("follows pagination across cursors", async () => {
    const post = scripted({
      "auth.test": [ok({ ok: true, team_id: "T1", user_id: "U1" })],
      "subscriptions.thread.getTimestamps": [
        ok({
          ok: true,
          subscriptions: [{ channel_id: "C1", timestamp: "1.1" }],
          response_metadata: { next_cursor: "page2" },
        }),
        ok({
          ok: true,
          subscriptions: [{ channel_id: "C2", timestamp: "2.1" }],
        }),
      ],
    });
    const result = await readFollowedThreads(post, "t");
    expect(
      result.ok && result.threads.map((thread) => thread.conversationId)
    ).toEqual(["C1", "C2"]);
  });

  test("throws SlackAuthExpired on an auth error so the caller can refresh", async () => {
    const post = scripted({
      "auth.test": [ok({ ok: false, error: "token_expired" })],
    });
    await expect(readFollowedThreads(post, "stale")).rejects.toBeInstanceOf(
      SlackAuthExpired
    );
  });

  test("throws SlackAuthExpired on a non-2xx response", async () => {
    const post: SlackPost = () =>
      Promise.resolve({ ok: false, status: 429, json: null });
    await expect(readFollowedThreads(post, "t")).rejects.toBeInstanceOf(
      SlackAuthExpired
    );
  });

  test("returns a failure for a non-auth provider error", async () => {
    const post = scripted({
      "auth.test": [ok({ ok: true, team_id: "T1", user_id: "U1" })],
      "subscriptions.thread.getTimestamps": [
        ok({ ok: false, error: "ratelimited" }),
      ],
    });
    expect(await readFollowedThreads(post, "t")).toEqual({
      ok: false,
      error: "ratelimited",
    });
  });
});
