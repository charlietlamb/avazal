import { describe, expect, test } from "bun:test";
import { Duration, Effect, Layer, Option, Schema } from "effect";
import { followedThreads } from "../views/slack-followed-threads";
import { slackPacerLayer } from "./pacer";
import { type SlackResponse, SlackTransport } from "./slack-transport";
import { syncErrorReason } from "./sync-error";
import { SlackWeb, SlackWebLive } from "./web-api";

const readFollowedThreads = (teamId: string) =>
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const who = yield* web.identity(teamId);
    const threads = yield* followedThreads(teamId);
    return {
      ok: true as const,
      memberId: who.user_id,
      teamId: who.team_id,
      threads,
    };
  }).pipe(
    Effect.catchAll((error) =>
      Effect.succeed({ ok: false as const, error: syncErrorReason(error) })
    )
  );

const ok = (json: unknown): SlackResponse => ({
  ok: true,
  status: 200,
  json,
  retryAfterMs: null,
});

const fastPacing = slackPacerLayer({
  interval: Duration.zero,
  jitter: Duration.zero,
});

const scripted = (
  byMethod: Record<string, SlackResponse[]>,
  tokens: { current: string; refreshed: string } = {
    current: "xoxc-abc",
    refreshed: "xoxc-abc",
  }
) => {
  const queues = structuredClone(byMethod);
  const sent: string[] = [];
  let token: string | null = tokens.current;
  const layer = SlackWebLive.pipe(
    Layer.provide(fastPacing),
    Layer.provide(
      Layer.succeed(
        SlackTransport,
        SlackTransport.of({
          post: (method, body) =>
            Effect.sync(() => {
              sent.push(body.get("token") ?? "");
              const next = queues[method]?.shift();
              if (!next) {
                throw new Error(`no scripted response for ${method}`);
              }
              return next;
            }),
          token: () => Effect.succeed(Option.fromNullable(token)),
          refresh: () =>
            Effect.sync(() => {
              token = tokens.refreshed;
              return Option.some(token);
            }),
        })
      )
    )
  );
  const read = (teamId = "T1") =>
    Effect.runPromise(Effect.provide(readFollowedThreads(teamId), layer));
  return {
    sent,
    read,
    signOut: () => {
      token = null;
    },
  };
};

const identity = ok({ ok: true, team_id: "T1", user_id: "U1" });

