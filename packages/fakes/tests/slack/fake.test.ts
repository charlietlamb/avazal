import { describe, expect, test } from "bun:test";
import { Effect, TestClock } from "effect";
import { SlackFake } from "../../src/slack/slack-fake";
import { aliceToken, call, run, textsOf } from "./support";

describe("SlackFake web API", () => {
  test("history pages newest first by cursor and replies list the thread oldest first", () =>
    run(
      Effect.gen(function* () {
        const token = yield* aliceToken;
        const first = yield* call(
          "conversations.history",
          { channel: "C0GENERAL", limit: "2" },
          token
        );
        const second = yield* call(
          "conversations.history",
          {
            channel: "C0GENERAL",
            limit: "2",
            cursor: first.body.response_metadata.next_cursor,
          },
          token
        );
        const replies = yield* call(
          "conversations.replies",
          { channel: "C0GENERAL", ts: "0.000003" },
          token
        );

        expect([
          textsOf(first.body.messages),
          first.body.has_more,
          first.body.response_metadata,
        ]).toEqual([
          [
            ["0.000003", "Launch checklist is in the doc"],
            ["0.000002", "On my way"],
          ],
          true,
          { next_cursor: "bmV4dDowLjAwMDAwMQ==" },
        ]);
        expect([textsOf(second.body.messages), second.body.has_more]).toEqual([
          [["0.000001", "Morning all! Standup in 10."]],
          false,
        ]);
        expect(second.body.messages[0].reactions).toEqual([
          { name: "+1", users: ["U0BOB"], count: 1 },
        ]);
        expect(first.body.messages[0].reply_count).toBe(2);
        expect(textsOf(replies.body.messages)).toEqual([
          ["0.000003", "Launch checklist is in the doc"],
          ["0.000004", "Looks good to me"],
          ["0.000005", "Thanks, shipping Friday"],
        ]);
      })
    ));

  test("user tokens read public history without membership but cannot read inaccessible private channels", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const bob = yield* fake.grantToken("U0BOB");
        yield* fake.leave({ channel: "C0GENERAL", user: "U0BOB" });
        const secret = yield* call(
          "conversations.history",
          { channel: "C0SECRET" },
          bob
        );
        const general = yield* call(
          "conversations.history",
          { channel: "C0GENERAL" },
          bob
        );
        const info = yield* call(
          "conversations.info",
          { channel: "C0GENERAL" },
          bob
        );

        expect(secret.body).toEqual({ ok: false, error: "channel_not_found" });
        expect(general.body.ok).toBe(true);
        expect(general.body.messages.length).toBeGreaterThan(0);
        expect([info.body.channel.name, info.body.channel.is_member]).toEqual([
          "general",
          false,
        ]);
      })
    ));

  test("rate limits return 429 with Retry-After and recover after the window", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* aliceToken;
        yield* fake.rateLimit("conversations.history", "30 seconds");
        const limited = yield* call(
          "conversations.history",
          { channel: "C0GENERAL", limit: "1" },
          token
        );
        const other = yield* call("auth.test", {}, token);
        yield* TestClock.adjust("30 seconds");
        const recovered = yield* call(
          "conversations.history",
          { channel: "C0GENERAL", limit: "1" },
          token
        );

        expect(limited).toEqual({
          status: 429,
          retryAfter: "30",
          body: { ok: false, error: "ratelimited" },
        });
        expect(other.body.user_id).toBe("U0ALICE");
        expect([recovered.status, recovered.body.ok]).toEqual([200, true]);
      })
    ));

  test("users.info returns a distinct url for every avatar size", () =>
    run(
      Effect.gen(function* () {
        const token = yield* aliceToken;
        const { body } = yield* call("users.info", { user: "U0BOB" }, token);
        const sizes = [24, 32, 48, 72, 192, 512, 1024, "original"];
        const urls = sizes.map((size) => body.user.profile[`image_${size}`]);

        expect(new Set(urls).size).toBe(sizes.length);
        expect(body.user.profile.image_1024).toEndWith("U0BOB_1024.png");
      })
    ));
  test("a malformed JSON body answers invalid_json instead of crashing", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* aliceToken;
        const response = yield* Effect.promise(async () => {
          const answer = await fetch(`${fake.apiUrl}/chat.postMessage`, {
            method: "POST",
            headers: {
              authorization: `Bearer ${token}`,
              "content-type": "application/json",
            },
            body: "{not json",
          });
          return { status: answer.status, body: await answer.json() };
        });

        expect(response).toEqual({
          status: 200,
          body: { ok: false, error: "invalid_json" },
        });
      })
    ));
});
