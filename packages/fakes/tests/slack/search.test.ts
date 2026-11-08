import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { SlackFake } from "../../src/slack/slack-fake";
import { aliceToken, call, run } from "./support";

const search = (token: string, query: string, extra = {}) =>
  call(
    "search.messages",
    { query, sort: "timestamp", sort_dir: "desc", ...extra },
    token
  );

interface Match {
  readonly channel: { readonly is_private: boolean };
  readonly no_reactions: boolean;
  readonly permalink: string;
  readonly reactions?: unknown;
  readonly reply_count?: number;
  readonly thread_ts?: string;
  readonly ts: string;
}

const tsOf = (body: { messages: { matches: { ts: string }[] } }) =>
  body.messages.matches.map((match) => match.ts);

describe("SlackFake search.messages", () => {
  test("a wildcard lists every visible message newest first, replies included and joins left out", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* aliceToken;
        yield* fake.join({ channel: "C0GENERAL", user: "U0CAROL" });
        const all = yield* search(token, "*");
        const bob = yield* fake.grantToken("U0BOB", ["search:read"]);
        const forBob = yield* search(bob, "*");
        expect(tsOf(all.body)).toEqual([
          "0.000008",
          "0.000007",
          "0.000005",
          "0.000004",
          "0.000003",
          "0.000002",
          "0.000001",
        ]);
        expect(tsOf(forBob.body)).toEqual([
          "0.000008",
          "0.000005",
          "0.000004",
          "0.000003",
          "0.000002",
          "0.000001",
        ]);
      })
    ));

  test("in: scopes and ORs conversations, -in: excludes them", () =>
    run(
      Effect.gen(function* () {
        const token = yield* aliceToken;
        const scoped = yield* search(token, "in:<#C0SECRET> in:<#D0ALICEBOB>");
        const excluded = yield* search(token, "* -in:<#C0GENERAL>");
        const dm = yield* search(token, "in:<@U0BOB>");
        expect([tsOf(scoped.body), tsOf(excluded.body), tsOf(dm.body)]).toEqual(
          [["0.000008", "0.000007"], ["0.000008", "0.000007"], ["0.000008"]]
        );
      })
    ));

  test("matches carry the thread only in the permalink and hide history-only fields", () =>
    run(
      Effect.gen(function* () {
        const token = yield* aliceToken;
        const { body } = yield* search(token, "in:<#C0GENERAL>");
        const byTs = new Map<string, Match>(
          body.messages.matches.map((match: Match) => [match.ts, match])
        );
        expect([
          byTs.get("0.000003")?.permalink,
          byTs.get("0.000004")?.permalink,
          byTs.get("0.000002")?.permalink,
          byTs.get("0.000003")?.reply_count,
          byTs.get("0.000004")?.thread_ts,
          byTs.get("0.000001")?.reactions,
          byTs.get("0.000001")?.no_reactions,
          byTs.get("0.000001")?.channel.is_private,
        ]).toEqual([
          "https://fake-workspace.slack.com/archives/C0GENERAL/p0000003?thread_ts=0.000003&cid=C0GENERAL",
          "https://fake-workspace.slack.com/archives/C0GENERAL/p0000004?thread_ts=0.000003&cid=C0GENERAL",
          "https://fake-workspace.slack.com/archives/C0GENERAL/p0000002",
          undefined,
          undefined,
          undefined,
          false,
          false,
        ]);
      })
    ));

  test("pages by count and page, and refuses an empty query", () =>
    run(
      Effect.gen(function* () {
        const token = yield* aliceToken;
        const first = yield* search(token, "*", { count: "3", page: "1" });
        const third = yield* search(token, "*", { count: "3", page: "3" });
        const empty = yield* search(token, " ");
        expect([
          tsOf(first.body),
          first.body.messages.paging,
          tsOf(third.body),
          empty.body,
        ]).toEqual([
          ["0.000008", "0.000007", "0.000005"],
          { count: 3, total: 7, page: 1, pages: 3 },
          ["0.000001"],
          { ok: false, error: "no_query" },
        ]);
      })
    ));
});

describe("SlackFake unlisted history throttle", () => {
  test("history and replies allow one call a minute each, at most 15 objects", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* aliceToken;
        yield* Effect.forEach(Array.from({ length: 20 }), (_, index) =>
          fake.post({ channel: "C0SECRET", user: "U0ALICE", text: `n${index}` })
        );
        yield* fake.throttleHistory(true);
        const first = yield* call(
          "conversations.history",
          { channel: "C0SECRET", limit: "100" },
          token
        );
        const second = yield* call(
          "conversations.history",
          { channel: "C0SECRET", limit: "100" },
          token
        );
        const replies = yield* call(
          "conversations.replies",
          { channel: "C0GENERAL", ts: "0.000003" },
          token
        );
        yield* fake.throttleHistory(false);
        const open = yield* call(
          "conversations.history",
          { channel: "C0SECRET", limit: "100" },
          token
        );
        expect([
          first.body.messages.length,
          first.body.has_more,
          second.status,
          second.retryAfter,
          replies.status,
          open.body.messages.length,
        ]).toEqual([15, true, 429, "60", 200, 21]);
      })
    ));
});