describe("slack web-api", () => {
  test("reads one page and maps threads, zero last_read becomes null", async () => {
    const slack = scripted({
      "auth.test": [identity],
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
    expect(await slack.read()).toEqual({
      ok: true,
      memberId: "U1",
      teamId: "T1",
      threads: [
        {
          conversationId: "C1",
          rootId: "1.1",
          lastRead: { messageId: "1.2", at: "1970-01-01T00:00:01.200Z" },
        },
        { conversationId: "C2", rootId: "2.1", lastRead: null },
      ],
    });
    expect(slack.sent).toEqual(["xoxc-abc", "xoxc-abc"]);
  });

  test("follows pagination across cursors", async () => {
    const slack = scripted({
      "auth.test": [identity],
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
    const result = await slack.read();
    expect(
      result.ok && result.threads.map((thread) => thread.conversationId)
    ).toEqual(["C1", "C2"]);
  });

  test("a thread listed on two pages is followed once", async () => {
    const slack = scripted({
      "auth.test": [identity],
      "subscriptions.thread.getTimestamps": [
        ok({
          ok: true,
          subscriptions: [{ channel_id: "C1", timestamp: "1.1" }],
          response_metadata: { next_cursor: "page2" },
        }),
        ok({
          ok: true,
          subscriptions: [
            { channel_id: "C1", timestamp: "1.1", last_read: "1.5" },
          ],
        }),
      ],
    });
    const result = await slack.read();
    expect(result.ok && result.threads).toEqual([
      {
        conversationId: "C1",
        rootId: "1.1",
        lastRead: { messageId: "1.5", at: "1970-01-01T00:00:01.500Z" },
      },
    ]);
  });

  test("refreshes an expired token once and retries with it", async () => {
    const slack = scripted(
      {
        "auth.test": [ok({ ok: false, error: "token_expired" }), identity],
        "subscriptions.thread.getTimestamps": [
          ok({ ok: true, subscriptions: [] }),
        ],
      },
      { current: "xoxc-stale", refreshed: "xoxc-fresh" }
    );
    expect(await slack.read()).toMatchObject({ ok: true, threads: [] });
    expect(slack.sent).toEqual(["xoxc-stale", "xoxc-fresh", "xoxc-fresh"]);
  });

  test("reports auth when the refreshed token is also rejected", async () => {
    const slack = scripted({
      "auth.test": [
        ok({ ok: false, error: "invalid_auth" }),
        ok({ ok: false, error: "invalid_auth" }),
      ],
    });
    expect(await slack.read()).toEqual({ ok: false, error: "auth" });
  });

  test("reports signed_out without a web session", async () => {
    const slack = scripted({});
    slack.signOut();
    expect(await slack.read()).toEqual({ ok: false, error: "signed_out" });
  });

  test("waits out a rate limit and retries", async () => {
    const slack = scripted({
      "auth.test": [
        { ok: false, status: 429, json: null, retryAfterMs: 1 },
        identity,
      ],
      "subscriptions.thread.getTimestamps": [
        ok({ ok: true, subscriptions: [] }),
      ],
    });
    expect(await slack.read()).toMatchObject({ ok: true });
  });

  test("a rate limit pauses every call to that team, not just the one limited", async () => {
    const posts: { method: string; at: number }[] = [];
    let limited = false;
    const layer = SlackWebLive.pipe(
      Layer.provide(fastPacing),
      Layer.provide(
        Layer.succeed(
          SlackTransport,
          SlackTransport.of({
            post: (method) =>
              Effect.sync(() => {
                posts.push({ method, at: Date.now() });
                if (method === "conversations.history" && !limited) {
                  limited = true;
                  return {
                    ok: false,
                    status: 429,
                    json: null,
                    retryAfterMs: 150,
                  };
                }
                return ok({ ok: true, team_id: "T1", user_id: "U1" });
              }),
            token: () => Effect.succeed(Option.some("xoxc-abc")),
            refresh: () => Effect.succeed(Option.some("xoxc-abc")),
          })
        )
      )
    );
    const started = Date.now();
    await Effect.runPromise(
      Effect.flatMap(SlackWeb, (web) =>
        Effect.all(
          [
            web.history("T1", { channel: "C1", limit: 1 }),
            Effect.zipRight(Effect.sleep("20 millis"), web.identity("T1")),
          ],
          { concurrency: "unbounded" }
        )
      ).pipe(Effect.provide(layer))
    );
    const identityAt = posts.find((post) => post.method === "auth.test")?.at;
    expect((identityAt ?? started) - started).toBeGreaterThanOrEqual(140);
  });

  test("a send is never held by another method's rate limit, only by its own", async () => {
    const posts: { method: string; at: number }[] = [];
    const limited = new Set<string>();
    const layer = SlackWebLive.pipe(
      Layer.provide(fastPacing),
      Layer.provide(
        Layer.succeed(
          SlackTransport,
          SlackTransport.of({
            post: (method) =>
              Effect.sync(() => {
                posts.push({ method, at: Date.now() });
                if (!limited.has(method)) {
                  limited.add(method);
                  return {
                    ok: false,
                    status: 429,
                    json: null,
                    retryAfterMs: 150,
                  };
                }
                return ok({ ok: true, ts: "1.1" });
              }),
            token: () => Effect.succeed(Option.some("xoxc-abc")),
            refresh: () => Effect.succeed(Option.some("xoxc-abc")),
          })
        )
      )
    );
    const started = Date.now();
    await Effect.runPromise(
      Effect.flatMap(SlackWeb, (web) =>
        Effect.all(
          [
            web.history("T1", { channel: "C1", limit: 1 }),
            Effect.zipRight(
              Effect.sleep("20 millis"),
              web.call("T1", "chat.postMessage", {}, Schema.Unknown)
            ),
          ],
          { concurrency: "unbounded" }
        )
      ).pipe(Effect.provide(layer))
    );
    const sends = posts
      .filter((post) => post.method === "chat.postMessage")
      .map((post) => post.at - started);
    expect(sends[0]).toBeLessThan(140);
    expect((sends[1] ?? 0) - (sends[0] ?? 0)).toBeGreaterThanOrEqual(140);
  });

  test("checks identity once per token and again when the token changes", async () => {
    const methods: string[] = [];
    let token = "xoxc-one";
    const layer = SlackWebLive.pipe(
      Layer.provide(fastPacing),
      Layer.provide(
        Layer.succeed(
          SlackTransport,
          SlackTransport.of({
            post: (method) =>
              Effect.sync(() => {
                methods.push(method);
                return ok({ ok: true, team_id: "T1", user_id: token });
              }),
            token: () => Effect.sync(() => Option.some(token)),
            refresh: () => Effect.sync(() => Option.some(token)),
          })
        )
      )
    );
    const users = await Effect.runPromise(
      Effect.flatMap(SlackWeb, (web) =>
        Effect.gen(function* () {
          const first = yield* web.identity("T1");
          const again = yield* web.identity("T1");
          token = "xoxc-two";
          const switched = yield* web.identity("T1");
          return [first.user_id, again.user_id, switched.user_id];
        })
      ).pipe(Effect.provide(layer))
    );
    expect(users).toEqual(["xoxc-one", "xoxc-one", "xoxc-two"]);
    expect(methods).toEqual(["auth.test", "auth.test"]);
  });

  test("retries a transient Slack error code", async () => {
    const slack = scripted({
      "auth.test": [identity],
      "subscriptions.thread.getTimestamps": [
        ok({ ok: false, error: "internal_error" }),
        ok({ ok: true, subscriptions: [] }),
      ],
    });
    expect(await slack.read()).toMatchObject({ ok: true, threads: [] });
  });

  test("returns a failure for a non-auth provider error", async () => {
    const slack = scripted({
      "auth.test": [identity],
      "subscriptions.thread.getTimestamps": [
        ok({ ok: false, error: "not_allowed_token_type" }),
      ],
    });
    expect(await slack.read()).toEqual({
      ok: false,
      error: "not_allowed_token_type",
    });
  });
});
